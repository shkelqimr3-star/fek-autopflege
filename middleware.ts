import { NextRequest, NextResponse } from "next/server";
const publicApis=new Set(["/api/auth/status","/api/auth/setup","/api/auth/login","/api/auth/logout","/api/auth/me","/api/booking/request","/api/booking/availability","/api/portal/request"]);
export function middleware(request:NextRequest){
 const path=request.nextUrl.pathname;
 if(path.startsWith("/api/")){
  if(!["GET","HEAD","OPTIONS"].includes(request.method)){
   const origin=request.headers.get("origin");
   if(origin && origin !== request.nextUrl.origin && origin !== "https://"+request.headers.get("host"))return NextResponse.json({error:"Ungültiger Ursprung."},{status:403});
   if(request.headers.get("sec-fetch-site")==="cross-site")return NextResponse.json({error:"Ungültiger Ursprung."},{status:403});
  }
  if(!publicApis.has(path)&&!request.cookies.get("fek_session")?.value)return NextResponse.json({error:"Nicht angemeldet."},{status:401});
 }
 return NextResponse.next();
}
export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};
