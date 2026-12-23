import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { getDb } from "./db";
export class RequestError extends Error {constructor(message:string,public status=400){super(message);}}
export async function boundedJson(request:Request,max=32*1024):Promise<any>{
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw new RequestError("JSON erwartet.",415);
  if(Number(request.headers.get("content-length"))>max)throw new RequestError("Anfrage zu groß.",413);
  const reader=request.body?.getReader();
  if(!reader)throw new RequestError("Anfrage fehlt.");
  const chunks:Uint8Array[]=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new RequestError("Anfrage zu groß.",413);}chunks.push(value);}}
  finally{reader.releaseLock();}
  try{const data=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(!data||typeof data!=="object"||Array.isArray(data))throw Error();return data;}catch{throw new RequestError("Ungültige JSON-Anfrage.");}
}
export async function rateLimit(key:string,limit:number,seconds:number){
  const digest=createHash("sha256").update((process.env.FEK_AUTH_SECRET||"")+":"+key).digest("hex");
  const now=new Date(),expiry=new Date(now.getTime()+seconds*1000);
  const rows=await getDb().$queryRaw`INSERT INTO "RateLimit" ("key","count","expiresAt") VALUES (${digest},1,${expiry}) ON CONFLICT ("key") DO UPDATE SET "count"=CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN 1 ELSE "RateLimit"."count"+1 END,"expiresAt"=CASE WHEN "RateLimit"."expiresAt" <= ${now} THEN ${expiry} ELSE "RateLimit"."expiresAt" END RETURNING "count"`;
  if(Math.random()<0.02){await getDb().rateLimit.deleteMany({where:{expiresAt:{lt:now}}});await getDb().authSession.deleteMany({where:{expiresAt:{lt:now}}});}
  if(rows[0].count>limit)throw new RequestError("Zu viele Anfragen. Bitte später erneut versuchen.",429);
}
export function clientKey(request:Request){return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()||"unknown";}
export function requestError(error:unknown){if(error instanceof RequestError)return NextResponse.json({error:error.message},{status:error.status,headers:error.status===429?{"Retry-After":"900"}:{}});console.error("Request failed",error instanceof Error?error.name:"unknown");return NextResponse.json({error:"Dienst vorübergehend nicht verfügbar."},{status:503});}
export function imageData(value:unknown,max=500_000):string{
 if(value===undefined||value===null||value==="")return "";
 if(typeof value!=="string"||value.length>max*1.34+50)throw new RequestError("Bild zu groß.",413);
 const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 if(!m)throw new RequestError("Nur PNG, JPEG oder WebP erlaubt.");
 const buf=Buffer.from(m[2],"base64");
 if(buf.length>max)throw new RequestError("Bild zu groß.",413);
 if(!(m[1]==="png"&&buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||m[1]==="jpeg"&&buf[0]===255&&buf[1]===216||m[1]==="webp"&&buf.toString("ascii",0,4)==="RIFF"&&buf.toString("ascii",8,12)==="WEBP"))throw new RequestError("Ungültiges Bild.");
 return value;
}
