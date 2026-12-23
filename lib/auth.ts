import { createHmac, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { getDb } from "./db";
const derive = promisify(scrypt);
export const COOKIE_NAME = "fek_session";
const ttl = 12 * 60 * 60;
export const roles = ["ADMIN", "MECHANIC", "RECEPTION"] as const;
export type SessionUser = { id: string; email: string; name: string; role: typeof roles[number] };
function secret() { const key = process.env.FEK_AUTH_SECRET; if (!key || key.length < 32) throw new Error("Missing auth secret"); return key; }
function mac(payload: string) { return createHmac("sha256", secret()).update(payload).digest("base64url"); }
export function safeEqual(a:string,b:string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x,y);
}
export async function hashPassword(password:string) {
  if (password.length < 8 || Buffer.byteLength(password)>256) throw new Error("Invalid password length");
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + ((await derive(password,salt,64)) as Buffer).toString("hex");
}
export async function verifyPassword(password:string,stored:string) {
  const [salt,hash] = stored.split(":");
  if (!salt || !hash || Buffer.byteLength(password)>256) return false;
  const candidate = await derive(password,salt,64) as Buffer;
  const expected = Buffer.from(hash,"hex");
  return expected.length === candidate.length && timingSafeEqual(expected,candidate);
}
export async function signSession(user:SessionUser) {
  const sid=randomBytes(32).toString("base64url"), exp=Date.now()+ttl*1000;
  await getDb().authSession.create({data:{id:mac(sid),userId:user.id,expiresAt:new Date(exp)}});
  const payload=Buffer.from(JSON.stringify({sid,exp})).toString("base64url");
  return payload+"."+mac(payload);
}
export function parseSession(value?:string|null) {
  if (!value || value.length>512 || !process.env.FEK_AUTH_SECRET || process.env.FEK_AUTH_SECRET.length<32) return null;
  const pieces=value.split(".");
  if(pieces.length!==2 || !safeEqual(mac(pieces[0]),pieces[1])) return null;
  try {
    const {sid,exp}=JSON.parse(Buffer.from(pieces[0],"base64url").toString("utf8"));
    return typeof sid==="string" && /^[A-Za-z0-9_-]{43}$/.test(sid) && Number.isSafeInteger(exp) && exp>Date.now() ? {sid,exp} : null;
  } catch {return null;}
}
export async function readSession(value?:string|null):Promise<SessionUser|null> {
  const token=parseSession(value);
  if(!token) return null;
  const session=await getDb().authSession.findUnique({where:{id:mac(token.sid)},include:{user:{select:{id:true,name:true,email:true,role:true}}}});
  if (!session || session.expiresAt<=new Date() || !roles.includes(session.user.role)) return null;
  return session.user;
}
export async function revokeSession(value?:string|null) {
  const token=parseSession(value);
  if(token) await getDb().authSession.deleteMany({where:{id:mac(token.sid)}});
}
export function sessionCookie(token:string) {
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; ${process.env.NODE_ENV==="production"?"Secure; ":""}SameSite=Lax; Max-Age=${ttl}`;
}
export function clearSessionCookie(){return `${COOKIE_NAME}=; Path=/; HttpOnly; ${process.env.NODE_ENV==="production"?"Secure; ":""}SameSite=Lax; Max-Age=0`;}
