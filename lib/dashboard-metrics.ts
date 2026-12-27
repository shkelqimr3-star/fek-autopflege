/** Dashboard rollups use actual workflow states. No capacity or revenue estimates. */
export function summarizeOrders<T extends {id:string;status:string;vehicle:{id:string}}>(
  orders:readonly T[], overrides:Readonly<Record<string,string>>={}
) {
  const count={open:0,working:0,diagnosing:0,waiting:0,ready:0,planned:0};
  const vehicles=new Map<string,T["vehicle"]>();
  for (const order of orders) {
    const status=overrides[order.id]??order.status;
    if (["GEPLANT","ANGENOMMEN","DIAGNOSE_LAEUFT","WARTET_AUF_TEILE","IN_ARBEIT"].includes(status)) count.open++;
    if (status==="GEPLANT") count.planned++;
    if (status==="DIAGNOSE_LAEUFT") count.diagnosing++;
    if (status==="IN_ARBEIT"||status==="DIAGNOSE_LAEUFT") count.working++;
    if (status==="WARTET_AUF_TEILE") count.waiting++;
    if (status==="FERTIG"||status==="BEZAHLT") count.ready++;
    if (["ANGENOMMEN","DIAGNOSE_LAEUFT","WARTET_AUF_TEILE","IN_ARBEIT","FERTIG","BEZAHLT"].includes(status)) vehicles.set(order.vehicle.id,order.vehicle);
  }
  return {...count,vehicles:Array.from(vehicles.values())};
}
export function summarizeAppointments<T extends {status:string;startsAt:string|Date}>(appointments:readonly T[]) {
  const scheduled=appointments.filter(a=>a.status!=="STORNIERT");
  const pending=scheduled.filter(a=>a.status==="ANGEFRAGT"||a.status==="BESTAETIGT").sort((a,b)=>new Date(a.startsAt).getTime()-new Date(b.startsAt).getTime());
  return {total:scheduled.length,pending,confirmed:pending.filter(a=>a.status==="BESTAETIGT").length,completed:scheduled.filter(a=>a.status==="ABGESCHLOSSEN").length};
}
