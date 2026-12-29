import type { Appointment, AppData, UserRole, WorkOrder } from "./workshop-types";

export const orderStatuses = ["GEPLANT","ANGENOMMEN","DIAGNOSE_LAEUFT","WARTET_AUF_TEILE","IN_ARBEIT","FERTIG","BEZAHLT","ABGEHOLT"] as const;
export type OrderStatus = typeof orderStatuses[number];
export const appointmentStatuses = ["ANGEFRAGT","BESTAETIGT","STORNIERT","ABGESCHLOSSEN"] as const;
export const workflowLabels: Record<string,string> = {
 GEPLANT:"Geplant",ANGENOMMEN:"Angenommen",DIAGNOSE_LAEUFT:"Diagnose läuft",WARTET_AUF_TEILE:"Wartet auf Teile",IN_ARBEIT:"In Arbeit",FERTIG:"Fertig",BEZAHLT:"Bezahlt",ABGEHOLT:"Abgeholt",
 ANGEFRAGT:"Angefragt",BESTAETIGT:"Bestätigt",STORNIERT:"Storniert",ABGESCHLOSSEN:"Abgeschlossen",OFFEN:"Offen",UNBEZAHLT:"Unbezahlt",TEILZAHLUNG:"Teilzahlung",TEILWEISE_BEZAHLT:"Teilzahlung"
};
export const closedOrder=(status:string)=>["FERTIG","BEZAHLT","ABGEHOLT"].includes(status);
export function nextOrderStatus(status:string): OrderStatus | undefined {
  const next:Record<string,OrderStatus>={GEPLANT:"ANGENOMMEN",ANGENOMMEN:"DIAGNOSE_LAEUFT",DIAGNOSE_LAEUFT:"IN_ARBEIT",WARTET_AUF_TEILE:"IN_ARBEIT",IN_ARBEIT:"FERTIG",FERTIG:"BEZAHLT",BEZAHLT:"ABGEHOLT"};
  return next[status];
}
export const boardLanes=[
 {id:"planned",label:"Geplant",statuses:["GEPLANT"]},
 {id:"accepted",label:"Annahme & Diagnose",statuses:["ANGENOMMEN","DIAGNOSE_LAEUFT"]},
 {id:"waiting",label:"Wartet auf Teile",statuses:["WARTET_AUF_TEILE"]},
 {id:"working",label:"In Arbeit",statuses:["IN_ARBEIT"]},
 {id:"ready",label:"Abholbereit",statuses:["FERTIG","BEZAHLT"]},
 {id:"collected",label:"Abgeholt",statuses:["ABGEHOLT"]}
] as const;
export type BoardLaneId=typeof boardLanes[number]["id"]|"other";
export function groupWorkshopOrders<T extends {status:string}>(orders:readonly T[]){
 const grouped=boardLanes.map(lane=>({id:lane.id as BoardLaneId,label:lane.label,orders:[] as T[]}));
 const other:{id:BoardLaneId;label:string;orders:T[]}={id:"other",label:"Sonstige",orders:[]};
 for(const order of orders){
  const index=boardLanes.findIndex(lane=>(lane.statuses as readonly string[]).includes(order.status));
  (index>=0?grouped[index]:other).orders.push(order);
 }
 return other.orders.length?[...grouped,other]:grouped;
}
export function localDayKey(date:Date){
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
}
export function localDateTime(value: Date | string) {
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))return "";
  return localDayKey(d)+"T"+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
}
export function addCalendarDays(value:Date,days:number){
  const next=new Date(value);next.setDate(next.getDate()+days);return next;
}
export function weekDays(value:Date){
  const monday=new Date(value);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  return Array.from({length:7},(_,i)=>addCalendarDays(monday,i));
}
export function activeAppointment(a:Appointment){
  return a.status!=="STORNIERT"&&a.status!=="ABGESCHLOSSEN";
}
export function validAppointmentRange(start:string,end?:string){
  const from=new Date(start);const to=end?new Date(end):new Date(from.getTime()+3600000);
  return Number.isFinite(from.getTime())&&Number.isFinite(to.getTime())&&to.getTime()>from.getTime()?{from,to}:null;
}
export function intersectAppointments(appointments:Appointment[],start:Date,end:Date){
  return appointments.filter(a=>{
    const range=validAppointmentRange(a.startsAt,a.endsAt);
    return range&&range.from<end&&range.to>start;
  }).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
}
export function overlappingIds(appointments:Appointment[]){
  const active=appointments.filter(activeAppointment);
  const overlaps=new Set<string>();
  for(let i=0;i<active.length;i++){
    const a=active[i],ra=validAppointmentRange(a.startsAt,a.endsAt);
    if(!ra)continue;
    for(let j=i+1;j<active.length;j++){
      const b=active[j],rb=validAppointmentRange(b.startsAt,b.endsAt);
      if(rb&&ra.from<rb.to&&rb.from<ra.to){overlaps.add(a.id);overlaps.add(b.id);}
    }
  }
  return overlaps;
}
export function customerRecords(data:AppData,id:string,role:UserRole){
  return {
    vehicles:data.vehicles.filter(v=>v.customerId===id),
    appointments:data.appointments.filter(a=>a.customer.id===id).sort((a,b)=>Date.parse(b.startsAt)-Date.parse(a.startsAt)),
    orders:role==="Admin"?data.workOrders.filter(o=>o.customer.id===id).sort((a,b)=>Date.parse(b.createdAt||"")-Date.parse(a.createdAt||"")):[],
    invoices:role==="Mechanic"?[]:data.invoices.filter(i=>i.customer.id===id).sort((a,b)=>Date.parse(b.issuedAt)-Date.parse(a.issuedAt))
  };
}
const searchNormalize=(value:string)=>value.toLocaleLowerCase("de-DE").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
const compact=(value:string)=>searchNormalize(value).replace(/[^a-z0-9]/g,"");
export function orderMatches(order:WorkOrder,query:string){
  const words=searchNormalize([order.number,order.customer.name,order.vehicle.licensePlate,order.vehicle.brand,order.vehicle.model,order.customerComplaint,order.diagnosis,order.workPerformed,workflowLabels[order.status]||order.status].filter(Boolean).join(" "));
  const identifiers=[compact(order.number),compact(order.vehicle.licensePlate||"")];
  const terms=searchNormalize(query.trim()).split(/\s+/).filter(Boolean);
  return terms.every(term=>words.includes(term)||(/\d/.test(term)&&identifiers.some(id=>id.includes(compact(term)))))||
    (terms.length>0&&/\d/.test(query)&&identifiers.some(id=>id===compact(query)));
}

