import type { AppData, Appointment, Customer, Inspection, Invoice, Reminder, Vehicle, WorkOrder } from "./workshop-types";

type Linked<T> = Omit<T, "customer" | "vehicle"> & {customerId:string; vehicleId:string};
type VehicleLink<T> = Omit<T, "vehicle"> & {vehicleId:string};
export type WorkshopRows = Omit<AppData, "customers" | "vehicles" | "appointments" | "todayAppointments" | "workOrders" | "invoices" | "reminders" | "inspections"> & {
  format: "rows-v1";
  customers: Omit<Customer, "vehicles">[];
  vehicles: Omit<Vehicle, "customer" | "reminders">[];
  appointments: Linked<Appointment>[];
  todayAppointments: string[];
  workOrders: Linked<WorkOrder>[];
  invoices: (Omit<Invoice, "customer"> & {customerId:string})[];
  reminders: VehicleLink<Reminder>[];
  inspections: VehicleLink<Inspection>[];
};

function index<T extends {id:string}>(rows: T[]) {
  const byId = new Map(rows.map(row => [row.id, row]));
  return (id:string) => {
    const row = byId.get(id);
    // A concurrent edit can invalidate a relation. Never render a partial record.
    if (!row) throw new Error("Unvollständige Werkstattdaten.");
    return row;
  };
}

function group<T>(rows:T[], key:(row:T)=>string) {
  const groups = new Map<string,T[]>();
  for (const row of rows) {
    const id = key(row);
    const list = groups.get(id);
    if (list) list.push(row);
    else groups.set(id, [row]);
  }
  return (id:string) => groups.get(id) ?? [];
}

// Use the original flat objects for nested links so exports remain acyclic.
export function expandWorkshop(data: WorkshopRows | AppData): AppData {
  if (!("format" in data)) return data;
  const {format, ...rows} = data;
  if (format !== "rows-v1") throw new Error("Unbekanntes Datenformat.");
  const customer = index(rows.customers);
  const vehicle = index(rows.vehicles);
  const owned = group(rows.vehicles, v => v.customerId);
  const reminders = group(rows.reminders, r => r.vehicleId);
  const withOwner = (v:Vehicle) => ({...v, customer:customer(v.customerId)});
  const ownedVehicle = index(rows.vehicles.map(withOwner));
  const link = <T extends {customerId:string;vehicleId:string}>(row:T) =>
    ({...row, customer:customer(row.customerId), vehicle:vehicle(row.vehicleId)});
  const appointments = rows.appointments.map(link);
  const appointment = index(appointments);
  // Nested customer references intentionally have no vehicles property, as in Prisma's includes.
  return {
    ...rows,
    customers: rows.customers.map(c => ({...c, vehicles:owned(c.id)})),
    vehicles: rows.vehicles.map(v => ({...ownedVehicle(v.id), reminders:reminders(v.id)})),
    appointments,
    todayAppointments: rows.todayAppointments.map(appointment),
    workOrders: rows.workOrders.map(link),
    invoices: rows.invoices.map(i => ({...i, customer:customer(i.customerId)})),
    reminders: rows.reminders.map(r => ({...r, vehicle:ownedVehicle(r.vehicleId)})),
    inspections: rows.inspections.map(i => ({...i, vehicle:ownedVehicle(i.vehicleId)}))
  };
}
