export const serviceCategories = ["Ölservice","Bremsen","Zahnriemen","Steuerkette","Inspektion","HU / AU","Reifen","Radlager","Kupplung","Klimaanlage","Elektrik","Sonstiges"] as const;
export type ServiceCategory = typeof serviceCategories[number];
export type ServiceEntry={id:string;vehicleId:string;serviceDate:string;category:ServiceCategory;mileage:number|null;workshop:string|null;description:string;createdAt:string};
export class ServiceError extends Error {constructor(message:string,public status=400){super(message);}}
function boundedText(value:unknown,label:string,max:number,required=false):string|null{
 if(value===undefined||value===null||value===""){if(required)throw new ServiceError(label+" fehlt.");return null;}
 if(typeof value!=="string"||value.trim().length>max)throw new ServiceError(label+" ist ungültig.");
 const cleaned=value.trim();if(required&&!cleaned)throw new ServiceError(label+" fehlt.");return cleaned||null;
}
export function normalizeServiceEntry(input:Record<string,unknown>,today:string){
 const vehicleId=boundedText(input.vehicleId,"Fahrzeug",160,true)!;
 const id=boundedText(input.id,"Vorgang",36,true)!;
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new ServiceError("Ungültige Vorgangs-ID.");
 const date=boundedText(input.serviceDate,"Servicedatum",10,true)!;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw new ServiceError("Ungültiges Servicedatum.");
 const parsed=new Date(date+"T00:00:00Z");
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date||date<"1886-01-01"||date>today)throw new ServiceError("Servicedatum muss in der Vergangenheit oder heute liegen.");
 if(typeof input.category!=="string"||!serviceCategories.includes(input.category as ServiceCategory))throw new ServiceError("Ungültige Serviceart.");
 let mileage:number|null=null;
 if(input.mileage!==null&&input.mileage!==undefined&&input.mileage!==""){
  if(typeof input.mileage!=="string"&&typeof input.mileage!=="number")throw new ServiceError("Ungültiger Kilometerstand.");
  if(typeof input.mileage==="string"&&!/^\d+$/.test(input.mileage.trim()))throw new ServiceError("Ungültiger Kilometerstand.");
  mileage=Number(input.mileage);
  if(!Number.isSafeInteger(mileage)||mileage<0||mileage>10000000)throw new ServiceError("Ungültiger Kilometerstand.");
 }
 return {id,vehicleId,serviceDate:date,category:input.category as ServiceCategory,mileage,workshop:boundedText(input.workshop,"Werkstatt",160),description:boundedText(input.description,"Arbeiten",2000,true)!};
}
export function berlinToday(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const part=(name:string)=>parts.find(p=>p.type===name)?.value||"";
 return part("year")+"-"+part("month")+"-"+part("day");
}
export function sameServiceEntry(existing:Record<string,unknown>,draft:Record<string,unknown>){
 return Object.entries(draft).every(([key,value])=>existing[key]===value);
}
