import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {COOKIE_NAME,readSession} from "@/lib/auth";
import {getDb} from "@/lib/db";
import {boundedJson,rateLimit,requestError,RequestError} from "@/lib/request-security";
import {catalogueQuery,fromWorkshop,matchesCatalogue,uniqueCatalogue,type CatalogueEntry} from "@/lib/vehicle-catalogue";
import {searchSharedCatalogue,sharedCatalogueCount} from "@/lib/shared-vehicle-catalogue";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
  const body=await boundedJson(request,1024);let q;
  try{q=catalogueQuery(body);}catch(e){throw new RequestError(e instanceof Error?e.message:"Ungültige Suche.");}
  await rateLimit("vehicle-catalogue:"+user.id,60,900);
  const where:Record<string,unknown>={};
  if(q.prefix)where.vin={startsWith:q.prefix,mode:"insensitive"};
  if(q.hsn)where.hsn=q.hsn;
  if(q.tsn)where.tsn={startsWith:q.tsn,mode:"insensitive"};
  if(q.brand)where.brand={contains:q.brand,mode:"insensitive"};
  if(q.model)where.model={contains:q.model,mode:"insensitive"};
  if(q.powerKw)where.powerKw=Number(q.powerKw);
  if(q.displacementCc)where.displacementCc=Number(q.displacementCc);
  if(q.year)where.year=Number(q.year);
  const rows=await getDb().vehicle.findMany({where,select:{brand:true,model:true,hsn:true,tsn:true,typeVariant:true,powerKw:true,displacementCc:true,fuelType:true,year:true,engine:true},take:501,orderBy:{brand:"asc"}});
  const candidates=uniqueCatalogue((rows as Record<string,unknown>[]).map(fromWorkshop).filter((e):e is CatalogueEntry=>!!e).filter(e=>matchesCatalogue(e,q)));
  const combined=uniqueCatalogue([...candidates,...searchSharedCatalogue(q)]);
  return NextResponse.json({candidates:combined.slice(0,100),truncated:rows.length>500||combined.length>100,total:combined.length,sharedCount:sharedCatalogueCount},{headers:{"Cache-Control":"private, no-store"}});
 }catch(e){return requestError(e);}
}
