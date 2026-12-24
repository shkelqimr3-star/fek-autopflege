import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, RequestError, requestError } from "@/lib/request-security";
import { storedBookingPhotos } from "@/lib/booking-photo-validation";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const PAGE_SIZE=20;
function validId(id:unknown):id is string{return typeof id==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(id);}
async function admin(){
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)throw new RequestError("Nicht angemeldet.",401);
  if(user.role!=="ADMIN")throw new RequestError("Nur Admins dürfen Kundenfotos ansehen.",403);
}
export async function GET(request:Request){
  try{
    await admin();
    const params=new URL(request.url).searchParams,id=params.get("id"),index=params.get("index"),db=getDb();
    if(id===null){
      if(index!==null)throw new RequestError("Ungültige Anfrage.");
      const page=Number(params.get("page")??"0");
      if(!Number.isSafeInteger(page)||page<0||page>10000)throw new RequestError("Ungültige Seite.");
      const rows=await db.portalRequest.findMany({where:{AND:[{photos:{not:null}},{photos:{not:"[]"}},{photos:{not:""}}]},select:{id:true,customerName:true,vehicleBrand:true,vehicleModel:true,serviceType:true,status:true,createdAt:true},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:page*PAGE_SIZE,take:PAGE_SIZE+1});
      return NextResponse.json({requests:rows.slice(0,PAGE_SIZE),hasMore:rows.length>PAGE_SIZE},{headers});
    }
    if(!validId(id))throw new RequestError("Ungültige Anfrage.");
    const row=await db.portalRequest.findUnique({where:{id},select:{photos:true}});
    if(!row)throw new RequestError("Anfrage nicht gefunden.",404);
    const photos=storedBookingPhotos(row.photos);
    if(index===null)return NextResponse.json({count:photos.length},{headers});
    if(!/^[0-2]$/.test(index)||!photos[Number(index)])throw new RequestError("Foto nicht gefunden.",404);
    const bytes=Buffer.from(photos[Number(index)].slice("data:image/jpeg;base64,".length),"base64");
    return new NextResponse(new Uint8Array(bytes),{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":"inline; filename=fahrzeugfoto.jpg"}});
  }catch(e){return requestError(e);}
}
export async function DELETE(request:Request){
  try{
    await admin();
    const {id}=await boundedJson(request,1024);
    if(!validId(id))throw new RequestError("Ungültige Anfrage.");
    const result=await getDb().portalRequest.updateMany({where:{id},data:{photos:"[]"}});
    if(!result.count)throw new RequestError("Anfrage nicht gefunden.",404);
    return NextResponse.json({ok:true},{headers});
  }catch(e){return requestError(e);}
}
