import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {readSession,COOKIE_NAME} from "@/lib/auth";
import {getDb} from "@/lib/db";
import {boundedJson,requestError} from "@/lib/request-security";
import {ServiceError,normalizeServiceEntry,sameServiceEntry,berlinToday} from "@/lib/vehicle-service-history";
import {normalizePlan,nextPlanAfterService} from "@/lib/maintenance-plan";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
function identifier(value:unknown,label:string){if(typeof value!=="string"||!value.trim()||value.length>160)throw new ServiceError(label+" fehlt.");return value;}
function uuid(value:unknown){const id=identifier(value,"Vorgangs-ID");if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new ServiceError("Ungültige Vorgangs-ID.");return id;}
export async function POST(request:Request){
 try{
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)throw new ServiceError("Nicht angemeldet.",401);
  if(!["ADMIN","MECHANIC"].includes(user.role))throw new ServiceError("Keine Berechtigung.",403);
  const origin=request.headers.get("origin");
  if(origin&&new URL(origin).host!==new URL(request.url).host)throw new ServiceError("Ungültige Herkunft.",403);
  const input=await boundedJson(request,8192);
  const vehicleId=identifier(input.vehicleId,"Fahrzeug"),id=uuid(input.planId),db=getDb();
  const result=await db.$transaction(async(tx:any)=>{
   if(!await tx.vehicle.findUnique({where:{id:vehicleId},select:{id:true}}))throw new ServiceError("Fahrzeug nicht gefunden.",404);
   const current=await tx.maintenancePlan.findUnique({where:{id}});
   if(input.action==="create"){
    const values=normalizePlan(input);
    if(current){if(current.vehicleId===vehicleId&&Object.entries(values).every(([k,v])=>current[k]===v))return current;throw new ServiceError("Vorgangs-ID bereits verwendet.",409);}
    if(await tx.maintenancePlan.findUnique({where:{vehicleId_category:{vehicleId,category:values.category}}}))throw new ServiceError("Für diese Serviceart existiert bereits ein Plan. Bitte dort bearbeiten.",409);
    return tx.maintenancePlan.create({data:{id,vehicleId,...values}});
   }
   if(!current||current.vehicleId!==vehicleId)throw new ServiceError("Wartungsplan nicht gefunden.",404);
   if(input.action==="complete"){
    const today=berlinToday();
    const draft=normalizeServiceEntry({id:input.receiptId,vehicleId,category:current.category,serviceDate:input.serviceDate,mileage:input.mileage,description:input.description,workshop:input.workshop},today);
    const previous=await tx.vehicleServiceEntry.findUnique({where:{id:draft.id}});
    if(previous){if(!sameServiceEntry(previous,draft))throw new ServiceError("Vorgangs-ID bereits verwendet.",409);return current;}
    if(!current.active)throw new ServiceError("Wartungsplan ist bereits erledigt.",409);
    if(input.version!==current.version)throw new ServiceError("Wartungsplan wurde geändert. Bitte neu laden.",409);
    const next=nextPlanAfterService(current,draft.serviceDate,draft.mileage,today);
    await tx.vehicleServiceEntry.create({data:{...draft,createdBy:user.id}});
    return tx.maintenancePlan.update({where:{id},data:{...next,version:{increment:1}}});
   }
   if(input.action==="update"){
    const values=normalizePlan({...input,category:current.category});
    if(Object.entries(values).every(([k,v])=>current[k]===v))return current;
    if(input.version!==current.version)throw new ServiceError("Wartungsplan wurde geändert. Bitte neu laden.",409);
    return tx.maintenancePlan.update({where:{id},data:{...values,version:{increment:1}}});
   }
   throw new ServiceError("Ungültige Aktion.");
  },{isolationLevel:"Serializable"});
  return reply({plan:result});
 }catch(e){
  if(e instanceof ServiceError)return reply({error:e.message},e.status);
  const code=(e as {code?:string})?.code;
  if(code==="P2034"||code==="P2002")return reply({error:"Gleichzeitige Änderung. Bitte denselben Vorgang erneut versuchen."},409);
  if(code==="P2003")return reply({error:"Fahrzeug nicht gefunden."},404);
  return requestError(e);
 }
}
