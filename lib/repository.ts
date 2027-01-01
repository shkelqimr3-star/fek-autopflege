import { QUOTE_PENDING, QUOTE_DONE, QUOTE_REJECTED } from "./online-request";
import { invoicingEnabled } from "@/lib/invoicing-availability";
import { storedBookingDate, berlinDayBounds, berlinMonthBounds } from "@/lib/booking-time";
import { summarizeOrders } from "@/lib/dashboard-metrics";
import { displayPlate } from "@/lib/format";
import { getDb } from "@/lib/db";
import type { SessionUser } from "@/lib/auth";
import { expandWorkshop, type WorkshopRows } from "./workshop-rows";
import type { AppData, Vehicle } from "@/lib/workshop-types";
export async function loadAppData(role: SessionUser["role"]): Promise<AppData> {
  return expandWorkshop(await loadWorkshopRows(role));
}

export async function loadWorkshopRows(role: SessionUser["role"]): Promise<WorkshopRows> {
  const prisma = getDb();
  const admin=role==="ADMIN", mechanic=role==="MECHANIC", reception=role==="RECEPTION";
  const workOrderFields={id:true,number:true,customerId:true,vehicleId:true,customerComplaint:true,diagnosis:true,workPerformed:true,laborHours:true,mechanicNotes:true,status:true,completedAt:true,createdAt:true};
  const invoiceFields={id:true,number:true,customerId:true,workOrderId:true,type:true,laborCost:true,partsCost:true,discount:true,vatRate:true,total:true,status:true,issuedAt:true};
  const bookingFields={id:true,customerName:true,phone:true,whatsapp:true,email:true,preferredDate:true,preferredTime:true,serviceType:true,message:true,gdprConsent:true,vehicleBrand:true,vehicleModel:true,licensePlate:true,mileage:true,status:true,createdAt:true};
    const now=new Date();
    const {start:todayStart,end:todayEnd}=berlinDayBounds(now);
    const {start:monthStart,end:monthEnd}=berlinMonthBounds(now);

    const [
      customers,
      vehicles,
      appointments,
      workOrders,
      invoices,
      parts,
      reminders,
      maintenancePlans,
      inspections,
      packages,
      bookingRequests,
      staff,
      settings,
      completedToday
    ] = await Promise.all([
      prisma.customer.findMany({ ...(mechanic ? {select:{id:true,name:true}} : {}), orderBy: { name: "asc" } }),
      prisma.vehicle.findMany({ orderBy: { licensePlate: "asc" } }),
      prisma.appointment.findMany({ orderBy: { startsAt: "asc" } }),
      reception ? Promise.resolve([]) : prisma.workOrder.findMany({ select: {...workOrderFields,parts:true,invoice:{select:{id:true}}}, orderBy: { createdAt: "desc" } }),
      mechanic ? Promise.resolve([]) : prisma.invoice.findMany({ select: {...invoiceFields,items:true,workOrder:{select:workOrderFields}}, orderBy: { issuedAt: "desc" } }),
      reception ? Promise.resolve([]) : prisma.part.findMany({ orderBy: { name: "asc" }, ...(mechanic?{select:{id:true,name:true,sku:true,ean:true,oeNumber:true,manufacturerNumber:true,manufacturer:true,quantity:true,sellingPrice:true,lowStockAt:true}}:{}) }),
      prisma.reminder.findMany({ orderBy: { dueAt: "asc" } }),
      prisma.maintenancePlan.findMany({orderBy:[{active:"desc"},{category:"asc"}],select:{id:true,vehicleId:true,category:true,dueDate:true,dueMileage:true,intervalMonths:true,intervalKm:true,active:true,lastServiceDate:true,lastServiceMileage:true,version:true}}),
      reception ? Promise.resolve([]) : prisma.inspection.findMany({ select: {id:true,packageId:true,vehicleId:true,reportNumber:true,notes:true,recommendation:true,estimatedCost:true,createdAt:true,package:true,items:true}, orderBy: { createdAt: "desc" } }),
      reception ? Promise.resolve([]) : prisma.inspectionPackage.findMany({ orderBy: { basePrice: "asc" } }),
      admin ? Promise.all([prisma.portalRequest.findMany({ where:{status:{in:["ANGEFRAGT",QUOTE_PENDING]}},select:bookingFields,orderBy:[{createdAt:"desc"},{id:"desc"}] }),prisma.portalRequest.findMany({where:{status:{in:["ABGELEHNT","BESTAETIGT","KONVERTIERT"]}},select:bookingFields,orderBy:[{createdAt:"desc"},{id:"desc"}],take:3}),prisma.portalRequest.findMany({where:{status:{in:[QUOTE_DONE,QUOTE_REJECTED]}},select:bookingFields,orderBy:[{createdAt:"desc"},{id:"desc"}],take:3})]).then(([pending,recent,quotes])=>[...pending,...recent,...quotes]) : mechanic
        ? prisma.portalRequest.findMany({
            where:{status:"ANGEFRAGT"},
            select:{id:true,customerName:true,preferredDate:true,preferredTime:true,serviceType:true,
              vehicleBrand:true,vehicleModel:true,licensePlate:true,mileage:true,status:true,createdAt:true},
            orderBy:[{createdAt:"desc"},{id:"desc"}]
          })
        : Promise.resolve([]),
      admin ? prisma.staffUser.findMany({ select: { id: true, name: true, email: true, role: true }, orderBy: { role: "asc" } }) : Promise.resolve([]),
      prisma.companySettings.findFirst({select:{id:true,companyName:true,address:true,phone:true,email:true,website:true,taxNumber:true,vatRate:true,invoicePrefix:true,nextInvoiceNumber:true,openingHours:true,weekendAvailability:true,updatedAt:true}}),
      prisma.workOrder.count({ where: { completedAt: { gte: todayStart, lt: todayEnd } } }),
    ]);

    // Derive both rollups from the same ordered rows already returned to the dashboard.
    const todayAppointments = appointments.filter(({startsAt}: {startsAt: Date}) =>
      startsAt >= todayStart && startsAt < todayEnd);
    const monthlyRevenue = admin ? invoices.reduce((sum: number, invoice: {
      type: string; status: string; issuedAt: Date; total: number;
    }) => invoice.type === "Rechnung" && invoice.status === "BEZAHLT" &&
      invoice.issuedAt >= monthStart && invoice.issuedAt < monthEnd ? sum + Math.round(invoice.total * 100) : sum, 0) / 100 : 0;
    const byVehicle = new Map<string, Vehicle>(vehicles.map((v: Vehicle) => [v.id, v]));
    const orderSummary = summarizeOrders(workOrders.map((o: {id:string; status:string; vehicleId:string}) => {
      const vehicle = byVehicle.get(o.vehicleId);
      if (!vehicle) throw new Error("Fahrzeug fehlt.");
      return {id:o.id, status:o.status, vehicle};
    }) as {id:string;status:string;vehicle:Vehicle}[]);
    const workshopVehicles = orderSummary.vehicles.map(vehicle => `${displayPlate(vehicle.licensePlate)} · ${vehicle.brand} ${vehicle.model}`);

    const redact=(key:string,value:any)=>{
      if(["photoBefore","photoAfter","photos","logoDataUrl","snapshot"].includes(key))return "";
      if(mechanic && key==="purchasePrice")return undefined;
      if(mechanic && ["phone","whatsapp","email","address","gdprConsent","taxNumber"].includes(key))return "";
      if(mechanic && value && typeof value==="object" && "gdprConsent" in value && "phone" in value) return {id:value.id,name:value.name,phone:"",whatsapp:"",email:"",address:"",notes:"",gdprConsent:false,vehicles:value.vehicles};
      if(!admin && key==="taxNumber")return "";
      return value;
    };
    return JSON.parse(
      JSON.stringify({
        format: "rows-v1",
        customers: mechanic ? customers.map((c:{id:string;name:string}) => ({id:c.id,name:c.name,phone:"",gdprConsent:false})) : customers,
        vehicles,
        appointments,
        todayAppointments: todayAppointments.map((a: {id:string}) => a.id),
        workOrders,
        invoices,
        parts,
        reminders,
        maintenancePlans,
        inspections,
        packages,
        bookingRequests: bookingRequests.map((r:any)=>({...r,preferredDate:storedBookingDate(r.preferredDate,r.preferredTime)?.toISOString()??null})),
        staff,
        invoicingEnabled: invoicingEnabled(),
        settings: settings ?? {
          companyName: "F.E.K Autopflege",
          logoDataUrl: "",
          address: "Birkenstraße 5, 71573 Allmersbach im Tal",
          phone: "0151 68809303",
          email: "f.e.k-autopflege@outlook.de",
          website: "",
          taxNumber: "",
          vatRate: 19,
          invoicePrefix: "RE",
          nextInvoiceNumber: 1,
          openingHours: "",
          weekendAvailability: true
        },
        metrics: {
          openWorkOrders: orderSummary.open,
          completedToday,
          monthlyRevenue,
          workshopVehicles
        }
      },redact)
    );

}
export async function findInvoice(id:string){return getDb().invoice.findUnique({where:{id},include:{customer:true,workOrder:{include:{vehicle:true}},items:true}});}
export async function findInspection(id:string){return getDb().inspection.findUnique({where:{id},include:{package:true,vehicle:{include:{customer:true}},items:true}});}
export async function getCompanySettings(){return (await getDb().companySettings.findFirst()) ?? {companyName:"F.E.K Autopflege",address:"Birkenstraße 5, 71573 Allmersbach im Tal",phone:"0151 68809303",email:"f.e.k-autopflege@outlook.de",taxNumber:"",vatRate:19};}
