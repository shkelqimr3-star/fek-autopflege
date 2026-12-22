import type { AppData } from "@/components/workshop-app";

export function demoData(): AppData {
  return {
    customers: [],
    vehicles: [],
    appointments: [],
    todayAppointments: [],
    workOrders: [],
    invoices: [],
    parts: [],
    reminders: [],
    inspections: [],
    packages: [],
    bookingRequests: [],
    staff: [],
    settings: {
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
      openWorkOrders: 0,
      completedToday: 0,
      monthlyRevenue: 0,
      workshopVehicles: []
    }
  };
}
