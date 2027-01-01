import { checkAppointment } from "@/lib/appointment-guard";
import { appointmentInputDate } from "@/lib/booking-time";
import { normalizePartCatalogue } from "@/lib/part-catalogue";
import { registrationDbFields } from "@/lib/vehicle-registration";
import { allocateOrderNumber } from "@/lib/order-number";
import { invoicingEnabled, invoicingDisabledMessage } from "@/lib/invoicing-availability";
import { BillingError, calculateDocument, parseDocumentDate } from "@/lib/billing";
import { appointmentStatuses } from "@/lib/workshop-workflow";
import type { Prisma } from "@prisma/client";
import { recordRetryId, validRetryKey } from "@/lib/record-retry";
import { randomUUID } from "crypto";
import { boundedJson, imageData, RequestError } from "@/lib/request-security";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COOKIE_NAME, hashPassword, readSession } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Kind = "customer" | "vehicle" | "appointment" | "order" | "invoice" | "part" | "reminder" | "inspection" | "staff";

const rolePermissions: Record<string, Kind[]> = {
  ADMIN: ["customer", "vehicle", "appointment", "order", "invoice", "part", "reminder", "inspection", "staff"],
  MECHANIC: ["vehicle", "order", "part", "reminder", "inspection"],
  RECEPTION: ["customer", "vehicle", "appointment", "invoice", "reminder"]
};

function dateOrNow(value?: string) {
  if (!value) return new Date();
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

async function requirePermission(kind: Kind) {
  const user = await readSession(cookies().get(COOKIE_NAME)?.value);
  if (!user) {
    return { error: NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 }) };
  }
  if (!rolePermissions[user.role]?.includes(kind)) {
    return { error: NextResponse.json({ error: "Keine Berechtigung für diese Aktion." }, { status: 403 }) };
  }
  return { user };
}

class RecordError extends Error {}
function invalid(message:string): never {throw new RecordError(message);}
function textValue(v:unknown, label:string){const value=String(v??"").trim();if(!value)invalid(label+" fehlt.");return value;}
function numeric(v:unknown,label:string,integer=false){const n=Number(v);if(v===""||v===undefined||!Number.isFinite(n)||n<0||n>1000000000||(integer&&!Number.isSafeInteger(n)))invalid(label+" ist ungültig.");return n;}
function dbError(error:unknown){
  if(error instanceof RequestError)return NextResponse.json({error:error.message},{status:error.status});
  if(error instanceof RecordError||error instanceof BillingError)return NextResponse.json({error:error.message},{status:400});
  const code=(error as {code?:string})?.code;
  if(code==="P2034")return NextResponse.json({error:"Gleichzeitige Änderung. Bitte erneut versuchen."},{status:409});
  if(code==="P2002")return NextResponse.json({error:"Diese Nummer ist bereits vergeben."},{status:409});
  if(code==="P2025")return NextResponse.json({error:"Datensatz nicht gefunden."},{status:404});
  if(code==="P2003")return NextResponse.json({error:"Datensatz ist mit anderen Daten verknüpft."},{status:409});
  return NextResponse.json({error:"Aktion fehlgeschlagen. Bitte erneut versuchen."},{status:500});
}
async function selectedCustomer(db:any,values:Record<string,string>) {
  const id=textValue(values.customerId,"Kunde");
  const customer=await db.customer.findUnique({where:{id}});
  if(!customer)invalid("Kunde nicht gefunden.");
  return customer;
}
async function selectedVehicle(db:any,values:Record<string,string>,customerId?:string){
  const id=textValue(values.vehicleId,"Fahrzeug");
  const vehicle=await db.vehicle.findUnique({where:{id}});
  if(!vehicle||(customerId&&vehicle.customerId!==customerId))invalid("Fahrzeug passt nicht zum Kunden.");
  return vehicle;
}
function optionalVehicleNumber(value: string | undefined, field: "year" | "mileage") {
  if (value == null || String(value).trim() === "") return null;
  const n = numeric(value, field === "year" ? "Baujahr" : "Kilometerstand", true);
  if (field === "year" && (n < 1886 || n > new Date().getFullYear()+1)) invalid("Baujahr ist ungültig.");
  return n;
}
function optionalVehicleDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==value) invalid("Ungültiges Datum.");
  return date;
}
function registrationFields(values:Record<string,string>){try{return registrationDbFields(values);}catch(e){invalid(e instanceof Error?e.message:"Fahrzeugdaten ungültig.");}}
function partFields(values:Record<string,string>,creating:boolean){
 const data:Record<string,string|number|null>={};
 try{Object.assign(data,normalizePartCatalogue(values));}catch(e){invalid(e instanceof Error?e.message:"Katalogdaten ungültig.");}
 for(const [key,label] of [["name","Artikelname"],["sku","Artikelnummer"]]) if(creating||values[key]!==undefined)data[key]=textValue(values[key],label);
 for(const [key,label] of [["purchasePrice","Einkaufspreis"],["sellingPrice","Verkaufspreis"],["lowStockAt","Mindestbestand"]]) if(creating||values[key]!==undefined)data[key]=numeric(values[key]??(key==="lowStockAt"?3:0),label,key==="lowStockAt");
 if(creating)data.quantity=numeric(values.quantity??0,"Bestand",true);
 return data;
}

