import type { MaintenancePlan } from "./maintenance-plan";
import type { Part } from "@/components/inventory";

export type Customer = {
  id: string;
  name: string;
  phone: string;
  whatsapp: string;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  gdprConsent: boolean;
  vehicles: Vehicle[];
};

type CustomerRef = Omit<Customer, "vehicles">;

export type Vehicle = {
  id: string;
  customerId: string;
  customer?: CustomerRef;
  brand: string;
  model: string;
  licensePlate: string;
  vin?: string | null;
  hsn?: string | null;
  tsn?: string | null;
  typeVariant?: string | null;
  firstRegistration?: string | null;
  powerKw?: number | null;
  displacementCc?: number | null;
  mileage: number | null;
  engine?: string | null;
  year: number | null;
  fuelType: string;
  tuvDate: string | null;
  lastOilService?: string | null;
  nextOilService?: string | null;
  reminders?: Reminder[];
  notes?: string | null;
};

export type Appointment = {
  id: string;
  customer: CustomerRef;
  vehicle: Vehicle;
  startsAt: string;
  endsAt: string;
  title: string;
  notes?: string | null;
  status: string;
};

export type WorkOrder = {
  id: string;
  number: string;
  customer: CustomerRef;
  vehicle: Vehicle;
  customerComplaint: string;
  diagnosis?: string | null;
  workPerformed?: string | null;
  laborHours: number;
  mechanicNotes?: string | null;
  status: string;
  photoBefore?: string | null;
  photoAfter?: string | null;
  completedAt?: string | null;
  parts: { id: string; name: string; quantity: number; unitPrice: number; partId?:string|null }[];
  createdAt?: string;
  invoice?: {id:string}|null;
};

export type Invoice = {
  id: string;
  number: string;
  customer: CustomerRef;
  type: string;
  laborCost: number;
  partsCost: number;
  discount: number;
  vatRate: number;
  total: number;
  status: string;
  issuedAt: string;
  workOrder?: { id: string; vehicleId: string } | null;
  items: { id: string; description: string; quantity: number; unitPrice: number }[];
};

export type Reminder = {
  id: string;
  vehicle?: Vehicle & { customer: CustomerRef };
  type: string;
  dueAt: string;
  message: string;
  done: boolean;
};

export type Inspection = {
  id: string;
  reportNumber: string;
  createdAt?: string;
  package: { id: string; name: string; description: string; basePrice: number; checklist: string };
  vehicle: Vehicle & { customer: CustomerRef };
  notes?: string | null;
  recommendation?: string | null;
  estimatedCost: number;
  items: { id: string; label: string; status: string; notes?: string | null }[];
};

export type InspectionPackage = {
  id: string;
  name: string;
  description: string;
  basePrice: number;
  checklist: string;
};

export type StaffUser = {
  id: string;
  name: string;
  email: string;
  role: string;
};

export type BookingRequest = {
  id: string;
  customerName: string;
  phone: string;
  whatsapp?: string | null;
  email?: string | null;
  preferredDate?: string | null;
  preferredTime?: string | null;
  serviceType: string;
  message?: string | null;
  gdprConsent: boolean;
  vehicleBrand: string;
  vehicleModel: string;
  licensePlate: string;
  mileage: number | null;
  status: string;
  createdAt: string;
};

export type CompanySettings = {
  companyName: string;
  logoDataUrl?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  taxNumber?: string | null;
  vatRate: number;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  openingHours?: string | null;
  weekendAvailability: boolean;
};

export type UserRole = "Admin" | "Mechanic" | "Reception";
export type CreateKind = "customer" | "vehicle" | "appointment" | "order" | "invoice" | "part" | "reminder" | "inspection" | "staff";

export type AppData = {
  invoicingEnabled: boolean;
  customers: Customer[];
  vehicles: Vehicle[];
  appointments: Appointment[];
  todayAppointments: Appointment[];
  workOrders: WorkOrder[];
  invoices: Invoice[];
  parts: Part[];
  reminders: Reminder[];
  maintenancePlans?: MaintenancePlan[];
  inspections: Inspection[];
  packages: InspectionPackage[];
  bookingRequests: BookingRequest[];
  staff: StaffUser[];
  settings: CompanySettings;
  metrics: {
    openWorkOrders: number;
    completedToday: number;
    monthlyRevenue: number;
    workshopVehicles: string[];
  };
};