export type OrderFilter="all"|"active"|"waiting"|"ready"|"collected";
export function orderInFilter(status:string,filter:OrderFilter){
  return filter==="all"||filter==="active"&&!closedOrder(status)||filter==="waiting"&&status==="WARTET_AUF_TEILE"||filter==="ready"&&["FERTIG","BEZAHLT"].includes(status)||filter==="collected"&&status==="ABGEHOLT";
}
export function orderStatusOptions(status:string,canCloseOrder:boolean):string[]{
  if(!canCloseOrder&&["BEZAHLT","ABGEHOLT"].includes(status))return [status];
  return orderStatuses.filter(s=>canCloseOrder||!["BEZAHLT","ABGEHOLT"].includes(s));
}
export type OrderSort="newest"|"oldest"|"status";
export function sortWorkshopOrders<T extends {status:string;createdAt?:string|null;number:string}>(orders:readonly T[],sort:OrderSort){
 const timestamp=(value?:string|null)=>{const t=Date.parse(value||"");return Number.isFinite(t)?t:0;};
 const rank=(status:string)=>{const i=orderStatuses.findIndex(s=>s===status);return i<0?orderStatuses.length:i;};
 return [...orders].sort((a,b)=>{
  const dates=timestamp(b.createdAt)-timestamp(a.createdAt);
  return (sort==="status"?rank(a.status)-rank(b.status)||dates:sort==="oldest"?-dates:dates)||b.number.localeCompare(a.number,"de",{numeric:true});
 });
}
