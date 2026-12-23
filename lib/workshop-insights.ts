import type { AppData, UserRole, Vehicle, WorkOrder } from "./workshop-types";
import type { Part } from "@/components/inventory";

export type StockSuggestion = { part: Part; target: number; quantity: number };
export function stockSuggestions(parts: Part[]): StockSuggestion[] {
  return parts.filter(p => p.quantity <= p.lowStockAt)
    .map(part => {
      // Keep at least one unit above the warning threshold, including threshold zero.
      const target = Math.max(1, part.lowStockAt + 1, part.lowStockAt * 2);
      return { part, target, quantity: Math.max(0, target - part.quantity) };
    })
    .sort((a,b) => a.part.quantity - b.part.quantity || a.part.name.localeCompare(b.part.name, "de"));
}

export function exactSku(parts: Part[], code: string): Part | undefined {
  const cleaned = code.trim();
  if (!cleaned) return undefined;
  // Prefer an exact match; do not silently select an ambiguous case-insensitive code.
  const exact = parts.find(p => p.sku === cleaned);
  if (exact) return exact;
  const matches = parts.filter(p => p.sku.toLowerCase() === cleaned.toLowerCase());
  return matches.length === 1 ? matches[0] : undefined;
}

export function materialUsage(partId: string, orders: WorkOrder[]) {
  return orders.flatMap(order => {
    const quantity = order.parts.filter(item => item.partId === partId)
      .reduce((sum,item) => sum + item.quantity, 0);
    return quantity > 0 ? [{ order, quantity }] : [];
  }).sort((a,b) => time(b.order.completedAt || b.order.createdAt) - time(a.order.completedAt || a.order.createdAt));
}
const time = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? Date.parse(value) : 0;

export type Activity = {
  id: string;
  type: "order" | "appointment" | "inspection" | "invoice";
  date?: string | null;
  title: string;
  status?: string;
  description?: string | null;
  extra?: string | null;
  pdf?: string;
};

export function vehicleActivity(data: AppData, vehicle: Vehicle, role: UserRole): Activity[] {
  const id = vehicle.id;
  const activities: Activity[] = data.appointments.filter(a => a.vehicle.id === id).map(a => ({
    id: a.id, type: "appointment", date: a.startsAt, title: a.title, status: a.status
  }));
  if (role !== "Reception") {
    activities.push(...data.workOrders.filter(o => o.vehicle.id === id).map(o => ({
      id: o.id, type: "order" as const, date: o.completedAt || o.createdAt,
      title: o.number, status: o.status, description: o.customerComplaint,
      extra: o.workPerformed || o.diagnosis,
    })));
    activities.push(...data.inspections.filter(i => i.vehicle.id === id).map(i => ({
      id: i.id, type: "inspection" as const, date: i.createdAt, title: i.reportNumber,
      description: i.package.name, extra: i.recommendation, pdf: "/api/pdf/inspection/" + encodeURIComponent(i.id)
    })));
  }
  if (role !== "Mechanic") {
    // Only invoices with a verified vehicle relation; never guess based on shared customer.
    activities.push(...data.invoices.filter(i => i.workOrder?.vehicleId === id).map(i => ({
      id: i.id, type: "invoice" as const, date: i.issuedAt, title: i.number,
      status: i.status, description: i.type, pdf: "/api/pdf/invoice/" + encodeURIComponent(i.id)
    })));
  }
  return activities.sort((a,b) => time(b.date) - time(a.date));
}

// Dates are evaluated as local calendar days, not elapsed 24-hour periods (DST safe).
export function daysUntil(date: string | null | undefined, now = new Date()): number | null {
  if (!date) return null;
  const due = new Date(date);
  if (!Number.isFinite(due.getTime()) || !Number.isFinite(now.getTime())) return null;
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  return day(due) - day(now);
}
