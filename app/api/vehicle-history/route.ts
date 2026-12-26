import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession, COOKIE_NAME } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, requestError } from "@/lib/request-security";
import { ServiceError, normalizeServiceEntry, berlinToday, sameServiceEntry } from "@/lib/vehicle-service-history";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function authorize(){
 const user=await readSession(cookies().get(COOKIE_NAME)?.value);
 if(!user)throw new ServiceError("Nicht angemeldet.",401);
 if(!["ADMIN","MECHANIC"].includes(user.role))throw new ServiceError("Keine Berechtigung.",403);
 return user;
}
function failure(e:unknown){
 if(e instanceof ServiceError)return reply({error:e.message},e.status);
 if((e as {code?:string})?.code==="P2003")return reply({error:"Fahrzeug nicht gefunden."},404);
 return requestError(e);
}
const select={id:true,vehicleId:true,serviceDate:true,category:true,mileage:true,workshop:true,description:true,createdAt:true};
export async function GET(request:Request){
 try{
  await authorize();
  const vehicleId=new URL(request.url).searchParams.get("vehicleId");
  if(!vehicleId||vehicleId.length>160)throw new ServiceError("Fahrzeug fehlt.");
  const db=getDb();
  if(!await db.vehicle.findUnique({where:{id:vehicleId},select:{id:true}}))throw new ServiceError("Fahrzeug nicht gefunden.",404);
  const entries=await db.vehicleServiceEntry.findMany({where:{vehicleId},select,orderBy:[{serviceDate:"desc"},{createdAt:"desc"}]});
  return reply({entries});
 }catch(e){return failure(e);}
}
export async function POST(request:Request){
 try{
  const user=await authorize();
  const origin=request.headers.get("origin");
  if(origin&&new URL(origin).host!==new URL(request.url).host)throw new ServiceError("Ungültige Herkunft.",403);
  const draft=normalizeServiceEntry(await boundedJson(request,8192),berlinToday());
  const db=getDb();
  if(!await db.vehicle.findUnique({where:{id:draft.vehicleId},select:{id:true}}))throw new ServiceError("Fahrzeug nicht gefunden.",404);
  let entry;
  try{entry=await db.vehicleServiceEntry.create({data:{...draft,createdBy:user.id},select});}
  catch(e){
   if((e as {code?:string})?.code!=="P2002")throw e;
   entry=await db.vehicleServiceEntry.findUnique({where:{id:draft.id},select});
   if(!entry||!sameServiceEntry(entry,draft))throw new ServiceError("Vorgangs-ID bereits verwendet.",409);
  }
  return reply({entry});
 }catch(e){return failure(e);}
}
