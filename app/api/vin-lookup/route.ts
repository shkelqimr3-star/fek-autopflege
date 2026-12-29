import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {COOKIE_NAME,readSession} from "@/lib/auth";
import {boundedJson,rateLimit,requestError,RequestError} from "@/lib/request-security";
import {resolveVinLookupRequest,parseVpicResponse,type VinLookupResult} from "@/lib/vin-lookup";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(result:VinLookupResult)=>NextResponse.json(result,{headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 try{
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  const body=await boundedJson(request,512);
  const lookup=resolveVinLookupRequest(body);
  if(!lookup)throw new RequestError("FIN oder FIN-Muster ungültig.");
  const {pattern}=lookup;
  await rateLimit("vin-lookup:"+user.id,30,900);
  // Only a masked non-unique pattern is sent to the US service.
  const endpoint="https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/"+encodeURIComponent(pattern)+"?format=json";
  const response=await fetch(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
  if(!response.ok)throw new RequestError("FIN-Dienst momentan nicht verfügbar. Daten bitte manuell ergänzen.",503);
  const result=parseVpicResponse(await response.json());
  return json(result);
 }catch(e){return requestError(e);}
}
