import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { readSession, COOKIE_NAME } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { boundedJson, requestError } from "@/lib/request-security";
import { PurchaseError, requiredText, optionalText, requestId, positiveQuantity, priceCents, expectedDate, transition, receiptPlan } from "@/lib/purchasing";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
async function admin(){
 const user=await readSession(cookies().get(COOKIE_NAME)?.value);
 if(!user)throw new PurchaseError("Nicht angemeldet.",401);
 if(user.role!=="ADMIN")throw new PurchaseError("Keine Berechtigung.",403);
}
function failure(e:unknown){
 if(e instanceof PurchaseError)return reply({error:e.message},e.status);
 const code=(e as {code?:string})?.code;
 if(code==="P2034")return reply({error:"Gleichzeitige Änderung. Bitte erneut versuchen."},409);
 if(code==="P2002")return reply({error:"Datensatz bereits vorhanden. Bitte Daten prüfen."},409);
 if(code==="P2003"||code==="P2025")return reply({error:"Verknüpfter Datensatz fehlt."},409);
 return requestError(e);
}
export async function GET(){
 try{
  await admin();const db=getDb();
  const [suppliers,orders]=await Promise.all([
   db.supplier.findMany({orderBy:{name:"asc"}}),
   db.purchaseOrder.findMany({include:{supplier:{select:{name:true}}},orderBy:{createdAt:"desc"}})
  ]);
  return reply({suppliers,orders});
 }catch(e){return failure(e);}
}
export async function POST(request:Request){
 try{
  await admin();
  const origin=request.headers.get("origin");
  if(origin&&new URL(origin).host!==new URL(request.url).host)throw new PurchaseError("Ungültige Herkunft.",403);
  const input=await boundedJson(request,8192);
  const db=getDb();
  await db.$transaction(async(tx:any)=>{
   if(input.action==="supplier"){
    const id=requestId(input.id);
    const data={name:requiredText(input.name,"Lieferant"),email:optionalText(input.email,254),phone:optionalText(input.phone,80),notes:optionalText(input.notes)};
    if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))throw new PurchaseError("Ungültige E-Mail-Adresse.");
    const existing=await tx.supplier.findUnique({where:{id}});
    if(existing){if(Object.entries(data).some(([k,v])=>existing[k]!==v))throw new PurchaseError("Vorgangs-ID bereits verwendet.",409);return;}
    await tx.supplier.create({data:{id,...data}});
   }else if(input.action==="purchase"){
    const id=requestId(input.id);
    const data={supplierId:requiredText(input.supplierId,"Lieferant"),partId:requiredText(input.partId,"Artikel"),quantity:positiveQuantity(input.quantity),unitCostCents:priceCents(input.price),expectedDate:expectedDate(input.expectedDate),notes:optionalText(input.notes)};
    const existing=await tx.purchaseOrder.findUnique({where:{id}});
    if(existing){if(Object.entries(data).some(([k,v])=>existing[k]!==v))throw new PurchaseError("Vorgangs-ID bereits verwendet.",409);return;}
    const part=await tx.part.findUnique({where:{id:data.partId}});
    const supplier=await tx.supplier.findUnique({where:{id:data.supplierId}});
    if(!part||!supplier)throw new PurchaseError("Artikel oder Lieferant nicht gefunden.",404);
    await tx.purchaseOrder.create({data:{id,...data,partName:part.name,partSku:part.sku}});
   }else if(input.action==="status"){
    const id=requiredText(input.orderId,"Bestellung");
    const order=await tx.purchaseOrder.findUnique({where:{id}});
    if(!order)throw new PurchaseError("Bestellung nicht gefunden.",404);
    if(order.status===input.status&&["ORDERED","CANCELLED"].includes(input.status))return;
    if(!transition(order.status,input.status))throw new PurchaseError("Statuswechsel nicht möglich.",409);
    await tx.purchaseOrder.update({where:{id},data:{status:input.status}});
   }else if(input.action==="receive"){
    const id=requestId(input.id),orderId=requiredText(input.orderId,"Bestellung"),quantity=positiveQuantity(input.quantity);
    const previous=await tx.purchaseReceipt.findUnique({where:{id}});
    if(previous){if(previous.purchaseOrderId!==orderId||previous.quantity!==quantity)throw new PurchaseError("Vorgangs-ID bereits verwendet.",409);return;}
    const order=await tx.purchaseOrder.findUnique({where:{id:orderId}});
    if(!order)throw new PurchaseError("Bestellung nicht gefunden.",404);
    const next=receiptPlan(order,quantity);
    const stock=await tx.part.updateMany({where:{id:order.partId,quantity:{lte:1000000000-quantity}},data:{quantity:{increment:quantity}}});
    if(stock.count!==1)throw new PurchaseError("Lagerbestand konnte nicht aktualisiert werden.",409);
    await tx.purchaseOrder.update({where:{id:orderId},data:next});
    await tx.purchaseReceipt.create({data:{id,purchaseOrderId:orderId,quantity}});
   }else throw new PurchaseError("Unbekannte Aktion.");
  },{isolationLevel:"Serializable"});
  return reply({ok:true});
 }catch(e){return failure(e);}
}
