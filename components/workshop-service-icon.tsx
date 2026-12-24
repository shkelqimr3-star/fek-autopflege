import {
  BatteryCharging, CarFront, CircleDot, ClipboardCheck, Cog, Disc3, Droplets,
  Filter, Gauge, Lightbulb, Link2, MoveVertical, ScanLine, ShieldCheck,
  SlidersHorizontal, Snowflake, Waves, Wind, Wrench, Zap,
  type LucideIcon,
} from "lucide-react";
import type { workshopServices } from "@/lib/booking-services";

type WorkshopService = (typeof workshopServices)[number] | "KFZ-Service";

// Keep the same service symbols in the catalog and booking flow.
const icons: Record<WorkshopService, LucideIcon> = {
  "KFZ-Service": Wrench,
  "Ölwechsel": Droplets,
  "Inspektion": ClipboardCheck,
  "Filterwechsel": Filter,
  "Zündkerzen": Zap,
  "TÜV-Vorbereitung": ShieldCheck,
  "Bremsen": Disc3,
  "Reifenwechsel": CircleDot,
  "Radlager": Cog,
  "Stoßdämpfer": MoveVertical,
  "Fahrwerk & Lenkung": CarFront,
  "Zahnriemenwechsel": Gauge,
  "Steuerkettenwechsel": Link2,
  "Wasserpumpe": Waves,
  "Kupplung": SlidersHorizontal,
  "Auspuff": Wind,
  "Fehlerdiagnose": ScanLine,
  "Batterie": BatteryCharging,
  "Klimaservice": Snowflake,
  "Beleuchtung": Lightbulb,
};

export function WorkshopServiceIcon({service, className}: {service: WorkshopService; className?: string}) {
  const Icon = icons[service];
  return <Icon className={className} size={19} strokeWidth={1.75} aria-hidden="true" focusable="false"/>;
}
