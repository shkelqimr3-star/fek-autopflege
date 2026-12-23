import { PrismaClient } from "@prisma/client";
const globalDb = globalThis as unknown as { fekPrisma?: PrismaClient };
function pooledUrl(){
 const raw=process.env.FEK_DATABASE_URL;
 if(!raw)return undefined;
 const url=new URL(raw);
 // Neon exposes a matching PgBouncer endpoint by suffixing its compute hostname.
 if(url.hostname.endsWith(".neon.tech")&&url.hostname.startsWith("ep-")){
   const segments=url.hostname.split(".");
   if(!segments[0].endsWith("-pooler"))segments[0]+="-pooler";
   url.hostname=segments.join(".");
   if(!url.searchParams.has("connection_limit"))url.searchParams.set("connection_limit","3");
 }
 return url.toString();
}
export function getDb(): any {
 const url=pooledUrl();
 return globalDb.fekPrisma ??= new PrismaClient({log:["error"],...(url?{datasourceUrl:url}:{})});
}
