import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { sessionCookie, signSession, verifyPassword, roles, revokeSession } from "@/lib/auth";
import { boundedJson,rateLimit,clientKey,requestError,RequestError } from "@/lib/request-security";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 try{
  await rateLimit("login-ip:"+clientKey(request),25,900);
  const b=await boundedJson(request,4096);
  if(typeof b.email!=="string"||b.email.length>254||typeof b.password!=="string"||Buffer.byteLength(b.password)>256)throw new RequestError("Ungültige Anmeldedaten.");
  const email=b.email.trim().toLowerCase();
  await rateLimit("login-email:"+email,8,900);
  const user=await getDb().staffUser.findUnique({where:{email}});
  const valid=await verifyPassword(b.password,user?.passwordHash||"00000000000000000000000000000000:"+ "0".repeat(128));
  if(!user||!valid||!roles.includes(user.role))return NextResponse.json({error:"E-Mail oder Passwort ist falsch."},{status:401});
  const sessionUser={id:user.id,email:user.email,name:user.name,role:user.role};
  const token=await signSession(sessionUser);
  // A login that raced with a password change must not leave a valid session.
  const latest=await getDb().staffUser.findUnique({where:{id:user.id},select:{passwordHash:true}});
  if(!latest||latest.passwordHash!==user.passwordHash){await revokeSession(token);return NextResponse.json({error:"Passwort wurde geändert. Bitte erneut anmelden."},{status:401});}
  return NextResponse.json({user:sessionUser},{headers:{"Set-Cookie":sessionCookie(token)}});
 }catch(e){return requestError(e);}
}
