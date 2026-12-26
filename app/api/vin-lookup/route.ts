import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {COOKIE_NAME,readSession} from "@/lib/auth";
import {boundedJson,rateLimit,requestError,RequestError} from "@/lib/request-security";
import {validVinPattern,validVinPrefix,parseVpicResponse,parseAutoRefResponse,type VinLookupResult} from "@/lib/vin-lookup";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(result:VinLookupResult)=>NextResponse.json(result,{headers:{"Cache-Control":"no-store"}});
export async function POST(request:Request){
 try{
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  const body=await boundedJson(request,512);
  const prefix=validVinPrefix(body.prefix)?body.prefix:null;
  const pattern=prefix?prefix.slice(0,8)+"*"+prefix.slice(9):body.pattern;
  if(!validVinPattern(pattern))throw new RequestError("FIN-Muster ungültig.");
  await rateLimit("vin-lookup:"+user.id,30,900);
  let notice:string|undefined;
  const apiKey=process.env.AUTOREF_API_KEY?.trim();
  if(apiKey&&prefix){
   try{
    // Cap the preview's AutoRef usage to the advertised free monthly quota.
    // AutoRef itself remains authoritative for its account reset date.
    const now=new Date(),month=now.toISOString().slice(0,7);
    const next=Date.UTC(now.getUTCFullYear(),now.getUTCMonth()+1,1);
    await rateLimit("autoref-month:"+month,50,Math.max(1,Math.ceil((next-now.getTime())/1000)));
    const endpoint="https://api-gateway.autoref.eu/vehicles/"+encodeURIComponent(prefix)+"?lang=de";
    const response=await fetch(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(9000),headers:{Accept:"application/json","X-API-Key":apiKey}});
    if(response.ok){
     const result=parseAutoRefResponse(await response.json());
     if(Object.keys(result.fields).length||result.candidates?.length)return json(result);
     notice="AutoRef hat keine eindeutigen Fahrzeugdaten gefunden. NHTSA-Ersatzsuche verwendet.";
    }else{
     notice=response.status===429?"AutoRef-Limit erreicht. NHTSA-Ersatzsuche verwendet.":response.status===404?"AutoRef hat keinen Treffer gefunden. NHTSA-Ersatzsuche verwendet.":"AutoRef momentan nicht verfügbar. NHTSA-Ersatzsuche verwendet.";
    }
   }catch{notice="AutoRef momentan nicht verfügbar oder Monatslimit erreicht. NHTSA-Ersatzsuche verwendet.";}
  }else if(!apiKey){notice="AutoRef ist noch nicht aktiviert. NHTSA-Ersatzsuche verwendet.";}
  // Only a masked non-unique pattern is sent to the US service.
  const endpoint="https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/"+encodeURIComponent(pattern)+"?format=json";
  const response=await fetch(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
  if(!response.ok)throw new RequestError("FIN-Dienst momentan nicht verfügbar. Daten bitte manuell ergänzen.",503);
  const result=parseVpicResponse(await response.json());
  return json({...result,notice});
 }catch(e){return requestError(e);}
}
