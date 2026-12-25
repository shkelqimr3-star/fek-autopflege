"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, ScanLine, X } from "lucide-react";
import type { IScannerControls } from "@zxing/browser";

type Phase = "idle" | "starting" | "camera" | "photo";

// Import the decoder only when the user explicitly starts a scan. No image
// is sent to a server, and decoded content is never treated as a URL.
async function makeReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat }] = await Promise.all([
    import("@zxing/browser"), import("@zxing/library")
  ]);
  const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 180 });
  reader.possibleFormats = [
    BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E, BarcodeFormat.CODE_128, BarcodeFormat.CODE_39,
    BarcodeFormat.ITF, BarcodeFormat.DATA_MATRIX, BarcodeFormat.QR_CODE
  ];
  return reader;
}

export function InventoryBarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const capture = useRef<HTMLInputElement>(null);
  const controls = useRef<IScannerControls | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const generation = useRef(0);

  function release() {
    generation.current += 1;
    const c = controls.current;
    controls.current = null;
    try { c?.stop(); } finally {
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      if (video.current) { video.current.pause(); video.current.srcObject = null; }
    }
  }

  useEffect(() => {
    // When leaving the tab or module, even a late camera-permission grant
    // must not keep the camera alive.
    const hide = () => {
      if (document.visibilityState === "hidden") {
        release();
        setPhase("idle");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); release(); };
  }, []);

  function finish(code: string) {
    release();
    setPhase("idle");
    setMessage("");
    onDetected(code);
  }

  async function startCamera() {
    release();
    const id = generation.current;
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase("idle");
      setMessage("Kamera nicht verfügbar. Bitte ein Foto aufnehmen oder den Code eingeben.");
      return;
    }
    setPhase("starting");
    try {
      const feed = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (generation.current !== id) { feed.getTracks().forEach(track => track.stop()); return; }
      stream.current = feed;
      const reader = await makeReader();
      if (generation.current !== id || !video.current) return;
      setPhase("camera");
      const scanner = await reader.decodeFromStream(feed, video.current, (result, _error, current) => {
        if (generation.current !== id) { current.stop(); return; }
        if (result) {
          current.stop();
          finish(result.getText());
        }
      });
      if (generation.current !== id) scanner.stop();
      else controls.current = scanner;
    } catch (error) {
      if (generation.current !== id) return;
      release();
      setPhase("idle");
      setMessage(error instanceof Error && error.name === "NotAllowedError"
        ? "Kamerazugriff nicht erlaubt. Foto oder manuelle Eingabe verwenden."
        : "Kamera konnte nicht gestartet werden. Foto oder manuelle Eingabe verwenden.");
    }
  }

  async function readPhoto(file?: File) {
    if (!file) return;
    release();
    const id = generation.current;
    setMessage("");
    if (file.size > 20 * 1024 * 1024) {
      setPhase("idle");
      setMessage("Das Bild ist zu groß. Bitte ein Foto unter 20 MB auswählen.");
      return;
    }
    setPhase("photo");
    const url = URL.createObjectURL(file);
    try {
      const reader = await makeReader();
      if (generation.current !== id) return;
      const result = await reader.decodeFromImageUrl(url);
      if (generation.current === id) finish(result.getText());
    } catch {
      if (generation.current !== id) return;
      setPhase("idle");
      setMessage("Kein Barcode erkannt. Bitte den Code scharf und gerade fotografieren oder manuell eingeben.");
    } finally { URL.revokeObjectURL(url); }
  }

  const live = phase === "starting" || phase === "camera";
  return <section className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/5" aria-label="Barcode mit Kamera lesen">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {!live && <button type="button" className="fek-action primary col-span-2 sm:col-span-1" disabled={phase === "photo"} onClick={startCamera}><ScanLine size={17}/> Kamera scannen</button>}
      {live && <button type="button" className="fek-action secondary col-span-2 sm:col-span-3" onClick={()=>{release();setPhase("idle");setMessage("");}}><X size={17}/> Kamera stoppen</button>}
      {!live && <button type="button" className="fek-action secondary" disabled={phase === "photo"} onClick={()=>capture.current?.click()}><Camera size={17}/> Foto aufnehmen</button>}
      {!live && <button type="button" className="fek-action secondary flex-1" disabled={phase === "photo"} onClick={()=>photo.current?.click()}><ImagePlus size={17}/> Bild wählen</button>}
      <input ref={capture} type="file" accept="image/*" capture="environment" className="hidden" onChange={event=>{const file=event.target.files?.[0];event.target.value="";void readPhoto(file);}}/>
      <input ref={photo} type="file" accept="image/*" className="hidden" onChange={event=>{const file=event.target.files?.[0];event.target.value="";void readPhoto(file);}}/>
    </div>
    <div className={live ? "relative mt-3 overflow-hidden rounded-lg bg-black" : "hidden"}>
      <video ref={video} autoPlay muted playsInline className="aspect-video w-full object-contain"/>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-5 top-1/4 bottom-1/4 rounded-lg border-2 border-white/80"/>
    </div>
    {phase === "starting" && <p role="status" className="mt-2 text-sm text-steel">Kamera wird geöffnet…</p>}
    {phase === "camera" && <p role="status" className="mt-2 text-sm text-steel">Barcode innerhalb der Markierung halten.</p>}
    {phase === "photo" && <p role="status" className="mt-2 text-sm text-steel">Barcode wird gelesen…</p>}
    {message && <p role="alert" className="mt-2 text-sm font-bold text-red-600 dark:text-red-300">{message}</p>}
    <p className="mt-2 text-xs text-steel">EAN, UPC, Code 128/39, ITF und 2D-Codes. Bilder werden nur auf diesem Gerät verarbeitet.</p>
  </section>;
}
