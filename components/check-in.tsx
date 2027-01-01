"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, ClipboardList, PenLine } from "lucide-react";
import type { AppData } from "@/lib/workshop-types";
import { displayPlate, formatAppointmentDate, formatTime, number } from "@/lib/format";
import { OrderDocumentation } from "@/components/order-documentation";
import { workflowLabels } from "@/lib/workshop-workflow";
type CheckInOrder = { id: string; number: string; vehicleId: string; status: string };
function validOrder(row: unknown): row is CheckInOrder {
  if (!row || typeof row !== "object") return false;
  return ["id", "number", "vehicleId", "status"].every(key =>
    typeof (row as Record<string, unknown>)[key] === "string");
}
export function CheckIn({ data, onRefresh, onOpenOrder, onNewOrder, onNewVehicle }: {
  data: AppData; onRefresh: () => Promise<void>; onOpenOrder?: (id: string) => void;
  onNewOrder?: (customerId: string, vehicleId: string) => void; onNewVehicle?: () => void;
}) {
  const [vehicleId, setVehicleId] = useState(data.vehicles[0]?.id || "");
  const [orderId, setOrderId] = useState("");
  const [orders, setOrders] = useState<CheckInOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded,setLoaded]=useState(false);
  const pending = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const vehicle = data.vehicles.find(v => v.id === vehicleId) || data.vehicles[0];
  const options = orders.filter(o => o.vehicleId === vehicle?.id);
  const selected = options.find(o => o.id === orderId) || (options.length === 1 ? options[0] : undefined);
  const appointment = data.appointments.filter(a => a.vehicle.id === vehicle?.id && !["STORNIERT", "ABGESCHLOSSEN"].includes(a.status)).sort((a,b) => Date.parse(a.startsAt)-Date.parse(b.startsAt))[0];

  const load = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const {signal} = controller;
    try {
      const response = await fetch("/api/checkin", {cache: "no-store", signal});
      const result = await response.json().catch(() => null);
      if (signal.aborted) return;
      if (!response.ok || !Array.isArray(result?.orders) || !result.orders.every(validOrder)) {
        throw new Error(typeof result?.error === "string" ? result.error : "Aufträge konnten nicht geladen werden.");
      }
      setOrders(result.orders);
      setLoaded(true);
    } catch (e) {
      if (signal.aborted) return;
      setOrders([]);
      setLoaded(false);
      setError(e instanceof Error ? e.message : "Aufträge konnten nicht geladen werden.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (data.vehicles.length) void load();
    return () => pending.current?.abort();
  }, [data.workOrders, data.vehicles, load]);

  async function checkIn() {
    if (!selected || selected.status !== "GEPLANT" || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/checkin", { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({orderId:selected.id}) });
      const result = await response.json();
      if (!response.ok || result?.ok !== true) throw new Error(result?.error || "Check-in fehlgeschlagen.");
      // Reflect the confirmed POST immediately. Refreshing the workspace triggers one GET.
      setOrders(current => current.map(order =>
        order.id === selected.id ? {...order, status: "ANGENOMMEN"} : order));
      await onRefresh();
      setNotice("Fahrzeug angenommen. Der Auftragsstatus wurde gespeichert.");
    } catch (e) { setError(e instanceof Error ? e.message : "Check-in fehlgeschlagen."); await load(); }
    finally { setBusy(false); }
  }
  if (!vehicle) return <section className="fek-stock-panel"><h2 className="text-xl font-black">Kein Fahrzeug vorhanden</h2>{onNewVehicle && <button className="fek-action primary mt-4" onClick={onNewVehicle}>Fahrzeug anlegen</button>}</section>;
  return <div className="grid gap-4 min-w-0">
    <section className="fek-stock-panel grid gap-4">
      <div className="flex gap-2 items-center text-signal font-bold text-sm"><PenLine size={18}/> Fahrzeugannahme</div>
      <label className="fek-form-label">Fahrzeug auswählen<select className="fek-edit-input" value={vehicle.id} disabled={busy} onChange={e=>{setVehicleId(e.target.value);setOrderId("");setNotice("");setError("");}}>{data.vehicles.map(v=><option key={v.id} value={v.id}>{displayPlate(v.licensePlate)} · {v.brand} {v.model} · {v.customer?.name}</option>)}</select></label>
      <div className="min-w-0"><h2 className="text-2xl font-black [overflow-wrap:anywhere]">{displayPlate(vehicle.licensePlate)}</h2><p className="mt-1 text-sm text-steel break-words">{vehicle.brand} {vehicle.model} · {vehicle.customer?.name || "Kunde offen"} · {vehicle.mileage==null?"Kilometerstand offen":number.format(vehicle.mileage)+" km"}</p></div>
      {loading ? <p className="text-sm text-steel">Aufträge werden geladen…</p> : !loaded ? <button className="fek-action secondary" onClick={()=>{setError("");setLoading(true);void load();}}>Erneut versuchen</button> : options.length ? <>
      <label className="fek-form-label">Arbeitsauftrag<select className="fek-edit-input" value={selected?.id || ""} disabled={busy} onChange={e=>{setOrderId(e.target.value);setNotice("");setError("");}}><option value="" disabled>Auftrag auswählen</option>{options.map(o=><option key={o.id} value={o.id}>{o.number} · {workflowLabels[o.status] || o.status}</option>)}</select></label>
      {selected && <div className="grid gap-2">
        <button className="fek-action primary w-full" disabled={busy || selected.status!=="GEPLANT"} onClick={checkIn}><CheckCircle2 size={20}/>{busy?"Wird gespeichert…":selected.status==="GEPLANT"?"Ein-Klick Check-in":workflowLabels[selected.status] || selected.status}</button>
        {onOpenOrder && <button className="fek-action secondary w-full" disabled={busy} onClick={()=>onOpenOrder(selected.id)}><ClipboardList size={18}/> Auftrag öffnen</button>}
      </div>}
      </> : <div className="grid gap-2"><p className="text-sm text-steel">Kein offener Arbeitsauftrag für dieses Fahrzeug.</p>{onNewOrder && <button className="fek-action primary" onClick={()=>onNewOrder(vehicle.customerId, vehicle.id)}>Auftrag anlegen</button>}</div>}
      {error && <p role="alert" className="text-sm text-red-600 font-bold">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300 font-bold">{notice}</p>}
    </section>
    <section className="fek-stock-panel grid gap-2"><h2 className="text-xl font-black">Annahmedaten</h2>
      <p className="text-sm">Kunde: {vehicle.customer?.name || "–"}</p><p className="text-sm break-words">FIN: {vehicle.vin || "–"}</p>
      <p className="text-sm">Termin: {appointment ? formatAppointmentDate(appointment.startsAt)+" · "+formatTime(appointment.startsAt) : "Kein Termin"}</p>

    </section>
    {selected&&<OrderDocumentation key={selected.id} orderId={selected.id} mode="checkin" orderStatus={selected.status}/>}
  </div>;
}
