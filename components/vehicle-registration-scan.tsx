"use client";
import {useEffect,useRef,useState} from "react";
import {Camera,FileImage,Check,ScanLine,X} from "lucide-react";
import {parseRegistrationText,parseRegistrationLayout,mergeRegistrationFields,registrationLabels,type RegistrationFields,type RegistrationKey} from "@/lib/vehicle-registration";

async function normalizePhoto(file:File,rotation=0):Promise<Blob>{
  if(file.size>20*1024*1024)throw Error("Bitte ein Bild mit maximal 20 MB auswählen.");
  // Decode and downsize in browser; strip metadata, do not upload source.
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Bild konnte nicht geöffnet werden. Bitte JPEG oder PNG auswählen."));img.src=url;});
    if(!img.naturalWidth||!img.naturalHeight)throw Error("Bild ist ungültig.");
    const scale=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");const width=Math.max(1,Math.round(img.naturalWidth*scale)),height=Math.max(1,Math.round(img.naturalHeight*scale));canvas.width=rotation%180?height:width;canvas.height=rotation%180?width:height;
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Bildverarbeitung wird nicht unterstützt.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.translate(canvas.width/2,canvas.height/2);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(img,-width/2,-height/2,width,height);
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Bild konnte nicht vorbereitet werden.")),"image/jpeg",0.95));
  }finally{URL.revokeObjectURL(url);}
}
type OCRWorker={terminate:()=>Promise<unknown>};
export function VehicleRegistrationScan({onApply}:{onApply:(fields:RegistrationFields)=>void}){
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState(""),[fields,setFields]=useState<RegistrationFields>({}),[applied,setApplied]=useState(false),[manual,setManual]=useState(false),[pasted,setPasted]=useState("");
  const [readCount,setReadCount]=useState<number|null>(null),[rawText,setRawText]=useState(""),[rotation,setRotation]=useState(0);
  const selectedRef=useRef<File|null>(null);
  const camera=useRef<HTMLInputElement>(null),file=useRef<HTMLInputElement>(null),run=useRef(0),workerRef=useRef<OCRWorker|null>(null);
  useEffect(()=>()=>{run.current++;void workerRef.current?.terminate().catch(()=>{});},[]);
  const showResults=(text:string,recognized=parseRegistrationText(text))=>{setFields(recognized);setApplied(false);if(!Object.keys(recognized).length)setError(text.trim()?"Text erkannt, aber keine eindeutigen Fahrzeugfelder. Bitte Bild drehen oder den erkannten Text prüfen.":"Kein lesbarer Text erkannt. Bitte den Fahrzeugschein bildfüllend und ohne Spiegelungen fotografieren oder das Bild drehen.");};
  async function scan(selected?:File,angle=0){
    if(!selected||busy)return;
    selectedRef.current=selected;setRotation(angle);setReadCount(null);setRawText("");setPasted("");setManual(false);
    const token=++run.current;setBusy(true);setError("");setFields({});setApplied(false);setProgress("Bild wird vorbereitet …");let worker:OCRWorker|null=null;
    try{
      const image=await normalizePhoto(selected,angle);
      if(token!==run.current)return;
      const {createWorker,PSM}=await import("tesseract.js");
      if(token!==run.current)return;
      const instance=await createWorker("deu",1,{workerPath:"/ocr/worker.min.js",corePath:"/ocr/core",langPath:"/ocr/lang",workerBlobURL:false,logger:m=>{if(token===run.current)setProgress(m.status==="recognizing text"?"Fahrzeugschein wird gelesen · "+Math.round(m.progress*100)+" %":"Lokale Texterkennung wird vorbereitet …");}});
      worker=instance;workerRef.current=worker;
      if(token!==run.current)return;
      await instance.setParameters({tessedit_pageseg_mode:PSM.AUTO});
      const read=async(mode:typeof PSM.AUTO|typeof PSM.SPARSE_TEXT)=>{
        await instance.setParameters({tessedit_pageseg_mode:mode});
        const r=await instance.recognize(image,{}, {text:true,blocks:true});
        const words=(r.data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
        return {text:r.data.text,fields:mergeRegistrationFields(parseRegistrationText(r.data.text),parseRegistrationLayout(words))};
      };
      const first=await read(PSM.AUTO);
      if(token!==run.current)return;
      let text=first.text,recognized=first.fields;
      if(Object.keys(recognized).length<Object.keys(registrationLabels).length){
        setProgress("Dokumentfelder werden erneut gesucht …");
        const second=await read(PSM.SPARSE_TEXT);
        if(token!==run.current)return;
        recognized=mergeRegistrationFields(first.fields,second.fields);
        if(second.text.trim().length>text.trim().length)text=second.text;
      }
      if(token===run.current){setRawText(text);setReadCount(text.split(/\s+/).filter(Boolean).length);showResults(text,recognized);}
    }catch{if(token===run.current)setError("Foto konnte nicht gelesen werden. Bitte erneut versuchen, ein JPEG/PNG wählen oder Daten manuell eingeben.");}
    finally{if(worker)await worker.terminate().catch(()=>{});if(workerRef.current===worker)workerRef.current=null;if(token===run.current){setBusy(false);setProgress("");}}
  }
  function cancel(){run.current++;void workerRef.current?.terminate().catch(()=>{});workerRef.current=null;setBusy(false);setProgress("");}
  const keys=(Object.keys(fields) as RegistrationKey[]).filter(key=>fields[key]);
  return <section className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
    <div className="flex items-center gap-2"><ScanLine size={21} className="text-signal"/><h3 className="font-black">Fahrzeugschein scannen</h3></div>
    <p className="mt-1 text-sm text-steel">Zulassungsbescheinigung Teil I gerade und scharf fotografieren. Die Texterkennung erfolgt auf diesem Gerät. Nur bestätigte Fahrzeugdaten werden gespeichert.</p>
    <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void scan(f);}}/>
    <input ref={file} hidden type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void scan(f);}}/>
    {busy?<div className="mt-3 flex flex-wrap items-center gap-2"><p role="status" className="text-sm font-bold">{progress}</p><button type="button" className="fek-action secondary" onClick={cancel}><X size={15}/> Abbrechen</button></div>:<div className="mt-3 grid grid-cols-2 gap-2"><button type="button" className="fek-action primary" onClick={()=>camera.current?.click()}><Camera size={17}/> Foto aufnehmen</button><button type="button" className="fek-action secondary" onClick={()=>file.current?.click()}><FileImage size={17}/> Bild wählen</button></div>}
    {!busy&&selectedRef.current&&<div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className="fek-action secondary" onClick={()=>void scan(selectedRef.current??undefined,(rotation+90)%360)}>Bild drehen & erneut lesen</button>{readCount!==null&&<span className="text-xs text-steel">{readCount} Wörter erkannt · {keys.length} Fahrzeugfelder</span>}</div>}
    {!busy&&<button type="button" className="mt-3 text-xs font-bold underline" onClick={()=>setManual(!manual)}>Alternativ: erkannten Text einfügen</button>}
    {manual&&!busy&&<div className="mt-2 grid gap-2"><textarea aria-label="Erkannter Fahrzeugschein-Text" maxLength={10000} rows={4} value={pasted} onChange={e=>setPasted(e.target.value)} className="fek-edit-input" placeholder="Text aus iPhone Live Text einfügen (z. B. D.1, D.3, E, 2.1 …)"/><button type="button" className="fek-action secondary" disabled={!pasted.trim()} onClick={()=>{setError("");showResults(pasted);setPasted("");}}>Text auswerten</button></div>}
    {!busy&&rawText&&<details className="mt-3 text-xs"><summary className="cursor-pointer font-bold">Erkannten Text ansehen</summary><p className="my-2 text-steel">Nur auf diesem Gerät. Nicht weitergeben – der Text kann personenbezogene Daten enthalten.</p><pre className="max-h-40 overflow-auto whitespace-pre-wrap break-all rounded border p-2">{rawText}</pre><button type="button" className="mt-2 font-bold underline" onClick={()=>{setPasted(rawText);setManual(true);}}>Text korrigieren</button></details>}
    {error&&<p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
    {keys.length>0&&!busy&&<div className="mt-4 rounded-md border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
      <strong className="block">Erkannte Fahrzeugdaten · bitte prüfen</strong>
      <p className="mt-1 text-xs text-steel">Unklare Felder bleiben leer. Übernehmen ersetzt die unten vorhandenen Werte nur für die angezeigten Felder. Änderungen werden erst mit Speichern gespeichert.</p>
      <dl className="mt-3 grid grid-cols-2 gap-2">{keys.map(key=><div key={key} className="min-w-0"><dt className="text-xs text-steel">{registrationLabels[key]}</dt><dd className="break-all font-bold text-sm">{fields[key]}</dd></div>)}</dl>
      <button type="button" className="fek-action primary mt-3 w-full" onClick={()=>{onApply(fields);setApplied(true);}}><Check size={17}/> {applied?"Übernommen – unten prüfen":"Geprüfte Daten übernehmen"}</button>
    </div>}
  </section>;
}