export async function POST(request: Request) {
  let body:any;try{body=await boundedJson(request,1500000);}catch(e){return dbError(e);}
  const kind = body.kind as Kind;
  const values = (body.values || {}) as Record<string, string>;
  const permission = await requirePermission(kind);
  if (permission.error) return permission.error;

  if(permission.user?.role==="MECHANIC" && (kind==="part" || (kind==="order" && ["BEZAHLT","ABGEHOLT"].includes(values.status))))return NextResponse.json({error:"Keine Berechtigung für diese Aktion."},{status:403});
  const db = getDb();
  const key = request.headers.get("Idempotency-Key");
  const model = {customer:"customer", vehicle:"vehicle", appointment:"appointment", order:"workOrder",
    invoice:"invoice", part:"part", reminder:"reminder", inspection:"inspectionPackage", staff:"staffUser"}[kind];
  let retryId: string | undefined;
  try {
    if (key !== null) {
      if (!validRetryKey(key)) invalid("Ungültige Vorgangsnummer.");
      retryId = recordRetryId(permission.user!.id, kind, key, values);
    }
    const identity = retryId ? {id:retryId} : {};
    if (kind === "customer") {
      await db.customer.create({
        data: {
          ...identity,
          name: values.name || "Neuer Kunde",
          phone: values.phone || "",
          whatsapp: values.whatsapp || values.phone || "",
          email: values.email || "",
          address: values.address || "",
          notes: values.notes || "",
          gdprConsent: values.gdprConsent === "on" || values.gdprConsent === "true"
        }
      });
    }

    if (kind === "vehicle") {
      const customer = await selectedCustomer(db, values);
      await db.vehicle.create({
        data: {
          ...identity,
          customerId: customer.id,
          brand: values.brand || "",
          model: values.model || "",
          licensePlate: values.licensePlate || `NEU-${Date.now()}`,
          vin: values.vin || "",
          ...registrationFields(values),
          mileage: optionalVehicleNumber(values.mileage,"mileage"),
          engine: values.engine || "",
          year: optionalVehicleNumber(values.year,"year"),
          fuelType: values.fuelType || "",
          tuvDate: optionalVehicleDate(values.tuvDate),
          lastOilService: optionalVehicleDate(values.lastOilService),
          nextOilService: optionalVehicleDate(values.nextOilService),
          notes: values.notes || ""
        }
      });
    }

    if (kind === "appointment") {
      const customer = await selectedCustomer(db, values);
      const vehicle = await selectedVehicle(db, values, customer.id);
      if (!vehicle) return NextResponse.json({ error: "Bitte zuerst ein Fahrzeug anlegen." }, { status: 400 });
      const startsAt=appointmentInputDate(textValue(values.startsAt,"Beginn"));
      if(!startsAt)invalid("Ungültiger Terminbeginn.");
      const endsAt=values.endsAt?appointmentInputDate(values.endsAt):new Date(startsAt!.getTime()+60*60*1000);
      if(!endsAt||endsAt<=startsAt!)invalid("Ungültiger Terminzeitraum.");
      if(values.status&&!appointmentStatuses.some(s=>s===values.status))invalid("Ungültiger Terminstatus.");
      await db.$transaction(async (tx: Prisma.TransactionClient) => {
        if (retryId && await tx.appointment.findUnique({where:{id:retryId},select:{id:true}})) return;
        const status = values.status || "ANGEFRAGT";
        await checkAppointment(tx, startsAt, endsAt, status);
        await tx.appointment.create({data:{
          ...identity, customerId:customer.id, vehicleId:vehicle.id, startsAt, endsAt,
          title:values.title || "Werkstatttermin", notes:values.notes || "", status
        }});
      }, {isolationLevel:"Serializable"});
    }

    if (kind === "order") {
      await db.$transaction(async(tx:Prisma.TransactionClient)=>{
      const customer = await selectedCustomer(tx, values);
      const vehicle = await selectedVehicle(tx, values, customer.id);
      if (!vehicle) invalid("Bitte zuerst ein Fahrzeug anlegen.");
      if(values.status&&!["GEPLANT","ANGENOMMEN","DIAGNOSE_LAEUFT","WARTET_AUF_TEILE","IN_ARBEIT","FERTIG","BEZAHLT","ABGEHOLT"].includes(values.status))invalid("Ungültiger Auftragsstatus.");
      await tx.workOrder.create({
        data: {
          ...identity,
          number: await allocateOrderNumber(tx),
          customerId: customer.id,
          vehicleId: vehicle.id,
          customerComplaint: values.customerComplaint || "Kundenbeanstandung erfassen",
          diagnosis: values.diagnosis || "",
          workPerformed: values.workPerformed || "",
          laborHours: Number(values.laborHours || 0),
          mechanicNotes: values.mechanicNotes || "",
          status: values.status || "GEPLANT",
          photoBefore: imageData(values.photoBefore),
          photoAfter: imageData(values.photoAfter)
        }
      });
      });
    }

    if (kind === "invoice") {
      const customer = await selectedCustomer(db, values);
      const type=values.type||"Rechnung";
      if(!["Rechnung","Angebot"].includes(type))invalid("Ungültiger Belegtyp.");
      if(type==="Rechnung"&&!invoicingEnabled())throw new RequestError(invoicingDisabledMessage,403);
      let raw:unknown;
      if(values.lines!==undefined){
        if(typeof values.lines!=="string"||values.lines.length>40000)invalid("Ungültige Positionen.");
        try{raw=JSON.parse(values.lines);}catch{invalid("Ungültige Positionen.");}
      }else{
        // Compatibility with old clients: preserve totals, not the old inconsistent quantity/price row.
        raw=[{category:"labor",description:values.description||"Arbeitslohn",quantity:"1",unitPrice:values.laborCost||"0"},{category:"material",description:"Material",quantity:"1",unitPrice:values.partsCost||"0"}];
      }
      const totals=calculateDocument(raw,values.discount||"0",values.vatRate??"19");
      const serviceDate=parseDocumentDate(values.serviceDate,"Leistungsdatum");
      const validUntil=parseDocumentDate(values.validUntil,type==="Rechnung"?"Zahlungsziel":"Gültig bis");
      const {laborCost,partsCost,discount,vatRate,total}=totals;
      await db.$transaction(async(tx:any)=>{
        const settings=await tx.companySettings.findFirst();
        if(type==="Rechnung"&&(!settings?.taxNumber?.trim()||!settings?.address?.trim()||!settings?.companyName?.trim()))invalid("Bitte zuerst Steuernummer/USt-IdNr., Firmenname und Anschrift in den Einstellungen eintragen.");
        if(!settings)invalid("Bitte zuerst Firmeneinstellungen vervollständigen.");
        if(type==="Rechnung"&&!serviceDate)invalid("Leistungsdatum fehlt.");
        const currentCustomer=await tx.customer.findUnique({where:{id:customer.id}});
        if(!currentCustomer)invalid("Kunde nicht gefunden.");
        const snapshot={document:{version:2,serviceDate:serviceDate??null,validUntil:validUntil??null,lines:totals.lines,net:totals.net,tax:totals.tax},customer:{name:currentCustomer.name,address:currentCustomer.address,email:currentCustomer.email},company:{companyName:settings.companyName,address:settings.address,phone:settings.phone,email:settings.email,taxNumber:settings.taxNumber}};
        let number:string;
        const year=new Date().getFullYear();
        if(type==="Angebot")number=`ANG-${year}-${randomUUID().replaceAll("-","").slice(0,12).toUpperCase()}`;
        else {
          const updated=await tx.companySettings.update({where:{id:settings.id},data:{nextInvoiceNumber:{increment:1}}});
          number=`${settings.invoicePrefix}-${year}-${String(updated.nextInvoiceNumber-1).padStart(6,"0")}`;
        }
        await tx.invoice.create({
        data: {
          ...identity,
          number,
          snapshot,
          customerId: customer.id,
          type,
          laborCost,
          partsCost,
          discount,
          vatRate,
          total,
          status: "OFFEN",
          items: {create: totals.lines.map(line=>({description:line.description,quantity:line.quantity,unitPrice:line.unitPrice}))}
        }
      });
      },{isolationLevel:"Serializable"});
    }

    if (kind === "part") {
      await db.part.create({data: {...identity,...partFields({...values,sku:values.sku?.trim()||`SKU-${Date.now()}`},true)}});
    }

    if (kind === "reminder") {
      const vehicle = await selectedVehicle(db, values);
      if (!vehicle) return NextResponse.json({ error: "Bitte zuerst ein Fahrzeug anlegen." }, { status: 400 });
      await db.reminder.create({
        data: {
          ...identity,
          vehicleId: vehicle.id,
          type: values.type || "INDIVIDUELL",
          dueAt: dateOrNow(values.dueAt),
          message: values.message || "Neue Erinnerung",
          done: false
        }
      });
    }

    if (kind === "inspection") {
      const checklist = values.checklist ? values.checklist.split("\n").filter(Boolean) : [];
      await db.inspectionPackage.create({
        data: {
          ...identity,
          name: values.name || "Neues Inspektionspaket",
          description: values.description || "",
          basePrice: Number(values.basePrice || 0),
          checklist: JSON.stringify(checklist)
        }
      });
    }

    if (kind === "staff") {
      if (!values.password || values.password.length < 8 || Buffer.byteLength(values.password)>256) return NextResponse.json({ error: "Passwort muss mindestens 8 Zeichen haben." }, { status: 400 });
      const role=({Mechanic:"MECHANIC",Reception:"RECEPTION",Admin:"ADMIN"} as Record<string,string>)[values.role]||values.role||"MECHANIC";
      if(!["ADMIN","MECHANIC","RECEPTION"].includes(role))invalid("Ungültige Rolle.");
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email||"")||values.email.length>254)invalid("Ungültige E-Mail-Adresse.");
      await db.staffUser.create({data:{...identity,name:values.name||"Neuer Benutzer",email:values.email.trim().toLowerCase(),passwordHash:await hashPassword(values.password),role}});
    }

    return NextResponse.json({ ok: true });
  } catch(error) {
    // Only acknowledge the exact same committed write. Unrelated unique
    // conflicts (e.g. another vehicle with that plate) remain real errors.
    const code = (error as {code?:string})?.code;
    if (retryId && (code === "P2002" || code === "P2034")) {
      try {
        const saved = await db[model].findUnique({where:{id:retryId}, select:{id:true}});
        if (saved?.id === retryId) return NextResponse.json({ok:true});
      } catch (lookupError) { return dbError(lookupError); }
    }
    return dbError(error);
  }
}

