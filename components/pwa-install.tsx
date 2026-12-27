"use client";
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {Download,Smartphone,WifiOff} from "lucide-react";

type InstallEvent=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed";platform:string}>};
type PwaState={installed:boolean;canPrompt:boolean;ios:boolean;android:boolean;install:()=>Promise<void>;notice:string};
const PwaContext=createContext<PwaState>({installed:false,canPrompt:false,ios:false,android:false,install:async()=>{},notice:""});

export function PwaProvider({children}:{children:ReactNode}){
 const prompt=useRef<InstallEvent|null>(null);
 const [canPrompt,setCanPrompt]=useState(false),[installed,setInstalled]=useState(false),[ios,setIos]=useState(false),[android,setAndroid]=useState(false),[offline,setOffline]=useState(false),[notice,setNotice]=useState("");
 useEffect(()=>{
  const media=window.matchMedia("(display-mode: standalone)");
  const syncMode=()=>setInstalled(media.matches||Boolean((navigator as Navigator & {standalone?:boolean}).standalone));
  const syncOnline=()=>setOffline(!navigator.onLine);
  setIos(/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1));
  setAndroid(/Android/i.test(navigator.userAgent));
  syncMode();syncOnline();
  const ready=(event:Event)=>{event.preventDefault();prompt.current=event as InstallEvent;setCanPrompt(true);setNotice("");};
  const done=()=>{prompt.current=null;setCanPrompt(false);setInstalled(true);setNotice("");};
  window.addEventListener("beforeinstallprompt",ready);window.addEventListener("appinstalled",done);
  window.addEventListener("online",syncOnline);window.addEventListener("offline",syncOnline);
  if(media.addEventListener)media.addEventListener("change",syncMode);else media.addListener(syncMode);
  if(window.isSecureContext&&"serviceWorker" in navigator)navigator.serviceWorker.register("/fek-admin-sw.js",{scope:"/admin",updateViaCache:"none"}).catch(()=>{});
  return ()=>{window.removeEventListener("beforeinstallprompt",ready);window.removeEventListener("appinstalled",done);window.removeEventListener("online",syncOnline);window.removeEventListener("offline",syncOnline);if(media.removeEventListener)media.removeEventListener("change",syncMode);else media.removeListener(syncMode);};
 },[]);
 async function install(){
  const event=prompt.current;if(!event)return;
  prompt.current=null;setCanPrompt(false);
  try{await event.prompt();const choice=await event.userChoice;if(choice.outcome==="accepted")setNotice("Installation bestätigt. Öffnen Sie die App über den Startbildschirm.");else setNotice("Installation abgebrochen. Sie können die App auch über das Browsermenü hinzufügen.");}
  catch{setNotice("Installation über das Browsermenü versuchen.");}
 }
 return <PwaContext.Provider value={{installed,canPrompt,ios,android,install,notice}}>
 {offline&&<div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-2 text-sm font-bold text-amber-950"><WifiOff size={17} className="shrink-0"/>Offline – Änderungen benötigen eine Internetverbindung.</div>}
 {children}
 </PwaContext.Provider>;
}

export function PwaInstallPanel(){
 const {installed,canPrompt,ios,android,install,notice}=useContext(PwaContext);
 if(installed)return null;
 return <details className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-white/10 min-w-0">
 <summary className="cursor-pointer font-bold text-sm"><Smartphone size={17} className="inline mr-2 align-middle"/>App installieren</summary>
 <div className="mt-3 grid gap-2">
 <p className="text-xs text-steel">F.E.K direkt vom Startbildschirm öffnen. Keine zusätzliche App aus dem Store erforderlich.</p>
 {canPrompt?<button type="button" className="fek-action primary w-full" onClick={()=>void install()}><Download size={17}/> Installieren</button>:<p className="text-sm break-words">{ios?"Safari öffnen → Teilen → Zum Home-Bildschirm → Als Web-App öffnen → Hinzufügen.":android?"Chrome-Menü (⋮) → App installieren oder Zum Startbildschirm hinzufügen.":"Im Browsermenü nach „App installieren“ suchen. Auf dem iPhone in Safari: Teilen → Zum Home-Bildschirm."}</p>}
 {notice&&<p role="status" className="text-xs font-bold">{notice}</p>}
 <p className="text-xs text-steel">Anmeldung und Internetverbindung bleiben erforderlich.</p>
 </div>
 </details>;
}
