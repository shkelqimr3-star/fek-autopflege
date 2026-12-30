"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Box, Rotate3D, X } from "lucide-react";
import { AssemblyExplorer } from "./assembly-explorer";
import type { Vehicle } from "@/lib/workshop-types";
import type { Part } from "./inventory";

type ExplorerProps = {
  vehicles: Vehicle[];
  initialVehicleId?: string | null;
  onOpenVehicle?: (id: string) => void;
  parts?: Part[];
  onOpenPart?: (id: string) => void;
};
type StockItem = Pick<Part, "id" | "name" | "sku" | "quantity">;
type ViewerProps = {
  close: () => void;
  inventory: () => StockItem[];
  openPart: (id: string) => void;
};

function A3Viewer(props: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    const root = host.current!;
    const modal = dialog.current!;
    const controller = new AbortController();
    const previous = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = "hidden";
    const url = "/assembly-viewer/a3/explorer.mjs";
    async function start() {
      try {
        const viewer = await import(/* webpackIgnore: true */ url);
        if (controller.signal.aborted) return;
        await viewer.mountA3(
          root,
          {
            close: () => latest.current.close(),
            inventory: () => latest.current.inventory(),
            openPart: (id: string) => latest.current.openPart(id),
          },
          controller.signal,
        );
        if (!controller.signal.aborted) setLoaded(true);
      } catch {
        if (!controller.signal.aborted) {
          controller.abort();
          setFailed(true);
        }
      }
    }
    void start();
    return () => {
      controller.abort();
      modal.close();
      document.body.style.overflow = previous;
    };
  }, [attempt]);

  return (
    <dialog
      ref={dialog}
      aria-label="Audi A3 8P · 3D-Explorer"
      onCancel={(e) => {
        e.preventDefault();
        props.close();
      }}
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100dvh",
        maxWidth: "none",
        maxHeight: "none",
        margin: 0,
        padding: 0,
        border: 0,
        overflow: "hidden",
        background: "#f6f8fa",
        color: "#162337",
      }}
    >
      <div ref={host} style={{ width: "100%", height: "100%" }} />
      {!loaded && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-center text-slate-900">
          <button
            type="button"
            className="absolute right-4 top-4 rounded-lg border p-3"
            aria-label="Schließen"
            onClick={props.close}
          >
            <X size={20} />
          </button>
          <Box size={36} className="text-red-600" />
          <strong role="status">
            {failed
              ? "Modell nicht verfügbar. Bitte Verbindung und Anmeldung prüfen."
              : "Audi A3 8P wird geladen …"}
          </strong>
          {failed && (
            <button
              type="button"
              className="fek-action primary"
              onClick={() => {
                setFailed(false);
                retry((i) => i + 1);
              }}
            >
              Erneut versuchen
            </button>
          )}
        </div>
      )}
    </dialog>
  );
}

export function TechnicalWorkspace({
  vehicles,
  initialVehicleId,
  onOpenVehicle,
  parts = [],
  onOpenPart,
}: ExplorerProps) {
  const [open, setOpen] = useState(false);
  const vehicle = vehicles.find((v) => v.id === initialVehicleId);
  return (
    <div className="space-y-4">
      {vehicle && onOpenVehicle && (
        <button
          type="button"
          className="fek-action secondary"
          onClick={() => onOpenVehicle(vehicle.id)}
        >
          <ArrowLeft size={17} /> Zur Fahrzeugakte · {vehicle.brand}{" "}
          {vehicle.model}
        </button>
      )}
      <section
        className="fek-stock-panel grid overflow-hidden !p-0 md:grid-cols-2"
        aria-label="Fahrzeugmodell"
      >
        <button
          type="button"
          className="block h-full w-full overflow-hidden bg-slate-300"
          aria-label="Audi A3 8P in 3D ansehen"
          onClick={() => setOpen(true)}
        >
          {/* Render of the same assembly. The GLB and Three.js load only on request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assembly-viewer/a3/cover.webp"
            alt="Audi A3 mit geöffneten Türen, Motorhaube und Heckklappe"
            width={1200}
            height={816}
            className="h-full w-full object-contain"
          />
        </button>
        <div className="flex min-w-0 flex-col justify-center gap-3 p-5 md:p-4 lg:p-7">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-red-600 dark:text-red-400">
            <Box size={17} /> 3D-Explorer
          </p>
          <div>
            <h3 className="text-3xl font-black tracking-tight">Audi A3 8P</h3>
            <p className="mt-1 text-sm font-bold">2.0 FSI · 110 kW · 3-Türer</p>
          </div>
          <p className="text-sm text-steel">
            211 Bauteile und Baugruppen. Öffne die Motorhaube, beobachte die
            Kolben oder suche ein Bauteil im Lager.
          </p>
          <button
            type="button"
            className="fek-action primary w-full"
            onClick={() => setOpen(true)}
          >
            <Rotate3D size={20} /> Modell öffnen
          </button>
          <p className="text-xs text-steel">
            Vereinfachtes Referenzmodell. Keine Zuordnung zur FIN oder Freigabe
            für Ersatzteile.
          </p>
        </div>
      </section>
      <details className="min-w-0">
        <summary className="cursor-pointer py-3 text-sm font-bold">
          Eigenes GLB-Modell öffnen
        </summary>
        <AssemblyExplorer />
      </details>
      {open && (
        <A3Viewer
          close={() => setOpen(false)}
          inventory={() =>
            parts.map(({ id, name, sku, quantity }) => ({
              id,
              name,
              sku,
              quantity,
            }))
          }
          openPart={(id) => {
            if (onOpenPart && parts.some((p) => p.id === id)) {
              setOpen(false);
              onOpenPart(id);
            }
          }}
        />
      )}
    </div>
  );
}