export async function PUT(request: Request) {
  let body:any;try{body=await boundedJson(request,1500000);}catch(e){return dbError(e);}
  const kind = body.kind as Kind;
  const id = String(body.id || "");
  const values = (body.values || {}) as Record<string, string>;
  const permission = await requirePermission(kind);
  if (permission.error) return permission.error;
  if(permission.user?.role==="MECHANIC"){
    if(kind==="part"&&(values.delta===undefined||Object.keys(values).some(key=>key!=="delta")))return NextResponse.json({error:"Mechaniker dürfen nur den Bestand ändern."},{status:403});
    if(kind==="order"&&["BEZAHLT","ABGEHOLT"].includes(values.status))return NextResponse.json({error:"Nur Admins dürfen diesen Auftragsstatus setzen."},{status:403});
  }
  const db = getDb();
  try {
    if (kind === "customer") {
      const data:Record<string,unknown>={};
      for(const field of ["name","phone","whatsapp","email","address","notes"])if(values[field]!==undefined)data[field]=field==="name"?textValue(values[field],"Name"):String(values[field]).trim();
      if(values.gdprConsent!==undefined)data.gdprConsent=values.gdprConsent==="true";
      await db.customer.update({where:{id},data});
    }
    if (kind === "vehicle") {
      const data:Record<string,unknown>={...registrationFields(values)};
      for(const field of ["brand","model","licensePlate","vin","engine","fuelType","notes"])if(values[field]!==undefined)data[field]=["brand","model","licensePlate"].includes(field)?textValue(values[field],field):String(values[field]).trim();
      for(const field of ["mileage","year"] as const) if(values[field]!==undefined) data[field]=optionalVehicleNumber(values[field],field);
      for(const field of ["tuvDate","lastOilService","nextOilService"]) if(values[field]!==undefined) data[field]=optionalVehicleDate(values[field]);
      await db.vehicle.update({where:{id},data});
    }
    if (kind === "part") {
      if(values.delta!==undefined){
        const delta=Number(values.delta);
        if(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>1000000)invalid("Ungültige Menge.");
        const updated=await db.part.updateMany({where:{id,quantity:delta<0?{gte:-delta}:{lte:1000000000-delta}},data:{quantity:{increment:delta}}});
        if(updated.count!==1)invalid("Artikel fehlt oder Bestand reicht nicht aus. Bitte aktualisieren.");
      }else{
        const data=partFields(values,false);
        if(!Object.keys(data).length)invalid("Keine Änderungen.");
        await db.part.update({where:{id},data});
      }
    }
    if (kind === "order") {
      if(values.materialPartId||values.returnMaterial){
        await db.$transaction(async(tx:any)=>{
          const order=await tx.workOrder.findUnique({where:{id},select:{status:true,invoice:{select:{id:true}}}});
          if(!order||order.invoice||["FERTIG","BEZAHLT","ABGEHOLT"].includes(order.status))invalid("Dieser Auftrag ist abgeschlossen oder bereits abgerechnet.");
          if(values.returnMaterial){
            if(!values.returnMaterial.startsWith("material-"))invalid("Diese Buchung kann nicht automatisch zurückgegeben werden.");
            const item=await tx.workOrderPart.findFirst({where:{id:values.returnMaterial,workOrderId:id}});
            if(!item?.partId)invalid("Materialbuchung nicht gefunden.");
            await tx.workOrderPart.delete({where:{id:item.id}});
            await tx.part.update({where:{id:item.partId},data:{quantity:{increment:item.quantity}}});
          }else{
            const qty=numeric(values.materialQuantity,"Menge",true);
            if(qty<1||qty>1000000||!/^material-[a-f0-9-]{36}$/i.test(values.materialId||""))invalid("Ungültige Materialbuchung.");
            const existing=await tx.workOrderPart.findUnique({where:{id:values.materialId}});
            if(existing){if(existing.workOrderId===id&&existing.partId===values.materialPartId&&existing.quantity===qty)return;invalid("Buchungsnummer bereits verwendet.");}
            const part=await tx.part.findUnique({where:{id:values.materialPartId}});
            if(!part)invalid("Artikel nicht gefunden.");
            const result=await tx.part.updateMany({where:{id:part.id,quantity:{gte:qty}},data:{quantity:{decrement:qty}}});
            if(result.count!==1)invalid("Nicht genügend Bestand vorhanden.");
            await tx.workOrderPart.create({data:{id:values.materialId,workOrderId:id,partId:part.id,name:part.name,quantity:qty,unitPrice:part.sellingPrice}});
          }
        },{isolationLevel:"Serializable"});
      }else{
        const data:Record<string,unknown>={};
        for(const field of ["customerComplaint","diagnosis","workPerformed","mechanicNotes"])if(values[field]!==undefined)data[field]=field==="customerComplaint"?textValue(values[field],"Auftrag"):String(values[field]).trim();
        if(values.laborHours!==undefined)data.laborHours=numeric(values.laborHours,"Arbeitszeit");
        if(values.status!==undefined){
          const status=values.status;
          if(!["GEPLANT","ANGENOMMEN","DIAGNOSE_LAEUFT","WARTET_AUF_TEILE","IN_ARBEIT","FERTIG","BEZAHLT","ABGEHOLT"].includes(status))invalid("Ungültiger Auftragsstatus.");
          data.status=status;data.completedAt=["FERTIG","BEZAHLT","ABGEHOLT"].includes(status)?(await db.workOrder.findUnique({where:{id},select:{completedAt:true}}))?.completedAt||new Date():null;
        }
        if(!Object.keys(data).length)invalid("Keine Änderungen.");
        if(permission.user?.role==="MECHANIC"&&values.status!==undefined){
          const updated=await db.workOrder.updateMany({where:{id,status:{notIn:["BEZAHLT","ABGEHOLT"]}},data});
          if(updated.count!==1)return NextResponse.json({error:"Auftrag nicht gefunden oder Zahlung/Abholung bereits abgeschlossen."},{status:409});
        }else await db.workOrder.update({where:{id},data});
      }
    }
    if (kind === "appointment") {
      await db.$transaction(async (tx:Prisma.TransactionClient)=>{
        const current=await tx.appointment.findUnique({where:{id}});
        if(!current)invalid("Termin nicht gefunden.");
        const data:Record<string,unknown>={};
        if(values.status!==undefined){
          if(!appointmentStatuses.some(s=>s===values.status))invalid("Ungültiger Terminstatus.");
          data.status=values.status;
        }
        if(values.title!==undefined)data.title=textValue(values.title,"Terminart");
        if(values.notes!==undefined)data.notes=String(values.notes).trim();
        if(values.startsAt!==undefined||values.endsAt!==undefined){
          const from=appointmentInputDate(values.startsAt??current!.startsAt.toISOString());
          const to=appointmentInputDate(values.endsAt??current!.endsAt.toISOString());
          if(!from||!to||to<=from)invalid("Ungültiger Terminzeitraum.");
          data.startsAt=from;data.endsAt=to;
        }
        if(!Object.keys(data).length)invalid("Keine Änderungen.");
        const start = data.startsAt instanceof Date ? data.startsAt : current.startsAt;
        const end = data.endsAt instanceof Date ? data.endsAt : current.endsAt;
        const status = values.status ?? current.status;
        if (+start !== +current.startsAt || +end !== +current.endsAt || status !== current.status) {
          await checkAppointment(tx, start, end, status, id);
        }
        await tx.appointment.update({where:{id},data});
      },{isolationLevel:"Serializable"});
    }
    if (kind === "invoice") {
      if(!["OFFEN","TEILZAHLUNG","BEZAHLT"].includes(values.status))invalid("Ungültiger Zahlungsstatus.");
      const invoice=await db.invoice.findUnique({where:{id},select:{type:true}});
      if(invoice?.type!=="Rechnung")invalid("Nur Rechnungen haben einen Zahlungsstatus.");
      await db.invoice.update({where:{id},data:{status:values.status}});
    }
    if (kind === "reminder") {
      if(!["true","false"].includes(values.done))invalid("Ungültiger Erinnerungsstatus.");
      await db.reminder.update({where:{id},data:{done:values.done==="true"}});
    }
    return NextResponse.json({ ok: true });
  } catch(error) {
    return dbError(error);
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") as Kind;
  const id = searchParams.get("id") || "";
  const permission = await requirePermission(kind);
  if (permission.error) return permission.error;
  if ((kind === "customer" || kind === "vehicle") && permission.user?.role !== "ADMIN") {
    return NextResponse.json({error:"Nur Admins dürfen Kunden oder Fahrzeuge löschen."},{status:403});
  }
  const db = getDb();
  try {
    if (kind === "customer") {
      await db.$transaction(async(tx:any)=>{
        if(await tx.maintenancePlan.count({where:{vehicle:{customerId:id}}}))invalid("Kunde besitzt Wartungspläne und kann nicht gelöscht werden.");
        if(await tx.vehicleServiceEntry.count({where:{vehicle:{customerId:id}}}))invalid("Kunde besitzt eine Servicehistorie und kann nicht gelöscht werden.");
        if(await tx.workOrder.count({where:{customerId:id}})||await tx.invoice.count({where:{customerId:id}}))invalid("Kunde besitzt Aufträge oder Belege und kann nicht gelöscht werden.");
        await tx.customer.delete({where:{id}});
      },{isolationLevel:"Serializable"});
    }
    if (kind === "vehicle") {
      if(await db.maintenancePlan.count({where:{vehicleId:id}}))invalid("Fahrzeug besitzt Wartungspläne und kann nicht gelöscht werden.");
      if(await db.vehicleServiceEntry.count({where:{vehicleId:id}}))invalid("Fahrzeug besitzt eine Servicehistorie und kann nicht gelöscht werden.");
      if(await db.workOrder.count({where:{vehicleId:id}}))invalid("Fahrzeug besitzt Aufträge und kann nicht gelöscht werden.");
      await db.vehicle.delete({where:{id}});
    }
    if (kind === "appointment") await db.appointment.delete({ where: { id } });
    if (kind === "order") {
      if(permission.user?.role!=="ADMIN")return NextResponse.json({error:"Nur Admins dürfen Aufträge löschen."},{status:403});
      await db.$transaction(async(tx:any)=>{
        if(await tx.workOrderAcceptance.count({where:{workOrderId:id}})||await tx.workOrderPhoto.count({where:{workOrderId:id}}))invalid("Auftrag enthält Fahrzeugdokumentation und kann nicht gelöscht werden.");
        if(await tx.workOrderPart.count({where:{workOrderId:id}})||await tx.invoice.count({where:{workOrderId:id}}))invalid("Auftrag enthält Materialbuchungen oder Belege und kann nicht gelöscht werden.");
        await tx.workOrder.delete({where:{id}});
      },{isolationLevel:"Serializable"});
    }
    if (kind === "invoice") return NextResponse.json({error:"Belege dürfen nicht gelöscht werden. Bitte eine Korrektur mit der Buchhaltung abstimmen."},{status:403});
    if (kind === "part") {
      if(permission.user?.role!=="ADMIN")return NextResponse.json({error:"Nur Admins dürfen Artikel löschen."},{status:403});
      if(await db.workOrderPart.count({where:{partId:id}}))return NextResponse.json({error:"Artikel wird in Aufträgen verwendet und kann nicht gelöscht werden."},{status:409});
      await db.part.delete({where:{id}});
    }
    if (kind === "reminder") await db.reminder.delete({ where: { id } });
    if (kind === "inspection") await db.inspectionPackage.delete({ where: { id } });
    if (kind === "staff") {
      if(id===permission.user?.id)invalid("Sie können Ihr eigenes Konto nicht löschen.");
      await db.$transaction(async(tx:any)=>{
        const target=await tx.staffUser.findUnique({where:{id}});
        if(target?.role==="ADMIN" && await tx.staffUser.count({where:{role:"ADMIN"}})<=1)invalid("Mindestens ein Admin muss vorhanden bleiben.");
        await tx.staffUser.delete({where:{id}});
      },{isolationLevel:"Serializable"});
    }
    return NextResponse.json({ ok: true });
  } catch(error) {
    return dbError(error);
  }
}
