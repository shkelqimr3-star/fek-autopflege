"use client";
import { germanCount } from "@/lib/german-count";
import { useEffect, useMemo, useRef, useState, type ComponentType, type FormEvent } from "react";
import {
  ArrowRight,
  BadgeEuro,
  Box,
  Bell,
  CalendarDays,
  Car,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileText,
  Gauge,
  LogOut,
  Menu,
  Moon,
  Package,
  PenLine,
  Phone,
  PlayCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  UserRound,
  Users,
  Wrench,
  X
} from "lucide-react";
import clsx from "clsx";
import type {DocumentKind} from "@/lib/billing";
import { WorkshopAdminAlerts } from "@/components/workshop-admin-alerts";
import { reminderTiming } from "@/lib/availability";
import { QUOTE_PENDING, isQuoteStatus, type OnlineRequestAction } from "@/lib/online-request";
import { BookingPhotoArchive } from "@/components/booking-photo-archive";
import { PwaInstallPanel } from "@/components/pwa-install";
import { berlinParts } from "@/lib/booking-time";
import { summarizeOrders, summarizeAppointments } from "@/lib/dashboard-metrics";
import type { EditorField } from "@/components/record-editor";
import { validGtin } from "@/lib/part-catalogue";
import { currency, formatDate, formatTime, number, whatsappLink, displayPlate } from "@/lib/format";
import dynamic from "next/dynamic";
import { expandWorkshop } from "@/lib/workshop-rows";
import { sameRequests } from "@/lib/booking-live";
import { createQuickSearch, type SearchHit } from "@/lib/quick-search";
import type { Customer, Vehicle, Appointment, WorkOrder, Reminder, Inspection, InspectionPackage, StaffUser, BookingRequest, CompanySettings, UserRole, CreateKind, AppData } from "@/lib/workshop-types";
export type { AppData } from "@/lib/workshop-types";

function localDateTime(value: string) {
  const {date,time} = berlinParts(new Date(value));
  return date+"T"+time;
}

type VehicleOption = { id:string; label:string };
type BookingAction = (id:string, action:OnlineRequestAction, vehicleId?:string) => Promise<{error:string;vehicles?:VehicleOption[]} | undefined>;

function ModuleLoading({error, retry}: {error?: Error | null; retry?: () => void}) {
  return error
    ? <button type="button" className="fek-action secondary" onClick={retry}>Modul erneut laden</button>
    : <p role="status" className="p-3 text-sm text-steel">Wird geladen …</p>;
}

const BillingWorkspace = dynamic(() => import("@/components/billing-workspace").then(m => m.BillingWorkspace), {loading: ModuleLoading});
const InvoiceDialog = dynamic(() => import("@/components/billing-workspace").then(m => m.InvoiceDialog), {loading: ModuleLoading});
const WorkshopHoursEditor = dynamic(() => import("@/components/workshop-hours-editor").then(m => m.WorkshopHoursEditor), {loading: ModuleLoading});
const PasswordChange = dynamic(() => import("@/components/password-change").then(m => m.PasswordChange), {loading: ModuleLoading});
const RecordEditor = dynamic(() => import("@/components/record-editor").then(m => m.RecordEditor), {loading: ModuleLoading});
const VehicleRegistrationTools = dynamic(() => import("@/components/vehicle-registration-tools").then(m => m.VehicleRegistrationTools), {loading: ModuleLoading});
const TechnicalWorkspace = dynamic(() => import("@/components/technical-workspace").then(m => m.TechnicalWorkspace), {loading: ModuleLoading});
const FinancialReports = dynamic(() => import("@/components/financial-reports").then(m => m.FinancialReports), {loading: ModuleLoading});
const CustomerFiles = dynamic(() => import("@/components/customer-files").then(m => m.CustomerFiles), {loading: ModuleLoading});
const WorkshopCalendar = dynamic(() => import("@/components/workshop-calendar").then(m => m.WorkshopCalendar), {loading: ModuleLoading});
const CheckIn = dynamic(() => import("@/components/check-in").then(m => m.CheckIn), {loading: ModuleLoading});
const WorkshopOrders = dynamic(() => import("@/components/workshop-orders").then(m => m.WorkshopOrders), {loading: ModuleLoading});
const Inventory = dynamic(() => import("@/components/inventory").then(m => m.Inventory), {loading: ModuleLoading});
const MaintenanceOverview = dynamic(() => import("@/components/maintenance-workspace").then(m => m.MaintenanceOverview), {loading: ModuleLoading});
const VehicleFiles = dynamic(() => import("@/components/vehicle-files").then(m => m.VehicleFiles), {loading: ModuleLoading});

const modules = [
  { id: "dashboard", label: "Dashboard", icon: Gauge },
  { id: "checkin", label: "Check-in", icon: PenLine },
  { id: "customers", label: "Kunden", icon: Users },
  { id: "vehicles", label: "Fahrzeuge", icon: Car },
  { id: "calendar", label: "Kalender", icon: CalendarDays },
  { id: "orders", label: "Aufträge", icon: ClipboardList },
  { id: "billing", label: "Angebote & Rechnungen", icon: FileText },
  { id: "inventory", label: "Lager", icon: Package },
  { id: "technical", label: "3D-Explorer", icon: Box },
  { id: "reminders", label: "Erinnerungen", icon: Bell },
  { id: "communication", label: "Kommunikation", icon: Phone },
  { id: "reports", label: "Reports", icon: BadgeEuro },
  { id: "inspection", label: "Inspektionspakete", icon: ClipboardCheck },
  { id: "settings", label: "Einstellungen", icon: Download },
  { id: "account", label: "Passwort ändern", icon: ShieldCheck },
  { id: "roles", label: "Rollen", icon: ShieldCheck }
] as const;

const roleModules: Record<UserRole, (typeof modules)[number]["id"][]> = {
  Admin: ["dashboard", "checkin", "customers", "vehicles", "calendar", "orders", "billing", "inventory", "technical", "reminders", "communication", "reports", "inspection", "settings", "roles", "account"],
  Mechanic: ["dashboard", "checkin", "orders", "vehicles", "inventory", "technical", "inspection", "reminders", "account"],
  Reception: ["dashboard", "checkin", "customers", "vehicles", "calendar", "communication", "billing", "reminders", "account"]
};

const dbRoleToUiRole: Record<string, UserRole> = {
  ADMIN: "Admin",
  MECHANIC: "Mechanic",
  RECEPTION: "Reception"
};

const statusLabel: Record<string, string> = {
  ANGEFRAGT: "angefragt",
  ANGEBOT_ANGEFRAGT: "Angebot angefragt",
  ANGEBOT_BEARBEITET: "bearbeitet",
  ANGEBOT_ABGELEHNT: "abgelehnt",
  ABGELEHNT: "abgelehnt",
  KONVERTIERT: "Auftrag erstellt",
  BESTAETIGT: "bestätigt",
  STORNIERT: "storniert",
  ABGESCHLOSSEN: "abgeschlossen",
  GEPLANT: "geplant",
  ANGENOMMEN: "angenommen",
  DIAGNOSE_LAEUFT: "Diagnose läuft",
  WARTET_AUF_TEILE: "wartet auf Teile",
  IN_ARBEIT: "in Arbeit",
  FERTIG: "fertig",
  BEZAHLT: "bezahlt",
  ABGEHOLT: "abgeholt",
  UNBEZAHLT: "unbezahlt",
  OFFEN: "offen",
  TEILZAHLUNG: "Teilzahlung",
  TEILWEISE_BEZAHLT: "teilweise bezahlt",
  OK: "OK",
  ACHTUNG: "Achtung",
  DEFEKT: "Defekt",
  NICHT_GEPRUEFT: "Nicht geprüft",
  ADMIN: "Admin",
  MECHANIC: "Mechaniker",
  RECEPTION: "Annahme"
};

const badgeTone: Record<string, string> = {
  OK: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  BEZAHLT: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  FERTIG: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  ABGEHOLT: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  ACHTUNG: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  TEILZAHLUNG: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  ANGEBOT_ANGEFRAGT: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  ANGEBOT_BEARBEITET: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  ANGEBOT_ABGELEHNT: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  ANGEFRAGT: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  KONVERTIERT: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  ABGELEHNT: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  BESTAETIGT: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  DEFEKT: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  UNBEZAHLT: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  OFFEN: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  TEILWEISE_BEZAHLT: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200"
};

