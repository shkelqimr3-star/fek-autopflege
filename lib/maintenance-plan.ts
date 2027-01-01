import {serviceCategories, type ServiceCategory, ServiceError, berlinToday} from "./vehicle-service-history";
export type MaintenancePlan={id:string;vehicleId:string;category:ServiceCategory;dueDate:string|null;dueMileage:number|null;intervalMonths:number|null;intervalKm:number|null;active:boolean;lastServiceDate:string|null;lastServiceMileage:number|null;version:number};
export type Timing="overdue"|"due"|"upcoming"|"later"|"unknown"|"completed";
const MAX_KM=10000000;
function integer(value:unknown,label:string,min:number,max:number):number|null{
 if(value===undefined||value===null||value==="")return null;
 if(typeof value!=="number"&&typeof value!=="string")throw new ServiceError(label+" ist ungültig.");
 if(typeof value==="string"&&!/^\d+$/.test(value.trim()))throw new ServiceError(label+" ist ungültig.");
 const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw new ServiceError(label+" ist ungültig.");return n;
}
export function calendarDate(value:unknown):string|null{
 if(value===undefined||value===null||value==="")return null;
 if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new ServiceError("Ungültiges Datum.");
 const parsed=new Date(value+"T00:00:00Z");
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value||value<"1886-01-01"||value>"2199-12-31")throw new ServiceError("Ungültiges Datum.");
 return value;
}
export function normalizePlan(value:Record<string,unknown>){
 if(typeof value.category!=="string"||!serviceCategories.includes(value.category as ServiceCategory))throw new ServiceError("Ungültige Serviceart.");
 const dueDate=calendarDate(value.dueDate),dueMileage=integer(value.dueMileage,"Fälligkeit in km",1,MAX_KM);
 const intervalMonths=integer(value.intervalMonths,"Monatsintervall",1,240),intervalKm=integer(value.intervalKm,"Kilometerintervall",1,1000000);
 if(!dueDate&&dueMileage===null)throw new ServiceError("Mindestens eine Fälligkeit eingeben.");
 if(intervalMonths!==null&&!dueDate)throw new ServiceError("Für ein Monatsintervall ist ein erstes Fälligkeitsdatum erforderlich.");
 if(intervalKm!==null&&dueMileage===null)throw new ServiceError("Für ein Kilometerintervall ist ein erster Fälligkeitskilometerstand erforderlich.");
 return {category:value.category as ServiceCategory,dueDate,dueMileage,intervalMonths,intervalKm,active:true};
}
export function addCalendarMonths(date:string,months:number){
 const [year,month,day]=date.split("-").map(Number);
 const target=new Date(Date.UTC(year,month-1+months,1));
 const last=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();
 target.setUTCDate(Math.min(day,last));
 return calendarDate(target.toISOString().slice(0,10))!;
}
export function planTiming(plan:Pick<MaintenancePlan,"active"|"dueDate"|"dueMileage">,mileage:number|null|undefined,today=berlinToday()):Timing{
 if(!plan.active)return "completed";
 const days=plan.dueDate?(Date.parse(plan.dueDate)-Date.parse(today))/86400000:null;
 const knownMileage=typeof mileage==="number"&&Number.isFinite(mileage)&&mileage>0;
 const km=plan.dueMileage!==null&&knownMileage?plan.dueMileage-mileage!:null;
 if((days!==null&&days<0)||(km!==null&&km<0))return "overdue";
 if(days===0||km===0)return "due";
 if((days!==null&&days<=30)||(km!==null&&km<=1000))return "upcoming";
 if(plan.dueMileage!==null&&!knownMileage)return "unknown";
 return "later";
}
export const timingLabels:Record<Timing,string>={overdue:"Überfällig",due:"Jetzt fällig",upcoming:"Bald fällig",later:"Später",unknown:"Kilometerstand fehlt",completed:"Erledigt"};
export function nextPlanAfterService(plan:Pick<MaintenancePlan,"intervalMonths"|"intervalKm"|"lastServiceDate"|"lastServiceMileage">,date:string,mileage:number|null,today=berlinToday()){
 const serviceDate=calendarDate(date);
 if(!serviceDate||serviceDate>today||(plan.lastServiceDate&&serviceDate<plan.lastServiceDate))throw new ServiceError("Servicedatum ist ungültig oder liegt vor dem letzten Service.");
 if(mileage!==null&&(!Number.isSafeInteger(mileage)||mileage<0||mileage>MAX_KM))throw new ServiceError("Ungültiger Kilometerstand.");
 if(plan.intervalKm!==null&&(mileage===null||mileage<=0))throw new ServiceError("Kilometerstand für das Folgeintervall erforderlich.");
 if(mileage!==null&&plan.lastServiceMileage!==null&&mileage<plan.lastServiceMileage)throw new ServiceError("Kilometerstand liegt unter dem letzten Service.");
 const dueDate=plan.intervalMonths!==null?addCalendarMonths(serviceDate,plan.intervalMonths):null;
 const dueMileage=plan.intervalKm!==null?mileage!+plan.intervalKm:null;
 if(dueMileage!==null&&dueMileage>MAX_KM)throw new ServiceError("Folgekilometerstand ist zu hoch.");
 return {dueDate,dueMileage,active:dueDate!==null||dueMileage!==null,lastServiceDate:serviceDate,lastServiceMileage:mileage??plan.lastServiceMileage};
}
export function countMaintenance(plans:MaintenancePlan[],vehicles:{id:string;mileage:number|null}[],today=berlinToday()){
 const byId=new Map(vehicles.map(v=>[v.id,v.mileage]));
 let overdue=0,upcoming=0;
 for(const plan of plans){if(!byId.has(plan.vehicleId))continue;const status=planTiming(plan,byId.get(plan.vehicleId),today);if(status==="overdue")overdue++;if(status==="due"||status==="upcoming")upcoming++;}
 return {overdue,upcoming};
}
