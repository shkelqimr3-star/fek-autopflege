import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {COOKIE_NAME,readSession} from "@/lib/auth";
import {boundedJson,rateLimit,requestError,RequestError} from "@/lib/request-security";
import {validVinPattern,parseVpicResponse} from "@/lib/vin-lookup";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  const body=await boundedJson(request,512);
  if(!validVinPattern(body.pattern))throw new RequestError("FIN-Muster ungültig.");
  await rateLimit("vin-lookup:"+user.id,30,900);
  // Fixed HTTPS origin, no redirects, no customer details or full VIN.
  const endpoint="https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/"+encodeURIComponent(body.pattern)+"?format=json";
  const response=await fetch(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
  if(!response.ok)throw new RequestError("FIN-Dienst momentan nicht verfügbar. Daten bitte manuell ergänzen.",503);
  const payload=await response.json();
  return NextResponse.json(parseVpicResponse(payload),{headers:{"Cache-Control":"no-store"}});
 }catch(e){return requestError(e);}
}
