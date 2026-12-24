import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { Prisma } from "@prisma/client";
import { COOKIE_NAME, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, imageData, rateLimit, RequestError, requestError } from "@/lib/request-security";
import { documentationPermissions, MAX_PHOTOS_PER_PHASE, MAX_PHOTO_BYTES, MAX_SIGNATURE_BYTES, ACCEPTANCE_STATEMENT } from "@/lib/order-documentation";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const privateHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const acceptanceFields={notes:true,signerName:true,signedAt:true,updatedAt:true,statement:true} as const;
const orderFields={id:true,status:true,invoice:{select:{id:true}},acceptance:{select:acceptanceFields}} as const;
function validId(id:unknown):id is string{return typeof id==="string"&&id.length>0&&id.length<=128&&/^[a-zA-Z0-9_-]+$/.test(id);}
function cleanText(value:unknown,max:number,field:string){
  if(typeof value!=="string"||value.length>max)throw new RequestError(field+" ist ungültig.");
  return value.trim();
}
function requiredImage(value:unknown,max:number,signature=false){
  const data=imageData(value,max);
  if(!data||(signature&&!data.startsWith("data:image/png;base64,")))throw new RequestError("Gültiges Bild erforderlich.");
  return data;
}
function asImage(data:string){
  const m=/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(data);
  if(!m)throw new RequestError("Bild nicht verfügbar.",404);
  return new NextResponse(new Uint8Array(Buffer.from(m[2],"base64")),{headers:{...privateHeaders,"Content-Type":m[1]}});
}
async function auth(){
  const user=await readSession(cookies().get(COOKIE_NAME)?.value);
  if(!user)throw new RequestError("Nicht angemeldet.",401);
  return user;
}
export async function GET(request:Request){
  try{
    const user=await auth(), params=new URL(request.url).searchParams;
    const orderId=params.get("orderId");
    if(!validId(orderId))throw new RequestError("Ungültiger Auftrag.");
    const db=getDb(), order=await db.workOrder.findUnique({where:{id:orderId},select:orderFields});
    if(!order)throw new RequestError("Auftrag nicht gefunden.",404);
    const permissions=documentationPermissions(user.role,order.status,!!order.invoice,!!order.acceptance?.signedAt);
    const photoId=params.get("photoId");
    if(photoId!==null){
      if(!validId(photoId))throw new RequestError("Ungültiges Foto.");
      const photo=await db.workOrderPhoto.findFirst({where:{id:photoId,workOrderId:orderId},select:{phase:true,imageData:true}});
      if(!photo||(!permissions.viewAfter&&photo.phase==="AFTER"))throw new RequestError("Foto nicht gefunden.",404);
      return asImage(photo.imageData);
    }
    if(params.get("signature")==="1"){
      if(!permissions.viewSignature)throw new RequestError("Keine Berechtigung.",403);
      const a=await db.workOrderAcceptance.findUnique({where:{workOrderId:orderId},select:{signatureData:true,signedAt:true}});
      if(!a?.signedAt||!a.signatureData)throw new RequestError("Keine Unterschrift vorhanden.",404);
      return asImage(a.signatureData);
    }
    const photos=await db.workOrderPhoto.findMany({where:{workOrderId:orderId,...(!permissions.viewAfter?{phase:"BEFORE"}:{})},select:{id:true,phase:true,createdAt:true},orderBy:{createdAt:"asc"}});
    const a=order.acceptance;
    return NextResponse.json({status:order.status,acceptance:a?{notes:a.notes,signedAt:a.signedAt,signerName:permissions.viewSignature?a.signerName:null,updatedAt:a.updatedAt,statement:a.statement}:null,photos,permissions},{headers:privateHeaders});
  }catch(e){return requestError(e);}
}
export async function POST(request:Request){
  try{
    const user=await auth();
    await rateLimit("documentation:"+user.id,80,900);
    const body=await boundedJson(request,700_000);
    const {orderId,action}=body;
    if(!validId(orderId)||!["note","photo","removePhoto","sign"].includes(action))throw new RequestError("Ungültige Aktion.");
    const db=getDb();
    await db.$transaction(async(tx:Prisma.TransactionClient)=>{
      // Serializes photo limits, signing and state transitions for this exact order.
      const locked=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "WorkOrder" WHERE "id"=${orderId} FOR UPDATE`;
      if(!locked.length)throw new RequestError("Auftrag nicht gefunden.",404);
      const order=await tx.workOrder.findUnique({where:{id:orderId},select:orderFields});
      if(!order)throw new RequestError("Auftrag nicht gefunden.",404);
      const p=documentationPermissions(user.role,order.status,!!order.invoice,!!order.acceptance?.signedAt);
      if(action==="photo"){
        const {photoId,phase}=body;
        if(!validId(photoId)||!/^photo-[0-9a-f-]{36}$/i.test(photoId)||!["BEFORE","AFTER"].includes(phase))throw new RequestError("Ungültiges Foto.");
        const data=requiredImage(body.image,MAX_PHOTO_BYTES);
        const existing=await tx.workOrderPhoto.findUnique({where:{id:photoId}});
        if(existing){if(existing.workOrderId===orderId&&existing.phase===phase&&existing.imageData===data&&existing.createdByUserId===user.id)return;throw new RequestError("Foto-ID bereits vergeben.",409);}
        if(!(phase==="BEFORE"?p.before:p.after))throw new RequestError("Dokumentation ist gesperrt oder diese Phase ist nicht verfügbar.",403);
        if(await tx.workOrderPhoto.count({where:{workOrderId:orderId,phase}})>=MAX_PHOTOS_PER_PHASE)throw new RequestError("Maximal fünf Fotos pro Phase.");
        await tx.workOrderPhoto.create({data:{id:photoId,workOrderId:orderId,phase,imageData:data,createdByUserId:user.id}});
      }else if(action==="removePhoto"){
        if(!validId(body.photoId))throw new RequestError("Ungültiges Foto.");
        const photo=await tx.workOrderPhoto.findFirst({where:{id:body.photoId,workOrderId:orderId},select:{id:true,phase:true}});
        if(!photo)throw new RequestError("Foto nicht gefunden.",404);
        if(!(photo.phase==="BEFORE"?p.before:p.after))throw new RequestError("Dokumentation ist gesperrt.",403);
        await tx.workOrderPhoto.delete({where:{id:photo.id}});
      }else{
        if(!p.before||(action==="sign"&&!p.sign))throw new RequestError("Annahme ist bereits bestätigt oder nicht bearbeitbar.",403);
        const notes=cleanText(body.notes,4000,"Annahmenotiz");
        const version=order.acceptance?.updatedAt.toISOString()??null;
        if(body.version!==version)throw new RequestError("Annahmedaten wurden geändert. Bitte neu laden.",409);
        if(action==="note"){
          await tx.workOrderAcceptance.upsert({where:{workOrderId:orderId},create:{workOrderId:orderId,notes},update:{notes}});
        }else{
          if(body.confirmed!==true)throw new RequestError("Bitte Bestätigung einholen.");
          const signerName=cleanText(body.signerName,160,"Name");
          if(!signerName)throw new RequestError("Name fehlt.");
          const signatureData=requiredImage(body.signature,MAX_SIGNATURE_BYTES,true);
          const ids=(await tx.workOrderPhoto.findMany({where:{workOrderId:orderId,phase:"BEFORE"},select:{id:true}})).map(x=>x.id).sort();
          if(!Array.isArray(body.photoIds)||body.photoIds.length!==ids.length||JSON.stringify([...body.photoIds].sort())!==JSON.stringify(ids))throw new RequestError("Annahmefotos wurden geändert. Bitte neu laden.",409);
          const values={notes,signerName,signatureData,signedAt:new Date(),signedByUserId:user.id,statement:ACCEPTANCE_STATEMENT};
          await tx.workOrderAcceptance.upsert({where:{workOrderId:orderId},create:{workOrderId:orderId,...values},update:values});
        }
      }
    });
    return NextResponse.json({ok:true},{headers:privateHeaders});
  }catch(e){if((e as {code?:string})?.code==="P2034")return requestError(new RequestError("Gleichzeitige Änderung. Bitte erneut versuchen.",409));return requestError(e);}
}