export function WorkshopApp({ data }: { data: AppData }) {
  const [appData, setAppData] = useState<AppData>(data);
  const [dataReady,setDataReady]=useState(false);
  const sessionEpoch=useRef(0);
  const bookingMutationCount=useRef(0);
  const lastFullRefresh=useRef(0);
  const [active, setActive] = useState<(typeof modules)[number]["id"]>("dashboard");
  const [query, setQuery] = useState("");
  const [dark, setDark] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [role, setRole] = useState<UserRole | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [error, setError] = useState("");
  const [editor,setEditor]=useState<{kind:CreateKind;id:string;title:string;subtitle?:string;fields:EditorField[]}|null>(null);
  const [technicalVehicleId,setTechnicalVehicleId]=useState<string|null>(null);
  const [vehicleFileId,setVehicleFileId]=useState<string|null>(null);
  const [customerFileId,setCustomerFileId]=useState<string|null>(null);
  const [partFileId,setPartFileId]=useState<string|null>(null);
  const [navigationVersion,setNavigationVersion]=useState(0);
  const [createDefaults,setCreateDefaults]=useState<CreateContext>({});
  const [createKind, setCreateKind] = useState<CreateKind | null>(null);
  const creation = useRef<{key:string; busy:boolean; epoch:number} | null>(null);
  const openCreate = (kind:CreateKind, defaults:CreateContext={}) => {
    creation.current = {key:crypto.randomUUID(), busy:false, epoch:sessionEpoch.current};
    setCreateDefaults(defaults);
    setCreateKind(kind);
  };
  const orderStatuses = useMemo(() =>
    Object.fromEntries(appData.workOrders.map(order => [order.id, order.status])), [appData.workOrders]);
  const [orderFileId,setOrderFileId]=useState<string|null>(null);
  const [loginNotice,setLoginNotice]=useState("");

  const visibleModules = role ? modules.filter((module) => roleModules[role].includes(module.id)) : modules;
  const quickModules = ["dashboard", role === "Mechanic" ? "orders" : "calendar", "checkin", role === "Mechanic" || role === "Admin" ? "inventory" : "vehicles"].map(id => visibleModules.find(m => m.id === id)).filter((m): m is (typeof modules)[number] => !!m);
  const navigateTo = (module: (typeof modules)[number]["id"]) => {
    if (!visibleModules.some(m => m.id === module)) return;
    setTechnicalVehicleId(null);setVehicleFileId(null);setOrderFileId(null);setCustomerFileId(null);setPartFileId(null);setNavigationVersion(v=>v+1);setActive(module); setQuery(""); setMobileNavOpen(false);
    window.scrollTo({top: 0, behavior: "instant"});
  };
  const {customers, vehicles, workOrders, parts} = appData;
  const search = useMemo(() => role && dataReady
    ? createQuickSearch({customers, vehicles, workOrders, parts}, roleModules[role])
    : null, [customers, vehicles, workOrders, parts, role, dataReady]);
  const searchResults = useMemo(() => search?.(query) ?? {hits: [], total: 0}, [search, query]);
  const openSearchHit=(hit:SearchHit)=>{
    if(!role||!roleModules[role].includes(hit.kind))return;
    navigateTo(hit.kind);
    if(hit.kind==="customers")setCustomerFileId(hit.id);
    if(hit.kind==="vehicles")setVehicleFileId(hit.id);
    if(hit.kind==="orders")setOrderFileId(hit.id);
    if(hit.kind==="inventory")setPartFileId(hit.id);
  };
  const searchKeys=(e:React.KeyboardEvent<HTMLInputElement>)=>{
    if(e.key==="Escape"){e.preventDefault();setQuery("");}
    if(e.key==="Enter"&&searchResults.total===1){e.preventDefault();openSearchHit(searchResults.hits[0]);}
  };
  useEffect(() => {
    if (!mobileNavOpen && !createKind) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape" && mobileNavOpen) setMobileNavOpen(false); };
    window.addEventListener("keydown", escape);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", escape); };
  }, [mobileNavOpen, createKind]);
  useEffect(() => {
    if (!mobileNavOpen) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileNavOpen(false); };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileNavOpen]);
  const currentModule = visibleModules.find((module) => module.id === active) ?? visibleModules[0] ?? modules[0];
  const updateOrderStatus = async (orderId:string,status:string) => {
    await updateRecord("order",orderId,{status});
  };

  const currentRefresh = useRef<AbortController | null>(null);
  const clearPrivateData = () => {
    sessionEpoch.current++;
    creation.current = null;
    currentRefresh.current?.abort();
    lastFullRefresh.current = 0;
    setAppData(data);
    setDataReady(false);
    setEditor(null);
    setMobileNavOpen(false);
    setTechnicalVehicleId(null);
    setVehicleFileId(null);
    setCreateDefaults({});
    setCreateKind(null);
    setOrderFileId(null);
    setCustomerFileId(null);
    setPartFileId(null);
    setQuery("");
  };
  const expireSession = () => {
    clearPrivateData();
    setRole(null);
    setError("Sitzung abgelaufen. Bitte erneut anmelden.");
  };
  const logout = async () => {
    const epoch = sessionEpoch.current;
    try {
      const response = await fetch("/api/auth/logout", {method:"POST"});
      if (!response.ok && response.status !== 401) throw Error();
      if (epoch !== sessionEpoch.current) return;
      clearPrivateData();
      setRole(null);
      setError("");
    } catch {
      if (epoch === sessionEpoch.current) setError("Abmeldung fehlgeschlagen. Bitte erneut versuchen.");
    }
  };
  const refreshData = async () => {
    // A later refresh may follow a write. Never let an older response replace it.
    currentRefresh.current?.abort();
    const controller = new AbortController();
    currentRefresh.current = controller;
    const {signal} = controller;
    try {
      const response = await fetch("/api/data", {cache:"no-store", signal, headers:{"X-Workshop-Format":"rows-v1"}});
      if (signal.aborted) return;
      if (response.status === 401) return expireSession();
      if (!response.ok) throw Error();
      const nextData = expandWorkshop(await response.json());
      if (signal.aborted) return;
      if (!Array.isArray(nextData?.workOrders)) throw Error();
      lastFullRefresh.current = Date.now();
      setAppData(nextData);
      setDataReady(true);
      setError("");
    } catch {
      if (!signal.aborted) setError("Daten konnten nicht geladen werden. Bitte erneut versuchen.");
    } finally {
      if (currentRefresh.current === controller) currentRefresh.current = null;
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    async function checkAuth() {
      try {
        const response = await fetch("/api/auth/me", {signal, cache:"no-store"});
        if (!response.ok) throw Error();
        const {user} = await response.json();
        if (signal.aborted) return;
        if (user) {
          const role = dbRoleToUiRole[user.role];
          if (!Object.hasOwn(dbRoleToUiRole, user.role)) throw Error();
          setRole(role);
          await refreshData();
          return;
        }
        const status = await fetch("/api/auth/status", {signal, cache:"no-store"});
        if (!status.ok) throw Error();
        const {hasUsers} = await status.json();
        if (!signal.aborted) setNeedsSetup(hasUsers === false);
      } catch {
        if (!signal.aborted) setError("Verbindung zum Server fehlgeschlagen. Bitte erneut versuchen.");
      } finally {
        if (!signal.aborted) setAuthChecked(true);
      }
    }
    void checkAuth();
    return () => {
      controller.abort();
      currentRefresh.current?.abort();
    };
  }, []);

  const updateRecord = async (kind: CreateKind, id: string, values: Record<string,string>) => {
    const response = await fetch("/api/records", {method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({kind,id,values})});
    if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.error||"Speichern fehlgeschlagen.");}
    await refreshData();
  };
  const openAppointment=(a:Appointment)=>setEditor({kind:"appointment",id:a.id,title:"Termin bearbeiten",subtitle:a.customer.name,fields:[{name:"title",label:"Terminart",value:a.title,required:true},{name:"startsAt",label:"Beginn (Berlin)",type:"datetime-local",value:localDateTime(a.startsAt),required:true},{name:"endsAt",label:"Ende",type:"datetime-local",value:localDateTime(a.endsAt),required:true},{name:"notes",label:"Notizen",type:"textarea",value:a.notes}]});
  const openCustomer = (c: Customer) => setEditor({kind:"customer",id:c.id,title:"Kunde bearbeiten",subtitle:c.name,fields:[{name:"name",label:"Name",value:c.name,required:true},{name:"phone",label:"Telefon",value:c.phone,type:"tel"},{name:"whatsapp",label:"WhatsApp",value:c.whatsapp,type:"tel"},{name:"email",label:"E-Mail",value:c.email,type:"email"},{name:"address",label:"Adresse",value:c.address},{name:"notes",label:"Notizen",value:c.notes,type:"textarea"},{name:"gdprConsent",label:"DSGVO-Einwilligung wurde erteilt",value:c.gdprConsent,type:"checkbox"}]});
  const openVehicle = (v:Vehicle) => setEditor({kind:"vehicle",id:v.id,title:"Fahrzeug bearbeiten",subtitle:displayPlate(v.licensePlate),fields:[{name:"brand",label:"Marke",value:v.brand,required:true},{name:"model",label:"Modell",value:v.model,required:true},{name:"licensePlate",label:"Kennzeichen",value:v.licensePlate.startsWith("ANFRAGE-")?"":v.licensePlate,required:true},{name:"vin",label:"FIN / VIN",value:v.vin},{name:"hsn",label:"HSN (2.1)",value:v.hsn},{name:"tsn",label:"TSN / Code (2.2)",value:v.tsn},{name:"typeVariant",label:"Typ / Variante (D.2)",value:v.typeVariant},{name:"firstRegistration",label:"Erstzulassung (B)",value:v.firstRegistration,type:"date"},{name:"powerKw",label:"Leistung (kW)",value:v.powerKw,type:"number"},{name:"displacementCc",label:"Hubraum (cm³)",value:v.displacementCc,type:"number"},{name:"mileage",label:"Kilometerstand",value:v.mileage,type:"number"},{name:"year",label:"Baujahr",value:v.year,type:"number"},{name:"fuelType",label:"Kraftstoff",value:v.fuelType},{name:"engine",label:"Motor",value:v.engine},{name:"tuvDate",label:"TÜV fällig am",value:v.tuvDate,type:"date"},{name:"lastOilService",label:"Letzter Ölservice",value:v.lastOilService,type:"date"},{name:"nextOilService",label:"Nächster Ölservice",value:v.nextOilService,type:"date"},{name:"notes",label:"Notizen",value:v.notes,type:"textarea"}]});
  const openOrder = (o:WorkOrder) => setEditor({kind:"order",id:o.id,title:"Auftrag bearbeiten",subtitle:o.number+" · "+displayPlate(o.vehicle.licensePlate),fields:[{name:"customerComplaint",label:"Kundenwunsch / Auftrag",value:o.customerComplaint,type:"textarea",required:true},{name:"diagnosis",label:"Diagnose",value:o.diagnosis,type:"textarea"},{name:"workPerformed",label:"Durchgeführte Arbeiten",value:o.workPerformed,type:"textarea"},{name:"laborHours",label:"Arbeitszeit (Stunden)",value:o.laborHours,type:"number",required:true},{name:"mechanicNotes",label:"Interne Notizen",value:o.mechanicNotes,type:"textarea"}]});
  const addRecord = async (kind: CreateKind, values: Record<string, string>) => {
    const pending = creation.current;
    if (!pending || pending.busy) return;
    pending.busy = true;
    setError("");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch("/api/records", {
        method:"POST", signal:controller.signal,
        headers:{"Content-Type":"application/json", "Idempotency-Key":pending.key},
        body: JSON.stringify({kind, values})
      }).catch(() => null);
      const result = await response?.json().catch(() => null);
      if (pending.epoch !== sessionEpoch.current || pending !== creation.current) return;
      if (!response || !result || response.status >= 500) {
        throw new Error("Speicherung nicht bestätigt. Bitte unverändert erneut versuchen oder zuerst den Bestand prüfen.");
      }
      if (!response.ok || result.ok !== true) throw new Error(result.error || "Speichern fehlgeschlagen.");
      creation.current = null;
      setCreateKind(null);
      await refreshData();
    } finally {
      window.clearTimeout(timeout);
      pending.busy = false;
    }
  };

  const saveSettings = async (values: Record<string, string>) => {
    setError("");
    const response = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values)
    }).catch(() => null);
    const result = await response?.json().catch(() => null);
    if (!response?.ok || !result?.settings) {
      setError(result?.error || "Speicherung der Einstellungen nicht bestätigt. Bitte erneut versuchen.");
      return;
    }
    await refreshData();
  };

  const deleteRecord = async (kind: CreateKind, id: string) => {
    if (!window.confirm("Diesen Datensatz wirklich löschen? Verknüpfte Daten können ebenfalls gelöscht werden.")) return;
    setError("");
    const response = await fetch(`/api/records?kind=${kind}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) {
      const result = await response.json().catch(() => ({ error: "Löschen fehlgeschlagen." }));
      setError(result.error || "Löschen fehlgeschlagen.");
      return;
    }
    await refreshData();
  };

  const handleBookingRequest: BookingAction = async (id, action, vehicleId) => {
    bookingMutationCount.current++;
    setError("");
    try {
    const response = await fetch("/api/booking/requests", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, vehicleId })
    });
    if (!response.ok) {
      const result = await response.json().catch(() => ({ error: "Terminanfrage konnte nicht verarbeitet werden." }));
      return {error:result.error || "Terminanfrage konnte nicht verarbeitet werden.",vehicles:result.vehicles};
    }
    await refreshData();
      return undefined;
    } catch { return {error:"Terminanfrage konnte nicht verarbeitet werden. Bitte aktualisieren und erneut versuchen."}; }
    finally{bookingMutationCount.current--;}
  };

  const lowerQuery = query.trim().toLowerCase();
  const filteredCustomers = !lowerQuery || (active !== "customers" && active !== "communication") ? customers : customers.filter((customer) =>
    [customer.name, customer.phone, customer.email, customer.address, ...customer.vehicles.map((vehicle) => vehicle.licensePlate)]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(lowerQuery)
  );
  const filteredVehicles = !lowerQuery || active !== "vehicles" ? vehicles : vehicles.filter((vehicle) =>
    [vehicle.brand, vehicle.model, vehicle.licensePlate, vehicle.vin, vehicle.customer?.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(lowerQuery)
  );
  const filteredOrders = !lowerQuery || active !== "orders" ? workOrders : workOrders.filter((order) =>
    [order.number, order.customer.name, order.vehicle.licensePlate, order.customerComplaint, orderStatuses[order.id] ?? order.status]
      .join(" ")
      .toLowerCase()
      .includes(lowerQuery)
  );

  const exportData = () => {
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "werkstattplan-export.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const ModuleIcon = currentModule.icon ?? Gauge;

  if (!authChecked) {
    return (
      <main className={clsx(dark && "dark")}>
        <div className="premium-shell grid min-h-screen place-items-center text-ink dark:text-slate-100">
          <div className="premium-card rounded-md p-6 text-sm font-black uppercase tracking-[0.16em] text-steel">WerkstattPlan wird geladen</div>
        </div>
      </main>
    );
  }

  if (!role) {
    return (
      <LoginScreen
        dark={dark}
        setDark={setDark}
        needsSetup={needsSetup}
        connectionError={error}
        notice={loginNotice}
        onAuthenticated={async (nextRole) => {
          clearPrivateData();
          setRole(nextRole);
          setLoginNotice("");
          setActive("dashboard");
          setNeedsSetup(false);
          await refreshData();
        }}
      />
    );
  }

  if(!dataReady)return <main className="fek-auth premium-shell grid min-h-screen place-items-center px-4"><div className="premium-card max-w-md rounded-lg p-6 text-center"><h1 className="text-xl font-black">{error?"Daten vorübergehend nicht verfügbar":"Werkstattdaten werden geladen"}</h1>{error&&<p className="mt-3 text-sm text-steel">{error}</p>}<button className="fek-action mt-4 w-full" onClick={()=>refreshData()}>Erneut versuchen</button><button className="fek-action secondary mt-2 w-full" onClick={logout}>Abmelden</button></div></main>;

  return (
    <main className={clsx(dark && "dark")}>
      <div className="fek-admin premium-shell min-h-screen text-ink transition-colors dark:text-slate-100">
        <header className="sticky top-0 z-40 border-b border-black/10 bg-white/80 shadow-[0_10px_35px_rgba(16,24,32,0.07)] backdrop-blur-xl dark:border-white/10 dark:bg-[#0d131b]/90">
          <div className="fek-admin-header mx-auto flex max-w-[1500px] items-center gap-3 px-4 py-3 sm:px-6">
            <button
              className="rounded-md border border-slate-200 bg-white/80 p-2 shadow-sm transition hover:-translate-y-0.5 hover:border-signal dark:border-white/10 dark:bg-white/5 lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Navigation öffnen" aria-expanded={mobileNavOpen}
            >
              <Menu className="h-5 w-5" />
            </button>
            <Brand />
            <div className="hidden items-center gap-2 rounded-md border border-slate-200 bg-white/70 px-3 py-2 text-xs font-black uppercase tracking-[0.14em] text-steel shadow-sm dark:border-white/10 dark:bg-white/5 md:flex">
              <UserRound className="h-4 w-4 text-signal" />
              {role}
            </div>
            <div className="ml-auto hidden min-w-[280px] max-w-md flex-1 items-center gap-2 rounded-md border border-slate-200 bg-white/80 px-3 py-2 shadow-inner transition focus-within:border-signal focus-within:ring-2 focus-within:ring-signal/10 dark:border-white/10 dark:bg-white/5 md:flex">
              <Search className="h-4 w-4 text-steel" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value.slice(0,120))}
                onKeyDown={searchKeys}
                aria-label="Schnellsuche in der Werkstatt"
                maxLength={120}
                placeholder="Kunde, FIN, Auftrag, Artikel"
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
            <button
              onClick={exportData}
              className="hidden rounded-md border border-slate-200 bg-white/70 px-3 py-2 text-sm font-semibold text-graphite shadow-sm transition hover:-translate-y-0.5 hover:border-signal hover:text-signal dark:border-white/10 dark:bg-white/5 dark:text-slate-200 sm:inline-flex"
            >
              Export
            </button>
            <button
              onClick={logout} aria-label="Abmelden"
              className="hidden rounded-md border border-slate-200 bg-white/70 px-3 py-2 text-sm font-semibold text-graphite shadow-sm transition hover:-translate-y-0.5 hover:border-signal hover:text-signal dark:border-white/10 dark:bg-white/5 dark:text-slate-200 sm:inline-flex"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              onClick={() => setDark((value) => !value)}
              className="rounded-md bg-ink p-2 text-white shadow-lg shadow-ink/20 transition hover:-translate-y-0.5 hover:bg-signal dark:bg-white dark:text-ink dark:shadow-white/10"
              aria-label="Darstellung wechseln"
            >
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
          <div className="border-t border-slate-200 px-4 py-2 dark:border-white/10 md:hidden">
            <div className="flex items-center gap-2 rounded-md border border-slate-200 bg-white/80 px-3 py-2 dark:border-white/10 dark:bg-white/5">
              <Search className="h-4 w-4 text-steel" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value.slice(0,120))}
                onKeyDown={searchKeys}
                aria-label="Schnellsuche in der Werkstatt"
                maxLength={120}
                placeholder="Schnellsuche"
                className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              />
            </div>
          </div>
          {query.trim().length>=2&&<section aria-label="Suchergebnisse" className="mx-auto max-w-[1500px] border-t border-slate-200 px-4 py-2 dark:border-white/10 sm:px-6">
            <div className="flex items-center justify-between gap-2 pb-2">
              <p role="status" className="text-sm font-bold">{searchResults.total} Treffer{searchResults.total>searchResults.hits.length?" · Auswahl eingrenzen":""}</p>
              <button type="button" onClick={()=>setQuery("")} aria-label="Suche schließen" className="rounded-md border border-slate-200 p-2 dark:border-white/10"><X className="h-4 w-4"/></button>
            </div>
            <div className="max-h-[42vh] overflow-y-auto overscroll-contain space-y-1">
              {searchResults.hits.map(hit=>{const config=modules.find(m=>m.id===hit.kind)!;const HitIcon=config.icon;return <button key={hit.kind+":"+hit.id} type="button" onClick={()=>openSearchHit(hit)} className="flex w-full min-w-0 items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-left hover:border-signal focus-visible:ring-2 focus-visible:ring-signal dark:border-white/10 dark:bg-[#111821]">
                <HitIcon className="h-5 w-5 shrink-0 text-signal"/>
                <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-steel">{config.label}</span><strong className="block break-words">{hit.title}</strong><span className="block break-words text-xs text-steel">{hit.subtitle}</span></span><ArrowRight className="h-4 w-4 shrink-0"/>
              </button>})}
              {!searchResults.total&&<p className="p-3 text-sm text-steel">Keine passenden Einträge gefunden.</p>}
            </div>
          </section>}
        </header>

        <div className="mx-auto grid max-w-[1500px] grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="sticky top-[65px] hidden h-[calc(100vh-65px)] overflow-y-auto border-r border-black/10 bg-white/75 px-4 py-5 backdrop-blur-xl dark:border-white/10 dark:bg-[#0d131b]/80 lg:block">
            <Navigation active={active} setActive={navigateTo} modules={visibleModules} />
            <PwaInstallPanel />
          </aside>

          {mobileNavOpen && (
            <div className="fek-drawer-overlay fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={()=>setMobileNavOpen(false)}>
              <div role="dialog" aria-modal="true" aria-label="Navigation" onClick={e=>e.stopPropagation()} className="fek-drawer h-full w-[86vw] max-w-sm bg-white p-4 shadow-premium dark:bg-[#111821]">
                <div className="mb-4 flex items-center justify-between">
                  <Brand />
                  <button className="rounded-md border border-slate-200 p-2 dark:border-white/10" onClick={() => setMobileNavOpen(false)} aria-label="Navigation schließen">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <Navigation
                  modules={visibleModules}
                  active={active}
                  setActive={navigateTo}
                />
                <PwaInstallPanel />
                <div className="mt-4 grid gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
                  <button className="touch-button flex items-center gap-3 rounded-md px-3 text-sm font-bold" onClick={exportData}><Download className="h-5 w-5"/> Daten exportieren</button>
                  <button className="touch-button flex items-center gap-3 rounded-md px-3 text-sm font-bold" onClick={logout}><LogOut className="h-5 w-5"/> Abmelden</button>
                </div>
              </div>
            </div>
          )}

          <section className="fek-admin-main min-w-0 px-4 py-5 sm:px-6 lg:px-8">
            {error && (
              <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
                {error}
              </div>
            )}
            <div className="animated-enter mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em] text-signal">
                  <ModuleIcon className="h-4 w-4" />
                  Werkstattsteuerung
                </div>
                <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{currentModule.label}</h1>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-semibold text-steel">
                <span className="rounded-md border border-slate-200 bg-white/80 px-3 py-2 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {germanCount(appData.customers.length, "Kunde", "Kunden")}
                </span>
                <span className="rounded-md border border-slate-200 bg-white/80 px-3 py-2 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {germanCount(appData.vehicles.length, "Fahrzeug", "Fahrzeuge")}
                </span>
                <span className="rounded-md border border-slate-200 bg-white/80 px-3 py-2 shadow-sm dark:border-white/10 dark:bg-white/5">
                  {germanCount(appData.workOrders.length, "Auftrag", "Aufträge")}
                </span>
              </div>
            </div>

            {(() => {
              const actions: Record<string,{kind:CreateKind;label:string}>={customers:{kind:"customer",label:"Kunde anlegen"},vehicles:{kind:"vehicle",label:"Fahrzeug anlegen"},calendar:{kind:"appointment",label:"Termin anlegen"},orders:{kind:"order",label:"Auftrag anlegen"},billing:{kind:"invoice",label:"Beleg anlegen"},reminders:{kind:"reminder",label:"Erinnerung anlegen"},inspection:{kind:"inspection",label:"Paket anlegen"},roles:{kind:"staff",label:"Benutzer anlegen"}};
              const a=actions[active];return a&&<div className="mb-4 flex justify-end"><button className="fek-action primary w-full sm:w-auto" onClick={()=>openCreate(a.kind)}>+ {a.label}</button></div>;
            })()}
            {role==="Admin"&&dataReady&&<WorkshopAdminAlerts requests={appData.bookingRequests} onSessionEnd={expireSession}
              onSnapshot={(requests, startedAt) => {
                if (bookingMutationCount.current > 0 || startedAt < lastFullRefresh.current) return false;
                if (!sameRequests(appData.bookingRequests, requests)) {
                  setAppData(current => ({...current, bookingRequests: requests}));
                }
                return true;
              }} onRequests={()=>{navigateTo("dashboard");void refreshData().then(()=>window.requestAnimationFrame(()=>document.getElementById("online-requests")?.scrollIntoView({block:"start"})));}} onReminders={()=>{navigateTo("reminders");void refreshData();}}/>}
            <div key={active} className="fek-module-content">
            {active === "dashboard" && (
              <Dashboard
                data={appData}
                role={role}
                setActive={navigateTo}
                orderStatuses={orderStatuses}
                onStatusChange={updateOrderStatus}
                onOpenOrder={id=>{navigateTo("orders");setOrderFileId(id);}}
                onBookingAction={handleBookingRequest} onRefreshBookings={refreshData}
              />
            )}
            {active === "checkin" && (
              <CheckIn data={appData} onRefresh={refreshData}
                onOpenOrder={role!== "Reception" ? id=>{navigateTo("orders");setOrderFileId(id);} : undefined}
                onNewOrder={role!== "Reception" ? (customerId,vehicleId)=>openCreate("order",{customerId,vehicleId}) : undefined}
                onNewVehicle={role!== "Mechanic" ? ()=>openCreate("vehicle") : undefined}
              />
            )}
            {active === "customers" && <CustomerFiles key={navigationVersion} initialCustomerId={customerFileId} customers={filteredCustomers} data={appData} role={role} onEdit={openCustomer} onCreate={()=>openCreate("customer")} onDelete={id=>deleteRecord("customer",id)} onVehicle={v=>{navigateTo("vehicles");setVehicleFileId(v.id);}} onNewVehicle={context=>openCreate("vehicle",context)} onNewAppointment={context=>openCreate("appointment",context)} onNewOrder={context=>openCreate("order",context)}/>}
            {active === "vehicles" && <VehicleFiles key={navigationVersion} initialVehicleId={vehicleFileId} vehicles={filteredVehicles} data={appData} role={role} onEdit={openVehicle} onCreate={()=>openCreate("vehicle")} onDelete={id=>deleteRecord("vehicle",id)} onOpenOrder={role!=="Reception"?id=>{navigateTo("orders");setOrderFileId(id);}:undefined} onOpenPart={role!=="Reception"?id=>{navigateTo("inventory");setPartFileId(id);}:undefined} onOpenTechnical={role!=="Reception"?id=>{navigateTo("technical");setTechnicalVehicleId(id);}:undefined} onRefresh={refreshData}/>}
            {active === "calendar" && <WorkshopCalendar appointments={appData.appointments} openingHours={role==="Admin"?appData.settings.openingHours:null} pending={appData.bookingRequests} onCreate={startsAt=>openCreate("appointment",{startsAt})} onEdit={openAppointment} onStatusChange={(id,status)=>updateRecord("appointment",id,{status})}/>}
            {active === "orders" && <WorkshopOrders key={navigationVersion} initialOrderId={orderFileId} canCloseOrder={role==="Admin"} orders={filteredOrders} allOrders={appData.workOrders} parts={appData.parts} onOpenTechnical={id=>{navigateTo("technical");setTechnicalVehicleId(id);}} onEdit={openOrder} onMaterials={(id,values)=>updateRecord("order",id,values)} onStatusChange={(id,status)=>updateRecord("order",id,{status})} onCreate={()=>openCreate("order")} onDelete={id=>deleteRecord("order",id)}/>}
            {active === "billing" && <BillingWorkspace invoicingEnabled={appData.invoicingEnabled} invoices={appData.invoices} onCreate={type=>openCreate("invoice",{invoiceType:type})} onStatusChange={(id,status)=>updateRecord("invoice",id,{status})}/>}
            {active === "technical" && role!=="Reception" && <TechnicalWorkspace key={navigationVersion} vehicles={appData.vehicles} initialVehicleId={technicalVehicleId} parts={appData.parts} onOpenPart={id=>{navigateTo("inventory");setPartFileId(id);}} onOpenVehicle={id=>{navigateTo("vehicles");setVehicleFileId(id);}}/>}
            {active === "inventory" && <Inventory key={navigationVersion} initialPartId={partFileId} parts={appData.parts} orders={appData.workOrders} vehicles={appData.vehicles} onCreate={sku => openCreate("part",{sku})} onDelete={(id) => deleteRecord("part", id)} onUpdate={(id,values)=>updateRecord("part",id,values)} canDelete={role==="Admin"} onRefresh={refreshData} />}
            {active === "reminders" && <><MaintenanceOverview plans={appData.maintenancePlans??[]} vehicles={appData.vehicles} onOpenVehicle={id=>{navigateTo("vehicles");setVehicleFileId(id);}}/><Reminders reminders={appData.reminders} onToggle={async(id,done)=>{try{await updateRecord("reminder",id,{done:String(done)})}catch(e){setError(e instanceof Error?e.message:"Speichern fehlgeschlagen.")}}} onCreate={() => openCreate("reminder")} onDelete={(id) => deleteRecord("reminder", id)} /></>}
            {active === "communication" && <Communication customers={filteredCustomers} onCreate={() => openCreate("customer")} />}
            {active === "reports" && <FinancialReports data={appData}/>}
            {active === "inspection" && <InspectionModule inspections={appData.inspections} packages={appData.packages} onCreate={() => openCreate("inspection")} />}
            {active === "account" && <PasswordChange onChanged={()=>{clearPrivateData();setRole(null);setActive("dashboard");setError("");setLoginNotice("Passwort geändert. Bitte melden Sie sich erneut an.");}}/>}
            {active === "settings" && <AdminSettings settings={appData.settings} onSave={saveSettings} onHoursSaved={openingHours => setAppData(data => ({...data,settings:{...data.settings,openingHours}}))} />}
            {active === "roles" && <Roles staff={appData.staff} onCreate={() => openCreate("staff")} onDelete={(id) => deleteRecord("staff", id)} />}
            </div>
          </section>
        </div>
        <nav className="fek-admin-bottom lg:hidden" aria-label="Schnellnavigation">
          {quickModules.map(m => <button key={m.id} aria-current={active === m.id ? "page" : undefined} onClick={()=>navigateTo(m.id)}><m.icon className="h-5 w-5"/><span>{m.id === "dashboard" ? "Übersicht" : m.id === "calendar" ? "Termine" : m.label}</span></button>)}
          <button aria-expanded={mobileNavOpen} onClick={()=>setMobileNavOpen(true)}><Menu className="h-5 w-5"/><span>Mehr</span></button>
        </nav>
        {editor&&<RecordEditor key={editor.id} scanVehicle={editor.kind==="vehicle"} title={editor.title} subtitle={editor.subtitle} fields={editor.fields} onClose={()=>setEditor(null)} onSave={values=>updateRecord(editor.kind,editor.id,values)}/>}
        {createKind==="invoice" ? <InvoiceDialog data={appData} initialType={createDefaults.invoiceType} customerId={createDefaults.customerId} onClose={()=>setCreateKind(null)} onSubmit={values=>addRecord("invoice",values)}/> : createKind && <CreateDialog key={createKind} defaults={createDefaults} data={appData} kind={createKind} onClose={() => setCreateKind(null)} onSubmit={(values) => addRecord(createKind, values)} />}
      </div>
    </main>
  );
}

function LoginScreen({
  dark,
  setDark,
  needsSetup,
  connectionError,
  notice,
  onAuthenticated
}: {
  dark: boolean;
  setDark: (value: boolean) => void;
  needsSetup: boolean;
  connectionError?:string;
  notice?:string;
  onAuthenticated: (role: UserRole) => void;
}) {
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const roles: { role: UserRole; title: string; focus: string; icon: ComponentType<{ className?: string }> }[] = [
    { role: "Admin", title: "Geschäftsführung", focus: "Umsatz, Auslastung, Belege, Rollen", icon: ShieldCheck },
    { role: "Mechanic", title: "Werkstatt", focus: "Aktive Aufträge, Status, Checklisten, Teile", icon: Wrench },
    { role: "Reception", title: "Annahme", focus: "Termine, Check-in, Kunden, Kommunikation", icon: Users }
  ];

  const submitting = useRef(false);
  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setFormError("");
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget).entries());
      const response = await fetch(needsSetup ? "/api/auth/setup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !Object.hasOwn(dbRoleToUiRole, result?.user?.role)) {
        setFormError(result?.error || "Anmeldung fehlgeschlagen.");
        return;
      }
      await onAuthenticated(dbRoleToUiRole[result.user.role]);
    } catch {
      setFormError("Verbindung zum Server fehlgeschlagen. Bitte erneut versuchen.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <main className={clsx(dark && "dark")}>
      <div className="fek-auth premium-shell grid min-h-screen place-items-center px-4 py-8 text-ink dark:text-slate-100">
        <section className="animated-enter grid w-full max-w-6xl gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="premium-card rounded-md p-6 sm:p-8">
            <div className="card-body flex h-full flex-col justify-between gap-10">
              <div>
                <Brand />
                <div className="mt-10 inline-flex items-center gap-2 rounded-md border border-signal/20 bg-signal/10 px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-signal">
                  <Sparkles className="h-3.5 w-3.5" />
                  Werkstatt & Fahrzeugpflege
                </div>
                <h1 className="mt-4 text-4xl font-black tracking-tight sm:text-6xl">F.E.K Autopflege</h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-steel">
                  Internes System für Kunden, Termine, Fahrzeuge und Aufträge.
                </p>
                <PwaInstallPanel />
              </div>
              <button
                onClick={() => setDark(!dark)}
                className="touch-button w-fit rounded-md border border-slate-200 bg-white/70 px-4 py-3 text-sm font-black shadow-sm transition hover:-translate-y-0.5 hover:border-signal dark:border-white/10 dark:bg-white/5"
              >
                {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                Darstellung wechseln
              </button>
            </div>
          </div>

          <div className="grid gap-3">
            <form className="fek-login premium-card rounded-md p-5" onSubmit={submitAuth}>
              <div className="card-body">
                {notice&&<p role="status" className="mb-3 rounded bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
                {connectionError&&<p role="alert" className="mb-3 rounded bg-red-50 p-3 text-sm text-red-700">{connectionError}</p>}
                <div className="text-xs font-black uppercase tracking-[0.18em] text-signal">
                  {needsSetup ? "Ersteinrichtung" : "Sicherer Login"}
                </div>
                <h2 className="mt-2 text-2xl font-black tracking-tight">
                  {needsSetup ? "Ersten Admin anlegen" : "Mit E-Mail und Passwort anmelden"}
                </h2>
                <div className="mt-5 grid gap-3">
                  {needsSetup && (
                    <>
                      <label className="text-sm font-bold text-steel">
                        Firmenname
                        <input name="companyName" defaultValue="F.E.K Autopflege" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" required />
                      </label>
                      <LogoUploadField />
                      <label className="text-sm font-bold text-steel">Einrichtungscode<input name="setupCode" type="password" required className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink dark:bg-white/5 dark:text-white"/></label>
                      <label className="text-sm font-bold text-steel">
                        Adresse
                        <input name="address" defaultValue="Birkenstraße 5, 71573 Allmersbach im Tal" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        Telefon
                        <input name="phone" defaultValue="0151 68809303" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        Firmen-E-Mail
                        <input name="companyEmail" type="email" defaultValue="f.e.k-autopflege@outlook.de" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        Website
                        <input name="website" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        Steuernummer
                        <input name="taxNumber" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        MwSt. %
                        <input name="vatRate" type="number" defaultValue="19" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <label className="text-sm font-bold text-steel">
                        Rechnungspräfix
                        <input name="invoicePrefix" defaultValue="RE" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
                      </label>
                      <p className="text-sm text-steel">Öffnungszeiten können nach der Einrichtung unter Einstellungen bestätigt werden.</p>
                      <label className="text-sm font-bold text-steel">
                        Name des Administrators
                        <input name="name" className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" required />
                      </label>
                    </>
                  )}
                  <label className="text-sm font-bold text-steel">
                    E-Mail
                    <input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" required />
                  </label>
                  <label className="text-sm font-bold text-steel">
                    Passwort
                    <input name="password" type="password" autoComplete={needsSetup ? "new-password" : "current-password"} minLength={8} className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" required />
                  </label>
                </div>
                {formError && <div className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm font-bold text-red-700 dark:bg-red-950 dark:text-red-100">{formError}</div>}
                <button className="touch-button mt-5 w-full rounded-md bg-ink px-5 py-3 text-sm font-black text-white shadow-lg shadow-ink/20 transition hover:bg-signal dark:bg-white dark:text-ink" disabled={busy}>
                  {busy ? "Bitte warten" : needsSetup ? "Admin erstellen" : "Einloggen"}
                </button>
              </div>
            </form>
            {roles.map((item, index) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.role}
                  className={clsx("animated-enter premium-card group rounded-md p-5 text-left", index === 1 && "stagger-1", index === 2 && "stagger-2")}
                >
                  <div className="card-body flex items-center justify-between gap-5">
                    <div className="flex items-center gap-4">
                      <div className="grid h-14 w-14 place-items-center rounded-md bg-ink text-white shadow-lg shadow-ink/20 transition group-hover:scale-105 dark:bg-white dark:text-ink">
                        <Icon className="h-6 w-6" />
                      </div>
                      <div>
                        <div className="text-xs font-black uppercase tracking-[0.18em] text-steel">{item.title}</div>
                        <div className="mt-1 text-2xl font-black tracking-tight">{item.role}</div>
                        <div className="mt-1 text-sm text-steel">{item.focus}</div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <div className="scan-line grid h-11 w-11 place-items-center rounded-md bg-ink text-white shadow-premium ring-1 ring-white/20 dark:bg-white dark:text-ink">
        <Wrench className="h-5 w-5" />
      </div>
      {!compact && (
        <div className="min-w-0">
          <div className="truncate text-lg font-black leading-5 tracking-tight">F.E.K Autopflege</div>
          <div className="truncate text-xs font-semibold uppercase tracking-[0.18em] text-steel">Werkstattverwaltung</div>
        </div>
      )}
    </div>
  );
}

function Navigation({
  active,
  setActive,
  modules: visibleModules
}: {
  active: (typeof modules)[number]["id"];
  setActive: (module: (typeof modules)[number]["id"]) => void;
  modules: readonly (typeof modules)[number][];
}) {
  return (
    <nav className="space-y-1">
      {visibleModules.map((module) => {
        const Icon = module.icon;
        return (
          <button
            key={module.id}
            onClick={() => setActive(module.id)}
            aria-current={active === module.id ? "page" : undefined}
            className={clsx(
              "group flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm font-semibold transition duration-200 hover:-translate-y-0.5",
              active === module.id
                ? "nav-indicator bg-ink text-white shadow-lg shadow-ink/20 dark:bg-white dark:text-ink dark:shadow-white/10"
                : "text-graphite hover:bg-white/80 hover:shadow-sm dark:text-slate-200 dark:hover:bg-white/10"
            )}
          >
            <Icon className="h-4 w-4 shrink-0 transition group-hover:scale-110" />
            <span>{module.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  onAction
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <section className="animated-enter premium-card rounded-md p-8 text-center">
      <div className="card-body mx-auto max-w-xl">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-md bg-ink text-white shadow-lg shadow-ink/20 dark:bg-white dark:text-ink">
          <Icon className="h-7 w-7" />
        </div>
        <h2 className="mt-5 text-2xl font-black tracking-tight">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-steel">{description}</p>
        <button
          onClick={onAction}
          className="touch-button mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-3 text-sm font-black text-white shadow-lg shadow-ink/20 transition hover:-translate-y-0.5 hover:bg-signal dark:bg-white dark:text-ink"
        >
          {action}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}

type CreateContext={invoiceType?:DocumentKind;customerId?:string;vehicleId?:string;startsAt?:string;sku?:string};
function CreateDialog({
  defaults,
  data,
  kind,
  onClose,
  onSubmit
}: {
  defaults: CreateContext;
  data: AppData;
  kind: CreateKind;
  onClose: () => void;
  onSubmit: (values: Record<string, string>) => Promise<void>;
}) {
  const [busy,setBusy]=useState(false);
  const formRef=useRef<HTMLFormElement>(null);
  const [formError,setFormError]=useState("");
  const submitting = useRef(false);
  const [customerId,setCustomerId]=useState(defaults.customerId||"");
  const [vehicleId,setVehicleId]=useState(defaults.vehicleId||"");
  const needsCustomer=["vehicle","appointment","order","invoice"].includes(kind);
  const needsVehicle=["appointment","order","reminder"].includes(kind);
  const vehicleOptions=data.vehicles.filter(v=>!needsCustomer||v.customerId===customerId);
  const inputClass="fek-edit-input mt-1 w-full";
  const config: Record<CreateKind, { title: string; fields: { name: string; label: string; type?: string }[] }> = {
    customer: {
      title: "Neuen Kunden anlegen",
      fields: [
        { name: "name", label: "Name" },
        { name: "phone", label: "Telefon" },
        { name: "whatsapp", label: "WhatsApp" },
        { name: "email", label: "E-Mail", type: "email" },
        { name: "address", label: "Adresse" },
        { name: "notes", label: "Notizen" }
      ]
    },
    vehicle: {
      title: "Neues Fahrzeug hinzufügen",
      fields: [
        
        { name: "brand", label: "Marke" },
        { name: "model", label: "Modell" },
        { name: "licensePlate", label: "Kennzeichen" },
        { name: "vin", label: "FIN / VIN (E)" },
        {name:"hsn",label:"HSN (2.1)"},{name:"tsn",label:"TSN / Code (2.2)"},{name:"typeVariant",label:"Typ / Variante (D.2)"},{name:"firstRegistration",label:"Erstzulassung (B)",type:"date"},{name:"powerKw",label:"Leistung (kW)",type:"number"},{name:"displacementCc",label:"Hubraum (cm³)",type:"number"},
        { name: "mileage", label: "Kilometer", type: "number" },
        { name: "year", label: "Baujahr", type: "number" },
        { name: "fuelType", label: "Kraftstoff" }, {name:"tuvDate",label:"TÜV fällig am",type:"date"}
      ]
    },
    appointment: {
      title: "Neuen Termin erstellen",
      fields: [
        { name: "title", label: "Terminart" },
        { name: "startsAt", label: "Beginn (Berlin)", type: "datetime-local" },
        { name: "endsAt", label: "Ende (optional)", type: "datetime-local" },
        { name: "notes", label: "Notizen" }
      ]
    },
    order: {
      title: "Neuen Auftrag erstellen",
      fields: [
        { name: "number", label: "Auftragsnummer" },
        { name: "customerComplaint", label: "Auftrag / Kundenwunsch" },
        { name: "diagnosis", label: "Diagnose" },
        { name: "workPerformed", label: "Durchgeführte Arbeiten" },
        { name: "laborHours", label: "Arbeitszeit (Stunden)", type:"number" },
        { name: "mechanicNotes", label: "Interne Notizen" }
      ]
    },
    invoice: {
      title: "Neue Rechnung erstellen",
      fields: [
        { name: "type", label: "Belegart", type: "invoiceType" },
        { name: "laborCost", label: "Arbeitslohn netto (€)", type: "number" },
        { name: "partsCost", label: "Material netto (€)", type: "number" },
        { name: "discount", label: "Rabatt netto (€)", type: "number" },
        { name: "vatRate", label: "MwSt. (%)", type: "number" },
        { name: "description", label: "Leistungsbeschreibung" }
      ]
    },
    part: {
      title: "Neues Teil anlegen",
      fields: [
        { name: "name", label: "Teilename" },
        { name: "sku", label: "Artikelnummer (SKU)" },
        { name: "ean", label: "EAN / GTIN (optional)" },
        { name: "manufacturer", label: "Hersteller (optional)" },
        { name: "manufacturerNumber", label: "Hersteller-Artikelnummer (optional)" },
        { name: "oeNumber", label: "OE-Nummer (optional)" },
        { name: "quantity", label: "Bestand", type: "number" },
        { name: "purchasePrice", label: "Einkaufspreis", type: "number" },
        { name: "sellingPrice", label: "Verkaufspreis (€)", type: "number" },
        { name: "lowStockAt", label: "Mindestbestand", type: "number" }
      ]
    },
    reminder: {
      title: "Neue Erinnerung erstellen",
      fields: [
        { name: "type", label: "Typ" },
        { name: "dueAt", label: "Fällig am", type: "date" },
        { name: "message", label: "Nachricht" }
      ]
    },
    inspection: {
      title: "Neues Inspektionspaket erstellen",
      fields: [
        { name: "name", label: "Paketname" },
        { name: "description", label: "Beschreibung" },
        { name: "basePrice", label: "Basispreis", type: "number" }
      ]
    },
    staff: {
      title: "Neuen Benutzer anlegen",
      fields: [
        { name: "name", label: "Name" },
        { name: "email", label: "E-Mail", type: "email" },
        { name: "role", label: "Rolle" },
        { name: "password", label: "Passwort (mind. 8 Zeichen)", type: "password" }
      ]
    }
  };
  const current = config[kind];

  return (
    <div className="fek-create-overlay fixed inset-0 z-[80] grid place-items-center bg-black/45 px-4 backdrop-blur-sm">
      <form
        ref={formRef} className="fek-create-dialog animated-enter premium-card max-h-[90vh] w-full max-w-2xl overflow-auto rounded-md p-5" role="dialog" aria-modal="true" aria-label={current.title}
        onSubmit={async(event) => {
          event.preventDefault(); if(submitting.current)return;
          const values=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;
          if(kind==="appointment" && values.endsAt && values.endsAt<=values.startsAt){setFormError("Das Ende muss nach dem Beginn liegen.");return;}
          submitting.current=true;setBusy(true);setFormError("");
          try{await onSubmit(values);}catch(e){setFormError(e instanceof Error?e.message:"Speichern fehlgeschlagen.");}finally{submitting.current=false;setBusy(false);}
        }}
      >
        <fieldset className="card-body min-w-0" disabled={busy}>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black uppercase tracking-[0.16em] text-signal">Neuer Eintrag</div>
              <h2 className="mt-1 text-2xl font-black tracking-tight">{current.title}</h2>
            </div>
            <button type="button" disabled={busy} onClick={onClose} aria-label="Schließen" className="rounded-md border border-slate-200 p-2 dark:border-white/10">
              <X className="h-5 w-5" />
            </button>
          </div>
          {kind === "vehicle" && <VehicleRegistrationTools formRef={formRef} />}
          <div className="grid gap-3 sm:grid-cols-2">
            {needsCustomer && <label className="text-sm font-bold text-steel sm:col-span-2">Kunde auswählen<select className={inputClass} name="customerId" required value={customerId} onChange={e=>{setCustomerId(e.target.value);setVehicleId("");}}><option value="">Bitte auswählen</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name} · {c.phone||"ohne Telefon"}</option>)}</select>{!data.customers.length&&<small>Bitte zuerst einen Kunden anlegen.</small>}</label>}
            {needsVehicle && <label className="text-sm font-bold text-steel sm:col-span-2">Fahrzeug auswählen<select className={inputClass} name="vehicleId" required value={vehicleId} onChange={e=>setVehicleId(e.target.value)}><option value="">Bitte auswählen</option>{vehicleOptions.map(v=><option key={v.id} value={v.id}>{displayPlate(v.licensePlate)} · {v.brand} {v.model}</option>)}</select>{!vehicleOptions.length&&<small>Bitte zuerst ein passendes Fahrzeug anlegen.</small>}</label>}
            {current.fields.map((field) => (
              <label key={field.name} className="text-sm font-bold text-steel">{field.label}
                {field.type==="invoiceType"?<select name="type" className={inputClass}><option>Rechnung</option><option>Angebot</option></select>:field.name==="role"&&kind==="staff"?<select name="role" className={inputClass}><option value="MECHANIC">Mechaniker</option><option value="RECEPTION">Annahme</option><option value="ADMIN">Admin</option></select>:<input name={field.name} type={field.type??"text"} min={field.type==="number"?0:undefined} step={["purchasePrice","sellingPrice","laborCost","partsCost","discount","vatRate","laborHours","basePrice"].includes(field.name)?"0.01":undefined} inputMode={field.name==="ean"?"numeric":undefined} maxLength={field.name==="ean"?14:["oeNumber","manufacturerNumber","manufacturer"].includes(field.name)?128:undefined} defaultValue={field.name==="ean"&&defaults.sku&&validGtin(defaults.sku)?defaults.sku:field.name==="sku"?defaults.sku:field.name==="startsAt"?defaults.startsAt:field.name==="lowStockAt"?3:field.name==="vatRate"?data.settings.vatRate:field.type==="number"&&!["year","powerKw","displacementCc"].includes(field.name)?0:undefined} required={["name","sku","brand","model","licensePlate","title","startsAt","customerComplaint","dueAt","message","password","email"].includes(field.name)&&!(field.name==="email"&&kind==="customer")} className={inputClass}/>}
              </label>
            ))}
            {kind==="part"&&<p className="text-xs text-steel sm:col-span-2">Katalogdaten sind optional. Die Fahrzeugkompatibilität wird erst nach Anschluss einer lizenzierten Teiledatenbank geprüft.</p>}
            {kind==="customer"&&<label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm sm:col-span-2"><input className="h-5 w-5 shrink-0 accent-red-600" type="checkbox" name="gdprConsent"/> DSGVO-Einwilligung wurde erteilt</label>}
            {kind==="invoice"&&<p className="text-xs text-steel sm:col-span-2">Der Gesamtbetrag wird aus Arbeitslohn, Material, Rabatt und MwSt. berechnet.</p>}
            {formError&&<p role="alert" className="text-sm font-bold text-red-600 dark:text-red-300 sm:col-span-2">{formError}</p>}
          </div>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="fek-action secondary">
              Abbrechen
            </button>
            <button disabled={busy} className="fek-action primary">
              {busy?"Wird gespeichert…":"Speichern"}
            </button>
          </div>
        </fieldset>
      </form>
    </div>
  );
}

function Dashboard({
  data,
  role,
  setActive,
  orderStatuses,
  onStatusChange,
  onOpenOrder,
  onBookingAction, onRefreshBookings
}: {
  data: AppData;
  role: UserRole;
  setActive: (module: (typeof modules)[number]["id"]) => void;
  orderStatuses: Record<string, string>;
  onStatusChange: (orderId: string, status: string) => Promise<void>;
  onOpenOrder:(id:string)=>void;
  onBookingAction: BookingAction;
  onRefreshBookings: () => Promise<void>;
}) {
  const openInvoices = data.invoices.filter(invoice => invoice.type === "Rechnung" && invoice.status !== "BEZAHLT").length;
  const lowStock = data.parts.filter(part => part.quantity <= part.lowStockAt).length;
  const orders = useMemo(() => summarizeOrders(data.workOrders,orderStatuses), [data.workOrders,orderStatuses]);
  const appointments = useMemo(() => summarizeAppointments(data.todayAppointments), [data.todayAppointments]);
  const openReminders=data.reminders.filter(reminder=>!reminder.done);
  const stats = [
    {label:"Heutige Termine", value:appointments.total, icon:CalendarDays, detail:`${appointments.pending.length} offen · ${appointments.completed} erledigt`, target:"calendar" as const},
    {label:"Offene Aufträge", value:orders.open, icon:ClipboardList, detail:`${orders.working} in Arbeit · ${orders.waiting} warten`, target:"orders" as const},
    {label:"Heute fertig", value:data.metrics.completedToday, icon:CheckCircle2, detail:"Abgeschlossene Arbeiten", target:"orders" as const},
    {label:"Bezahlte Rechnungen", value:currency.format(data.metrics.monthlyRevenue), icon:BadgeEuro, detail:"In diesem Monat ausgestellt", target:"reports" as const}
  ];

  if (role === "Mechanic") {
    return <div className="space-y-5">
      <BookingRequestsPanel requests={data.bookingRequests} onAction={onBookingAction} refresh={onRefreshBookings}/>
      <MechanicDashboard data={data} orderStatuses={orderStatuses} onStatusChange={onStatusChange} onOpenOrder={onOpenOrder} setActive={setActive} />
    </div>;
  }

  if (role === "Reception") {
    return <ReceptionDashboard data={data} setActive={setActive} />;
  }

  return (
    <div className="space-y-5">
      <section className="animated-enter premium-card rounded-md p-4 sm:p-5">
        <div className="card-body grid gap-5 xl:grid-cols-[1.25fr_0.75fr] xl:items-center">
          <div>
            <p className="mb-2 text-sm font-bold text-steel">{new Intl.DateTimeFormat("de-DE",{timeZone:"Europe/Berlin",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(new Date())}</p>
            <h2 className="text-2xl font-black tracking-tight sm:text-4xl">Tagesübersicht</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="fek-action primary" onClick={()=>setActive("checkin")}><PenLine className="h-4 w-4"/>Check-in</button>
              <button type="button" className="fek-action secondary" onClick={()=>setActive("customers")}><Users className="h-4 w-4"/>Kunden</button>
              <button type="button" className="fek-action secondary" onClick={()=>setActive("calendar")}><CalendarDays className="h-4 w-4"/>Kalender</button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <StatusPill label="Fahrzeuge vor Ort" value={`${orders.vehicles.length}`} />
            <StatusPill label="Teilewarnung" value={`${lowStock} niedrig`} />
            <StatusPill label="Rechnungen" value={`${openInvoices} offen`} />
            <StatusPill label="Erinnerungen" value={`${openReminders.length} offen`} />
          </div>
        </div>
      </section>

      <div className="fek-kpi-grid grid gap-3 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <KpiCard key={stat.label} stat={stat} index={index} onClick={()=>setActive(stat.target)} />
        ))}
      </div>

      <OperationsStrip intake={appointments.pending.length} orders={orders} />

      {role === "Admin" && <div id="online-requests" className="scroll-mt-40"><BookingRequestsPanel requests={data.bookingRequests} onAction={onBookingAction} /></div>}

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.85fr]">
        <Panel title="Heute in der Annahme" action={`${appointments.pending.length} offen`}>
          <div className="space-y-3">
            {appointments.pending.length===0&&<p className="text-sm text-steel">Keine offenen Termine heute.</p>}
            {appointments.pending.map((appointment) => (
              <Row key={appointment.id}>
                <div>
                  <div className="font-bold">{formatTime(appointment.startsAt)} - {appointment.title}</div>
                  <div className="text-sm text-steel">
                    {appointment.customer.name} · {displayPlate(appointment.vehicle.licensePlate)} · {appointment.vehicle.brand} {appointment.vehicle.model}
                  </div>
                </div>
                <Badge value={appointment.status} />
              </Row>
            ))}
          </div>
        </Panel>
        <Panel title="Fahrzeuge in der Werkstatt" action={`${orders.vehicles.length} vor Ort`}>
          <div className="space-y-2">
            {orders.vehicles.length===0&&<p className="text-sm text-steel">Aktuell keine Fahrzeuge in der Werkstatt.</p>}
            {orders.vehicles.map((vehicle) => (
              <div key={vehicle.id} className="scan-line rounded-md border border-slate-200 bg-slate-100 px-3 py-3 text-sm font-semibold shadow-sm dark:border-white/10 dark:bg-white/10">
                <div className="flex items-center gap-2">
                  <Car className="h-4 w-4 text-signal" />
                  <span>{displayPlate(vehicle.licensePlate)} · {vehicle.brand} {vehicle.model}</span>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel title="Anstehende Erinnerungen" action="TÜV, Öl, Bremsen">
        {openReminders.length ? <ReminderGrid reminders={openReminders} /> : <p className="text-sm text-steel">Keine offenen Erinnerungen.</p>}
        <button type="button" className="fek-action secondary mt-3 w-full" onClick={()=>setActive("reminders")}>Erinnerungen öffnen <ArrowRight className="h-4 w-4"/></button>
      </Panel>
    </div>
  );
}

function KpiCard({
  stat,
  index,
  onClick
}: {
  stat: {
    label: string;
    value: string | number;
    icon: ComponentType<{ className?: string }>;
    detail: string;
  };
  index: number;
  onClick:()=>void;
}) {
  const Icon = stat.icon;
  return (
    <button type="button" onClick={onClick} className={clsx("fek-kpi-link animated-enter kpi-card premium-card rounded-md p-4 text-left w-full", index === 1 && "stagger-1", index === 2 && "stagger-2", index === 3 && "stagger-3")}>
      <span className="card-body flex h-full flex-col">
        <span className="flex items-start justify-between gap-3">
          <span>
            <span className="text-xs font-black uppercase tracking-[0.14em] text-steel">{stat.label}</span>
            <span className="fek-kpi-value block mt-3 text-3xl font-black tracking-tight tabular-nums">{stat.value}</span>
          </span>
          <span className="grid h-11 w-11 place-items-center rounded-md bg-ink text-white shadow-lg shadow-ink/20 dark:bg-white dark:text-ink">
            <Icon className="h-5 w-5" />
          </span>
        </span>
        <span className="mt-3 text-sm font-semibold text-graphite dark:text-slate-200">{stat.detail}</span>
        <ArrowRight className="mt-auto self-end h-4 w-4 text-signal" aria-hidden="true"/>
      </span>
    </button>
  );
}

function OperationsStrip({ intake,orders }: { intake:number;orders:ReturnType<typeof summarizeOrders> }) {
  const lanes = [
    { label: "Annahme", value: intake, helper: "offene Termine" },
    { label: "Diagnose", value: orders.diagnosing, helper: "laufend" },
    { label: "Teile", value: orders.waiting, helper: "wartend" },
    { label: "Auslieferung", value: orders.ready, helper: "bereit" }
  ];

  return (
    <section className="animated-enter stagger-2 grid gap-3 md:grid-cols-4">
      {lanes.map((lane) => (
        <div key={lane.label} className="premium-card rounded-md p-3">
          <div className="card-body flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black uppercase tracking-[0.14em] text-steel">{lane.label}</div>
              <div className="mt-1 text-sm font-semibold text-graphite dark:text-slate-200">{lane.helper}</div>
            </div>
            <div className="grid h-12 w-12 place-items-center rounded-md bg-slate-100 text-xl font-black dark:bg-white/10">
              {lane.value}
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}

function BookingRequestsPanel({
  requests, onAction, refresh
}: {
  requests: BookingRequest[];
  onAction: BookingAction;
  refresh?: () => Promise<void>;
}) {
  const mechanic = !!refresh;
  const [issues,setIssues] = useState<Record<string,{error:string;vehicles?:VehicleOption[]} | undefined>>({});
  const [choices,setChoices] = useState<Record<string,string>>({});
  const inFlight=useRef(new Set<string>());
  const [busyIds,setBusyIds]=useState<string[]>([]);
  const act=async(id:string,action:OnlineRequestAction)=>{
    if(inFlight.current.has(id))return;
    inFlight.current.add(id);setBusyIds(Array.from(inFlight.current));
    try {
      const result = await onAction(id,action,action === "confirm" || action === "convert" ? choices[id] || undefined : undefined);
      setIssues(prev => ({...prev,[id]:result}));
      setChoices(prev => ({...prev,[id]:""}));
    } finally {inFlight.current.delete(id);setBusyIds(Array.from(inFlight.current));}
  };
  const appointments=requests.filter(r=>mechanic ? r.status==="ANGEFRAGT" : !isQuoteStatus(r.status));
  const quotes=mechanic ? [] : requests.filter(r=>isQuoteStatus(r.status));
  const appointmentCount=appointments.filter(r=>r.status==="ANGEFRAGT").length;
  const quoteCount=quotes.filter(r=>r.status===QUOTE_PENDING).length;
  const [tab,setTab]=useState<"appointments"|"quotes">(quoteCount&&!appointmentCount?"quotes":"appointments");
  const visible=tab==="quotes"?quotes:appointments;
  const openRequests=visible.filter(r=>r.status===(tab==="quotes"?QUOTE_PENDING:"ANGEFRAGT"));
  const recentRequests=[...openRequests,...visible.filter(r=>r.status!==(tab==="quotes"?QUOTE_PENDING:"ANGEFRAGT")).slice(0,3)];

  return (
    <Panel title="Online-Anfragen" action={`${appointmentCount+quoteCount} neu`}>
      {refresh ? <button className="fek-action secondary mb-3" type="button" onClick={()=>void refresh()}>Anfragen aktualisieren</button> :
      <div className="mb-3 grid grid-cols-2 gap-2" role="group" aria-label="Anfrageart">
        <button type="button" aria-pressed={tab==="appointments"} onClick={()=>setTab("appointments")} className={clsx("touch-button rounded-md border px-3 py-3 text-sm font-bold",tab==="appointments"?"bg-ink text-white dark:bg-white dark:text-ink":"border-slate-200 dark:border-white/15")}>Termine ({appointmentCount})</button>
        <button type="button" aria-pressed={tab==="quotes"} onClick={()=>setTab("quotes")} className={clsx("touch-button rounded-md border px-3 py-3 text-sm font-bold",tab==="quotes"?"bg-ink text-white dark:bg-white dark:text-ink":"border-slate-200 dark:border-white/15")}>Kostenvoranschläge ({quoteCount})</button>
      </div>}
      {recentRequests.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-300 bg-white/50 p-5 text-sm font-semibold text-steel dark:border-white/15 dark:bg-white/5">
          {tab==="quotes"?"Keine Kostenvoranschläge vorhanden.":"Keine Terminanfragen vorhanden."}
        </div>
      ) : (
        <div className="space-y-3">
          {recentRequests.map((request) => {
            const issue = issues[request.id];
            const expired = request.status==="ANGEFRAGT" && (!request.preferredDate || !(Date.parse(request.preferredDate)>Date.now()));
            const blocked = expired || busyIds.includes(request.id) || (!!issue?.vehicles?.length && !choices[request.id]);
            const contactNumber = request.whatsapp || request.phone;
            const vehicle = `${request.vehicleBrand} ${request.vehicleModel}${request.licensePlate ? ` · ${request.licensePlate}` : ""}`;
            const quote=isQuoteStatus(request.status);
            const message = quote?`Hallo ${request.customerName}, vielen Dank für Ihre Anfrage zu einem Kostenvoranschlag bei F.E.K Autopflege (${request.serviceType}). Wir melden uns persönlich bei Ihnen.`:`Hallo ${request.customerName}, vielen Dank für Ihre Terminanfrage bei F.E.K Autopflege (${request.serviceType}). Wir melden uns zur Bestätigung.`;
            return (
              <Row key={request.id}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-black">{request.customerName}</h3>
                    <Badge value={request.status} />
                    <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-black text-steel dark:bg-white/10">{request.serviceType}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-graphite dark:text-slate-200">{vehicle}</div>
                  <div className="mt-1 text-sm text-steel">
                    {request.preferredDate ? new Intl.DateTimeFormat("de-DE",{timeZone:"Europe/Berlin",day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date(request.preferredDate)) : quote?"Kostenvoranschlag · ohne Termin":"Wunschtermin offen"}
                    {request.preferredTime ? ` · ${request.preferredTime} Uhr` : ""}
                    {request.mileage != null ? ` · ${number.format(request.mileage)} km` : ""}
                  </div>
                  {request.message && <p className={clsx("mt-2 whitespace-pre-wrap break-words text-sm text-steel",!quote&&"line-clamp-2")}>{request.message}</p>}
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[260px]">
                  {expired && <p className="text-sm font-bold" role="status">Wunschtermin verstrichen oder ungültig. Bitte neu vereinbaren.</p>}
                  {issue && <p role="alert" className="text-sm font-semibold text-red-700 dark:text-red-300">{issue.error}</p>}
                  {!!issue?.vehicles?.length && <label className="text-sm font-bold">Fahrzeug zuordnen
                    <select className="fek-edit-input mt-1" value={choices[request.id] || ""} onChange={e=>{
                      const value=e.target.value;
                      setChoices(prev=>({...prev,[request.id]:value}));
                    }}>
                      <option value="">Bitte auswählen</option>
                      {issue.vehicles.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}
                    </select>
                  </label>}
                  {!mechanic && <a
                    href={whatsappLink(contactNumber, message)}
                    target="_blank"
                    rel="noreferrer"
                    className="touch-button inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-3 text-sm font-black transition hover:border-emerald-500 hover:text-emerald-700 dark:border-white/10"
                  >
                    <Phone className="h-4 w-4" />
                    WhatsApp
                  </a>}
                  {quote&&request.email&&<a href={"mailto:"+request.email} className="touch-button rounded-md border border-slate-200 px-3 py-3 text-center text-sm font-bold dark:border-white/10">E-Mail</a>}
                  {request.status===QUOTE_PENDING&&<div className="grid gap-2 sm:grid-cols-2">
                    <button disabled={busyIds.includes(request.id)} onClick={()=>act(request.id,"quote-done")} className="touch-button rounded-md bg-ink px-3 py-3 text-sm font-black text-white dark:bg-white dark:text-ink">Als bearbeitet markieren</button>
                    <button disabled={busyIds.includes(request.id)} onClick={()=>act(request.id,"quote-reject")} className="touch-button rounded-md border border-slate-200 px-3 py-3 text-sm font-black dark:border-white/10">Ablehnen</button>
                  </div>}
                  {request.status === "ANGEFRAGT" && (
                    <div className={mechanic ? "grid" : "grid grid-cols-1 gap-2 sm:grid-cols-3"}>
                      <button disabled={blocked} onClick={() => act(request.id, "confirm")} className="touch-button rounded-md bg-ink px-3 py-3 text-sm font-black text-white shadow-lg shadow-ink/20 transition hover:bg-signal dark:bg-white dark:text-ink">
                        Bestätigen
                      </button>
                      {!mechanic && <><button disabled={busyIds.includes(request.id)} onClick={() => act(request.id, "reject")} className="touch-button rounded-md border border-slate-200 px-3 py-3 text-sm font-black transition hover:border-red-500 hover:text-red-600 dark:border-white/10">
                        Ablehnen
                      </button>
                      <button disabled={blocked} onClick={() => act(request.id, "convert")} className="touch-button inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 px-3 py-3 text-sm font-black transition hover:border-signal hover:text-signal dark:border-white/10">
                        Auftrag
                        <ArrowRight className="h-4 w-4" />
                      </button></>}
                    </div>
                  )}
                </div>
              </Row>
            );
          })}
        </div>
      )}
      {!mechanic && <BookingPhotoArchive/>}
    </Panel>
  );
}

function StatusPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white/70 p-3 shadow-sm dark:border-white/10 dark:bg-white/5">
      <div className="text-[11px] font-black uppercase tracking-[0.14em] text-steel">{label}</div>
      <div className="mt-1 font-black">{value}</div>
    </div>
  );
}

function Reminders({ reminders, onCreate, onDelete, onToggle }: { reminders: Reminder[]; onToggle:(id:string,done:boolean)=>Promise<void>; onCreate: () => void; onDelete: (id: string) => void }) {
  const [filter,setFilter]=useState("open");
  const now=new Date();
  const visible=reminders.filter(r=>filter==="all"||(filter==="open"&&!r.done)||(filter==="done"&&r.done)||(!r.done&&reminderTiming(r.dueAt,now)===filter));
  if (reminders.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="Noch keine Erinnerungen"
        description="Erstellen Sie echte TÜV-, Ölservice-, Bremsen- oder individuelle Fahrzeugerinnerungen."
        action="Neue Erinnerung erstellen"
        onAction={onCreate}
      />
    );
  }
  return <div className="space-y-4"><div className="fek-stock-tabs" role="group" aria-label="Erinnerungen filtern">{[["open","Offen"],["overdue","Überfällig"],["upcoming","30 Tage"],["done","Erledigt"],["all","Alle"]].map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>{visible.length?<ReminderGrid reminders={visible} onCreate={onCreate} onDelete={onDelete} onToggle={onToggle}/>:<p className="text-sm text-steel">Keine Erinnerungen in dieser Ansicht.</p>}</div>;
}

function ReminderGrid({ reminders, onCreate, onDelete, onToggle }: { reminders: Reminder[]; onToggle?:(id:string,done:boolean)=>Promise<void>; onCreate?: () => void; onDelete?: (id: string) => void }) {
  if (reminders.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="Noch keine Erinnerungen"
        description="Sobald echte Fahrzeugdaten vorhanden sind, erscheinen hier fällige Services und Fristen."
        action="Neue Erinnerung erstellen"
        onAction={onCreate ?? (() => undefined)}
      />
    );
  }
  return (
    <Grid>
      {reminders.map((reminder) => (
        <article key={reminder.id} className="animated-enter premium-card rounded-md p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-black">{reminder.type.replace("_", " ")}</h2>
              <p className="text-sm text-steel">{formatDate(reminder.dueAt)}</p>
            </div>
            <Bell className="h-5 w-5 text-signal" />
          </div>
          <p className="mt-3 text-sm">{reminder.message}</p>
          {reminder.vehicle && (
            <p className="mt-3 rounded-md bg-slate-100 p-2 text-sm font-semibold dark:bg-white/10">
              {displayPlate(reminder.vehicle.licensePlate)} · {reminder.vehicle.customer.name}
            </p>
          )}
          <p className="mt-3 text-sm font-bold">{reminder.done?"✓ Erledigt":reminderTiming(reminder.dueAt,new Date())==="overdue"?"Überfällig":reminderTiming(reminder.dueAt,new Date())==="upcoming"?"In den nächsten 30 Tagen fällig":"Offen"}</p>
          {onToggle&&!reminder.done&&reminder.vehicle?.customer.gdprConsent&&(reminder.vehicle.customer.whatsapp||reminder.vehicle.customer.phone)&&(<a className="fek-action mt-3 w-full" target="_blank" rel="noopener noreferrer" href={whatsappLink(reminder.vehicle.customer.whatsapp||reminder.vehicle.customer.phone,`Guten Tag, hier ist F.E.K Autopflege. Ihre Fahrzeugerinnerung ${reminder.type.replace(/_/g," ")} ist für den ${formatDate(reminder.dueAt)} eingetragen. Möchten Sie einen Termin vereinbaren?`)}>WhatsApp-Entwurf öffnen</a>)}
          {onToggle&&<button onClick={()=>onToggle(reminder.id,!reminder.done)} className="fek-action primary mt-3 w-full">{reminder.done?"Wieder öffnen":"Als erledigt markieren"}</button>}
          {onDelete && (
            <button onClick={() => onDelete(reminder.id)} className="touch-button mt-4 rounded-md border border-slate-200 px-3 py-2 text-sm font-black transition hover:border-red-500 hover:text-red-600 dark:border-white/10">
              Erinnerung löschen
            </button>
          )}
        </article>
      ))}
    </Grid>
  );
}

function Communication({ customers, onCreate }: { customers: Customer[]; onCreate: () => void }) {
  const templates = [
    "Guten Tag, Ihr Termin bei F.E.K Autopflege ist bestätigt. Bitte bringen Sie Fahrzeugschein und Serviceheft mit.",
    "Guten Tag, die Inspektion ist abgeschlossen. Wir melden uns mit Empfehlung und Kostenübersicht.",
    "Guten Tag, Ihr Fahrzeug ist bald für Service/TÜV fällig. Sollen wir einen passenden Termin reservieren?"
  ];
  return (
    customers.length === 0 ? (
      <EmptyState
        icon={Phone}
        title="Noch keine Kontakte für Kommunikation"
        description="Sobald echte Kunden angelegt sind, stehen WhatsApp-Vorlagen für Terminbestätigung, Fertigmeldung und Serviceerinnerung bereit."
        action="Neuen Kunden anlegen"
        onAction={onCreate}
      />
    ) :
    <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
      <Panel title="Nachrichtenvorlagen" action="Deutsch">
        <div className="space-y-3">
          {templates.map((template) => (
            <div key={template} className="rounded-md bg-slate-100 p-3 text-sm dark:bg-white/10">
              {template}
            </div>
          ))}
        </div>
      </Panel>
      <Grid>
        {customers.map((customer) => (
          <article key={customer.id} className="animated-enter premium-card rounded-md p-4">
            <h2 className="font-black">{customer.name}</h2>
            <p className="mt-1 text-sm text-steel">{customer.whatsapp}</p>
            <div className="mt-4 grid gap-2">
              {templates.map((template, index) => (
                <a
                  key={template}
                  href={whatsappLink(customer.whatsapp, template)}
                  target="_blank"
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm font-bold hover:border-signal hover:text-signal dark:border-white/10"
                >
                  <Phone className="h-4 w-4" />
                  Vorlage {index + 1} senden
                </a>
              ))}
            </div>
          </article>
        ))}
      </Grid>
    </div>
  );
}

function AdminSettings({ settings, onSave, onHoursSaved }: { settings: CompanySettings; onHoursSaved:(raw:string)=>void; onSave: (values: Record<string, string>) => Promise<void> }) {
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const exports = [
    { label: "Kunden als CSV exportieren", href: "/api/export/csv/customers" },
    { label: "Fahrzeuge als CSV exportieren", href: "/api/export/csv/vehicles" },
    { label: "Arbeitsaufträge als PDF exportieren", href: "/api/export/pdf/work-orders" }
  ];

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_0.8fr]">
      <div className="min-w-0 xl:col-span-2">
        <Panel title="Öffnungszeiten" action="Berlin">
          <WorkshopHoursEditor raw={settings.openingHours ?? ""} onSaved={onHoursSaved} />
        </Panel>
      </div>
      <Panel title="Firmenprofil" action="Stammdaten">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async event => {
            event.preventDefault();
            if (saving.current) return;
            saving.current = true;
            setBusy(true);
            try { await onSave(Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>); }
            finally { saving.current = false; setBusy(false); }
          }}
        >
          <FieldInput name="companyName" label="Firmenname" defaultValue={settings.companyName} />
          <LogoUploadField defaultValue={settings.logoDataUrl ?? ""} />
          <FieldInput name="address" label="Adresse" defaultValue={settings.address ?? ""} />
          <FieldInput name="phone" label="Telefon" defaultValue={settings.phone ?? ""} />
          <FieldInput name="email" label="E-Mail" defaultValue={settings.email ?? ""} />
          <FieldInput name="website" label="Website" defaultValue={settings.website ?? ""} />
          <FieldInput name="taxNumber" label="Steuernummer" defaultValue={settings.taxNumber ?? ""} />
          <FieldInput name="vatRate" label="MwSt. %" type="number" defaultValue={String(settings.vatRate)} />
          <p className="text-sm text-steel">Rechnungspräfix: {settings.invoicePrefix} (fest)</p>
          <p className="text-sm text-steel">Nächste Belegnummer: {settings.nextInvoiceNumber} (automatisch)</p>
          <button className="fek-action primary sm:col-span-2" disabled={busy}>
            {busy ? "Wird gespeichert…" : "Einstellungen speichern"}
          </button>
        </form>
      </Panel>
      <Panel title="Datenexport" action="Admin">
        <div className="grid gap-3">
          {exports.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="touch-button inline-flex items-center justify-between rounded-md border border-slate-200 bg-white/70 px-4 py-3 text-sm font-black transition hover:-translate-y-0.5 hover:border-signal hover:text-signal dark:border-white/10 dark:bg-white/5"
            >
              {item.label}
              <Download className="h-4 w-4" />
            </a>
          ))}
        </div>
      </Panel>
      <Panel title="Betriebsdaten" action="F.E.K Autopflege">
        <div className="space-y-3 text-sm text-steel">
          <p>PDF-Belege nutzen Firmenname, Adresse, Telefon, E-Mail, Steuernummer, MwSt.-Satz und Rechnungsnummern aus diesen Einstellungen.</p>
          <p>Die Daten werden in der geschützten PostgreSQL-Datenbank gespeichert.</p>
          <p>Öffentliche Seiten: <a className="font-black text-signal" href="/portal" target="_blank">Kundenportal</a>, <a className="font-black text-signal" href="/impressum" target="_blank">Impressum</a>, <a className="font-black text-signal" href="/datenschutz" target="_blank">Datenschutz</a>.</p>
        </div>
      </Panel>
    </div>
  );
}

function FieldInput({ name, label, defaultValue, type = "text" }: { name: string; label: string; defaultValue: string; type?: string }) {
  return (
    <label className="text-sm font-bold text-steel">
      {label}
      <input name={name} type={type} defaultValue={defaultValue} className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white" />
    </label>
  );
}

function LogoUploadField({ defaultValue = "" }: { defaultValue?: string }) {
  const [logo, setLogo] = useState(defaultValue);
  useEffect(()=>{if(!defaultValue)fetch("/api/settings/logo",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{if(d?.logoDataUrl)setLogo(current=>current||d.logoDataUrl)}).catch(()=>{});},[defaultValue]);
  return (
    <label className="text-sm font-bold text-steel">
      Logo hochladen
      <input name="logoDataUrl" type="hidden" value={logo} />
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="mt-1 w-full rounded-md border border-slate-200 bg-white/80 px-3 py-3 text-ink outline-none file:mr-3 file:rounded-md file:border-0 file:bg-ink file:px-3 file:py-2 file:text-sm file:font-black file:text-white focus:border-signal dark:border-white/10 dark:bg-white/5 dark:text-white dark:file:bg-white dark:file:text-ink"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          if(file.size>500000){alert("Bitte ein Bild mit höchstens 500 KB wählen.");event.target.value="";return;}
          const reader = new FileReader();
          reader.onload = () => setLogo(String(reader.result));
          reader.readAsDataURL(file);
        }}
      />
      {logo && <span className="mt-1 block text-xs font-semibold text-emerald-600">Logo bereit zum Speichern</span>}
    </label>
  );
}

function InspectionModule({ inspections, packages, onCreate }: { inspections: Inspection[]; packages: InspectionPackage[]; onCreate: () => void }) {
  if (inspections.length === 0 && packages.length === 0) {
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Noch keine Inspektionspakete"
        description="Legen Sie echte F.E.K Autopflege Prüfchecklisten an, bevor Inspektionsberichte erzeugt werden."
        action="Inspektionspaket erstellen"
        onAction={onCreate}
      />
    );
  }
  return (
    <div className="space-y-5">
      <Grid>
        {packages.map((pkg) => {
          const checklist: string[] = JSON.parse(pkg.checklist);
          return (
            <article key={pkg.id} className="animated-enter premium-card rounded-md p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-black">{pkg.name}</h2>
                  <p className="mt-1 text-sm text-steel">{pkg.description}</p>
                </div>
                <span className="rounded-md bg-ink px-2 py-1 text-xs font-bold text-white dark:bg-white dark:text-ink">
                  {currency.format(pkg.basePrice)}
                </span>
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {checklist.map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-signal" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </Grid>
      <Panel title="Prüfberichte" action="PDF mit F.E.K Autopflege Branding">
        <div className="space-y-3">
          {inspections.map((inspection) => (
            <Row key={inspection.id}>
              <div>
                <div className="font-bold">{inspection.reportNumber} · {inspection.package.name}</div>
                <div className="text-sm text-steel">
                  {inspection.vehicle.customer.name} · {displayPlate(inspection.vehicle.licensePlate)} · Empfehlung: {inspection.recommendation}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {inspection.items.map((item) => (
                    <Badge key={item.id} value={item.status} label={`${item.label}: ${statusLabel[item.status] || item.status}`} />
                  ))}
                </div>
              </div>
              <a
                href={`/api/pdf/inspection/${inspection.id}`}
                target="_blank"
                className="inline-flex items-center gap-2 rounded-md bg-ink px-3 py-2 text-sm font-bold text-white dark:bg-white dark:text-ink"
              >
                <Download className="h-4 w-4" />
                PDF
              </a>
            </Row>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function Roles({ staff, onCreate, onDelete }: { staff: StaffUser[]; onCreate: () => void; onDelete: (id: string) => void }) {
  if (staff.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="Noch keine Benutzer angelegt"
        description="Legen Sie Konten für die Verwaltung, die Werkstatt und die Annahme an."
        action="Neuen Benutzer anlegen"
        onAction={onCreate}
      />
    );
  }
  return (
    <Grid>
      {staff.map((user) => (
        <article key={user.id} className="animated-enter premium-card rounded-md p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-black">{user.name}</h2>
              <p className="text-sm text-steel">{user.email}</p>
            </div>
            <Badge value={user.role} />
          </div>
          <p className="mt-4 rounded-md bg-slate-100 p-3 text-sm dark:bg-white/10">
            {user.role === "ADMIN" && "Vollzugriff auf Kunden, Preise, Reports, Export und Stammdaten."}
            {user.role === "MECHANIC" && "Bearbeitet Aufträge, Diagnosen, Fotos, Prüfberichte und Teileverbrauch."}
            {user.role === "RECEPTION" && "Steuert Annahme, Termine, Kundenkontakt und Check-in."}
          </p>
          <button onClick={() => onDelete(user.id)} className="touch-button mt-4 rounded-md border border-slate-200 px-3 py-2 text-sm font-black transition hover:border-red-500 hover:text-red-600 dark:border-white/10">
            Benutzer löschen
          </button>
        </article>
      ))}
    </Grid>
  );
}

function Panel({ title, action, children }: { title: string; action?: string; children: React.ReactNode }) {
  return (
    <section className="animated-enter premium-card rounded-md p-4">
      <div className="card-body">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-black tracking-tight">{title}</h2>
        {action && <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-1 text-xs font-bold text-steel dark:border-white/10 dark:bg-white/10">{action}</span>}
      </div>
      {children}
      </div>
    </section>
  );
}

function MechanicDashboard({
  data,
  orderStatuses,
  onStatusChange,
  onOpenOrder,
  setActive
}: {
  data: AppData;
  orderStatuses: Record<string, string>;
  onStatusChange: (orderId: string, status: string) => Promise<void>;
  onOpenOrder:(id:string)=>void;
  setActive: (module: (typeof modules)[number]["id"]) => void;
}) {
  const activeJobs = data.workOrders.filter((order) => !["BEZAHLT", "ABGEHOLT"].includes(orderStatuses[order.id] ?? order.status));

  if (activeJobs.length === 0) {
    return (
      <EmptyState
        icon={Wrench}
        title="Keine aktiven Werkstattjobs"
        description="Sobald echte Aufträge angelegt sind, erscheinen hier große Statusflächen für schnelle Mechaniker-Updates."
        action="Fahrzeug-Check-in öffnen"
        onAction={() => setActive("checkin")}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="animated-enter premium-card rounded-md p-4 sm:p-5">
        <div className="card-body grid gap-5 lg:grid-cols-[1fr_420px] lg:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-signal/20 bg-signal/10 px-3 py-1 text-xs font-black uppercase tracking-[0.16em] text-signal">
              <Timer className="h-3.5 w-3.5" />
              Werkstattübersicht
            </div>
            <h2 className="text-3xl font-black tracking-tight sm:text-5xl">Nächster Handgriff zählt.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-steel">
              Große Statusflächen, schnelle Check-in Übergabe und direkte Teile-/Prüfbericht-Wege für Touchscreens in der Werkstatt.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TouchAction icon={PlayCircle} label="Aufträge öffnen" onClick={() => setActive("orders")} />
            <TouchAction icon={PenLine} label="Fahrzeug-Check-in" onClick={() => setActive("checkin")} />
            <TouchAction icon={Package} label="Teile prüfen" onClick={() => setActive("inventory")} />
            <TouchAction icon={ClipboardCheck} label="Inspektion" onClick={() => setActive("inspection")} />
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {activeJobs.map((order) => (
          <MechanicJobCard key={order.id} order={order} status={orderStatuses[order.id] ?? order.status} onStatusChange={onStatusChange} onOpen={()=>onOpenOrder(order.id)} />
        ))}
      </div>
    </div>
  );
}

function ReceptionDashboard({ data, setActive }: { data: AppData; setActive: (module: (typeof modules)[number]["id"]) => void }) {
  const appointments=summarizeAppointments(data.todayAppointments);
  if (data.customers.length === 0 && data.appointments.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Annahme ist leer"
        description="Legen Sie den ersten echten Kunden an. Danach können Termine, Check-ins und WhatsApp-Nachrichten direkt aus der Annahme gesteuert werden."
        action="Neuen Kunden anlegen"
        onAction={() => setActive("customers")}
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="animated-enter premium-card rounded-md p-4 sm:p-5">
        <div className="card-body grid gap-5 lg:grid-cols-[1fr_420px] lg:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-md border border-signal/20 bg-signal/10 px-3 py-1 text-xs font-black uppercase tracking-[0.16em] text-signal">
              <Users className="h-3.5 w-3.5" />
              Fahrzeugannahme
            </div>
            <h2 className="text-3xl font-black tracking-tight sm:text-5xl">Empfang ohne Wartezeit.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-steel">
              Termine, Kundenkontakt, Unterschrift und Schadensfotos liegen in einem schnellen Empfangsablauf.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <TouchAction icon={PenLine} label="Check-in starten" onClick={() => setActive("checkin")} />
            <TouchAction icon={CalendarDays} label="Terminplan" onClick={() => setActive("calendar")} />
            <TouchAction icon={Phone} label="WhatsApp senden" onClick={() => setActive("communication")} />
            <TouchAction icon={FileText} label="Belege" onClick={() => setActive("billing")} />
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel title="Nächste Annahmen" action={`${appointments.pending.length} offen`}>
          <div className="space-y-3">
            {appointments.pending.length===0&&<p className="text-sm text-steel">Keine offenen Termine heute.</p>}
            {appointments.pending.map((appointment) => (
              <Row key={appointment.id}>
                <div>
                  <div className="text-lg font-black">{formatTime(appointment.startsAt)} · {appointment.customer.name}</div>
                  <div className="text-sm text-steel">{displayPlate(appointment.vehicle.licensePlate)} · {appointment.title}</div>
                </div>
                <button onClick={() => setActive("checkin")} className="touch-button rounded-md bg-ink px-4 py-3 text-sm font-black text-white shadow-lg shadow-ink/20 transition hover:bg-signal dark:bg-white dark:text-ink">
                  Einchecken
                </button>
              </Row>
            ))}
          </div>
        </Panel>
        <Panel title="Kundenkontakt" action="bereit">
          <div className="space-y-3">
            {data.customers.slice(0, 3).map((customer) => (
              <Row key={customer.id}>
                <div>
                  <div className="font-black">{customer.name}</div>
                  <div className="text-sm text-steel">{customer.whatsapp}</div>
                </div>
                <a className="touch-button rounded-md border border-slate-200 px-4 py-3 text-sm font-black transition hover:border-signal hover:text-signal dark:border-white/10" href={whatsappLink(customer.whatsapp, "Guten Tag, Ihr Termin bei F.E.K Autopflege ist bestätigt.")} target="_blank">
                  WhatsApp
                </a>
              </Row>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function TouchAction({ icon: Icon, label, onClick }: { icon: ComponentType<{ className?: string }>; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="touch-button group rounded-md border border-slate-200 bg-white/70 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-signal dark:border-white/10 dark:bg-white/5">
      <Icon className="h-6 w-6 text-signal transition group-hover:scale-110" />
      <div className="mt-3 text-sm font-black leading-tight">{label}</div>
    </button>
  );
}

function MechanicJobCard({
  order,
  status,
  onStatusChange,
  onOpen
}: {
  order: WorkOrder;
  status: string;
  onStatusChange: (orderId: string, status: string) => Promise<void>;
  onOpen:()=>void;
}) {
  const [saving,setSaving]=useState(false),[error,setJobError]=useState("");
  const inFlight=useRef(false);
  const change=async(next:string)=>{if(inFlight.current||next===status)return;inFlight.current=true;setSaving(true);setJobError("");try{await onStatusChange(order.id,next);}catch(e){setJobError(e instanceof Error?e.message:"Status konnte nicht gespeichert werden.");}finally{inFlight.current=false;setSaving(false);}};
  const fastStatuses = ["ANGENOMMEN", "DIAGNOSE_LAEUFT", "WARTET_AUF_TEILE", "IN_ARBEIT", "FERTIG"];
  return (
    <article className="animated-enter premium-card rounded-md p-4">
      <div className="card-body">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-black uppercase tracking-[0.16em] text-steel">{order.number}</div>
            <h3 className="mt-1 text-2xl font-black tracking-tight">{displayPlate(order.vehicle.licensePlate)}</h3>
            <p className="mt-1 text-sm text-steel">{order.vehicle.brand} {order.vehicle.model} · {order.customer.name}</p>
          </div>
          <Badge value={status} />
        </div>
        <p className="mt-4 rounded-md bg-slate-100 p-3 text-sm font-semibold dark:bg-white/10">{order.customerComplaint}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {fastStatuses.map((nextStatus) => (
            <button
              key={nextStatus}
              type="button" aria-pressed={status===nextStatus} disabled={saving||status===nextStatus} onClick={() => void change(nextStatus)}
              className={clsx(
                "touch-button min-h-[68px] rounded-md border px-2 py-3 text-xs font-black transition hover:-translate-y-0.5",
                status === nextStatus
                  ? "border-signal bg-signal text-white shadow-lg shadow-signal/20"
                  : "border-slate-200 bg-white/70 hover:border-signal dark:border-white/10 dark:bg-white/5"
              )}
            >
              {statusLabel[nextStatus]}
            </button>
          ))}
        </div>
        {saving&&<p role="status" className="mt-2 text-sm text-steel">Status wird gespeichert…</p>}
        {error&&<p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-300">{error}</p>}
        <button type="button" className="fek-action secondary mt-3 w-full" disabled={saving} onClick={onOpen}>Auftrag öffnen <ArrowRight className="h-4 w-4"/></button>
      </div>
    </article>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">{children}</div>;
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-white/70 p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-signal/30 dark:border-white/10 dark:bg-white/5 sm:flex-row sm:items-center sm:justify-between">
      {children}
    </div>
  );
}

function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={clsx("w-fit rounded-md px-2 py-1 text-xs font-black shadow-sm ring-1 ring-black/5 dark:ring-white/10", badgeTone[value] || "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200")}>
      {label || statusLabel[value] || value}
    </span>
  );
}
