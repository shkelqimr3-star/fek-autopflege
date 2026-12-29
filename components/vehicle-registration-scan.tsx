"use client";
import {useEffect,useRef,useState} from "react";
import {Camera,FileImage,Check,ScanLine,X} from "lucide-react";
import {parseRegistrationText,parseRegistrationLayout,parseSelectedRegistrationField,mergeRegistrationFields,registrationLabels,type RegistrationFields,type RegistrationKey} from "@/lib/vehicle-registration";

type CropRect={x:number;y:number;w:number;h:number};
async function preparePhoto(file:File,rotation=0,crop?:CropRect,enhance=false):Promise<Blob>{
  if(file.size>20*1024*1024)throw Error("Bitte ein Bild mit maximal 20 MB auswählen.");
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    await new Promise<void>((resolve,reject)=>{img.onload=()=>resolve();img.onerror=()=>reject(Error("Bild konnte nicht geöffnet werden."));img.src=url;});
    if(!img.naturalWidth||!img.naturalHeight)throw Error("Bild ist ungültig.");
    // First keep more detail than the old 2400px full-photo limit. Bound memory.
    const scale=Math.min(1,3600/Math.max(img.naturalWidth,img.naturalHeight));
    const width=Math.max(1,Math.round(img.naturalWidth*scale)),height=Math.max(1,Math.round(img.naturalHeight*scale));
    const base=document.createElement("canvas");base.width=rotation%180?height:width;base.height=rotation%180?width:height;
    const ctx=base.getContext("2d");if(!ctx)throw Error("Bildverarbeitung wird nicht unterstützt.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,base.width,base.height);ctx.translate(base.width/2,base.height/2);ctx.rotate(rotation*Math.PI/180);ctx.drawImage(img,-width/2,-height/2,width,height);
    let rect=crop??{x:0,y:0,w:1,h:1};
    if(enhance&&!crop){
      // A light paper/card against a dark background: estimate robust bounding
      // rectangle, but never crop unless there is a large central bright area.
      const sample=document.createElement("canvas");sample.width=180;sample.height=Math.max(1,Math.round(180*base.height/base.width));
      const sc=sample.getContext("2d");if(sc){
        sc.drawImage(base,0,0,sample.width,sample.height);const data=sc.getImageData(0,0,sample.width,sample.height).data;
        const xCounts=new Array<number>(sample.width).fill(0),yCounts=new Array<number>(sample.height).fill(0);
        for(let y=0;y<sample.height;y++)for(let x=0;x<sample.width;x++){const i=4*(y*sample.width+x);if(Math.min(data[i],data[i+1],data[i+2])>115&&(data[i]+data[i+1]+data[i+2])/3>155){xCounts[x]++;yCounts[y]++;}}
        const xs=xCounts.map((v,i)=>v>sample.height*.35?i:-1).filter(i=>i>=0),ys=yCounts.map((v,i)=>v>sample.width*.35?i:-1).filter(i=>i>=0);
        if(xs.length>sample.width*.4&&ys.length>sample.height*.35){
          const x=Math.max(0,(xs[0]-5)/sample.width),y=Math.max(0,(ys[0]-5)/sample.height),right=Math.min(1,(xs[xs.length-1]+6)/sample.width),bottom=Math.min(1,(ys[ys.length-1]+6)/sample.height);
          if(right-x>.45&&bottom-y>.4)rect={x,y,w:right-x,h:bottom-y};
        }
      }
    }
    const sw=base.width*rect.w,sh=base.height*rect.h;
    const target=enhance?Math.min(3,3000/Math.max(sw,sh)):Math.min(1,2600/Math.max(sw,sh));
    const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(sw*target));canvas.height=Math.max(1,Math.round(sh*target));
    const out=canvas.getContext("2d");if(!out)throw Error("Bildverarbeitung wird nicht unterstützt.");
    out.imageSmoothingQuality="high";out.drawImage(base,rect.x*base.width,rect.y*base.height,sw,sh,0,0,canvas.width,canvas.height);
    if(enhance){
      // Contrast-stretch luminance using percentiles, not hard thresholding.
      const pixels=out.getImageData(0,0,canvas.width,canvas.height),d=pixels.data,hist=new Array<number>(256).fill(0);
      for(let i=0;i<d.length;i+=4){const g=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);hist[g]++;}
      let lo=0,hi=255,count=0;const limit=canvas.width*canvas.height*.025;
      while(lo<254&&(count+=hist[lo])<limit)lo++;
      count=0;while(hi>lo+1&&(count+=hist[hi])<limit)hi--;
      if(hi-lo<35){lo=0;hi=255;}
      for(let i=0;i<d.length;i+=4){const g=Math.round(.299*d[i]+.587*d[i+1]+.114*d[i+2]);const v=Math.max(0,Math.min(255,Math.round((g-lo)*255/(hi-lo))));d[i]=d[i+1]=d[i+2]=v;}
      out.putImageData(pixels,0,0);
    }
    base.width=base.height=1;
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Bild konnte nicht vorbereitet werden.")),"image/png"));
  }finally{URL.revokeObjectURL(url);}
}
type OCRWorker={terminate:()=>Promise<unknown>};
export function VehicleRegistrationScan({onApply}:{onApply:(fields:RegistrationFields)=>void}){
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState(""),[fields,setFields]=useState<RegistrationFields>({}),[applied,setApplied]=useState(false),[manual,setManual]=useState(false),[pasted,setPasted]=useState("");
  const [readCount,setReadCount]=useState<number|null>(null),[rawText,setRawText]=useState(""),[rotation,setRotation]=useState(0);
  const selectedRef=useRef<File|null>(null);
  const [preview,setPreview]=useState(""),[crop,setCrop]=useState<CropRect|null>(null),[cropField,setCropField]=useState<RegistrationKey|"all">("all");
  const anchor=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  async function openCrop(){
    if(!selectedRef.current)return;
    try{const img=await preparePhoto(selectedRef.current,rotation);setPreview(URL.createObjectURL(img));setCrop(null);setCropField("all");}catch{setError("Bildausschnitt konnte nicht vorbereitet werden.");}
  }
  const camera=useRef<HTMLInputElement>(null),file=useRef<HTMLInputElement>(null),run=useRef(0),workerRef=useRef<OCRWorker|null>(null);
  useEffect(()=>()=>{run.current++;void workerRef.current?.terminate().catch(()=>{});},[]);
  const showResults=(text:string,recognized=parseRegistrationText(text))=>{setFields(recognized);setApplied(false);if(!Object.keys(recognized).length)setError(text.trim()?"Text erkannt, aber keine eindeutigen Fahrzeugfelder. Bitte Bild drehen oder den erkannten Text prüfen.":"Kein lesbarer Text erkannt. Bitte den Fahrzeugschein bildfüllend und ohne Spiegelungen fotografieren oder das Bild drehen.");};
  async function scan(selected?:File,angle=0,region?:CropRect,field:RegistrationKey|"all"="all"){
    if(!selected||busy)return;
    const previous=region?fields:{};selectedRef.current=selected;setRotation(angle);setPreview("");setCrop(null);setReadCount(null);setRawText("");setPasted("");setManual(false);
    const token=++run.current;setBusy(true);setError("");setFields(previous);setApplied(false);setProgress("Bild wird vorbereitet …");let worker:OCRWorker|null=null;
    try{
      const image=await preparePhoto(selected,angle,region,!!region);
      if(token!==run.current)return;
      const {createWorker,PSM}=await import("tesseract.js");
      if(token!==run.current)return;
      const instance=await createWorker("deu",1,{workerPath:"/ocr/worker.min.js",corePath:"/ocr/core",langPath:"/ocr/lang",workerBlobURL:false,logger:m=>{if(token===run.current)setProgress(m.status==="recognizing text"?"Fahrzeugschein wird gelesen · "+Math.round(m.progress*100)+" %":"Lokale Texterkennung wird vorbereitet …");}});
      worker=instance;workerRef.current=worker;
      if(token!==run.current)return;
      await instance.setParameters({tessedit_pageseg_mode:PSM.AUTO});
      const read=async(mode:typeof PSM.AUTO|typeof PSM.SPARSE_TEXT|typeof PSM.SINGLE_LINE,input=image)=>{
        await instance.setParameters({tessedit_pageseg_mode:mode});
        const r=await instance.recognize(input,{}, {text:true,blocks:true});
        const words=(r.data.blocks??[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(l=>l.words)));
        return {text:r.data.text,fields:field!=="all"?(r.data.confidence>=55?parseSelectedRegistrationField(field,r.data.text):{}):mergeRegistrationFields(parseRegistrationText(r.data.text),parseRegistrationLayout(words))};
      };
      const first=await read(field==="all"?PSM.AUTO:PSM.SINGLE_LINE);
      if(token!==run.current)return;
      let text=first.text,recognized=first.fields;
      if(field==="all"&&Object.keys(recognized).length<Object.keys(registrationLabels).length){
        setProgress("Dokumentfelder werden erneut gesucht …");
        try{const improved=await preparePhoto(selected,angle,region,true);
        const second=await read(PSM.SPARSE_TEXT,improved);
        if(token!==run.current)return;
        recognized=mergeRegistrationFields(first.fields,second.fields);
        if(second.text.trim().length>text.trim().length)text=second.text;}catch{/* Preserve the first pass on memory or decoding failure. */}
      }
      if(token===run.current){setRawText(text);setReadCount(text.split(/\s+/).filter(Boolean).length);showResults(text,{...previous,...recognized});if(!Object.keys(recognized).length&&region)setError("Im Ausschnitt kein eindeutiger Wert erkannt. Bitte enger auswählen oder aus der Nähe neu fotografieren.");}
    }catch{if(token===run.current)setError("Foto konnte nicht gelesen werden. Bitte erneut versuchen, ein JPEG/PNG wählen oder Daten manuell eingeben.");}
    finally{if(worker)await worker.terminate().catch(()=>{});if(workerRef.current===worker)workerRef.current=null;if(token===run.current){setBusy(false);setProgress("");}}
  }
  function cancel(){run.current++;void workerRef.current?.terminate().catch(()=>{});workerRef.current=null;setBusy(false);setProgress("");}
  const keys=(Object.keys(fields) as RegistrationKey[]).filter(key=>fields[key]);
  return <section className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/5">
    <div className="flex items-center gap-2"><ScanLine size={21} className="text-signal"/><h3 className="font-black">Fahrzeugschein scannen</h3></div>
    <p className="mt-1 text-sm text-steel">Fahrzeugschein flach auflegen, quer und bildfüllend fotografieren. Bei kleinen Feldcodes den Bereich mit FIN, HSN, TSN und Fahrzeugdaten aus der Nähe aufnehmen. Die Texterkennung erfolgt auf diesem Gerät. Nur bestätigte Fahrzeugdaten werden gespeichert.</p>
    <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void scan(f);}}/>
    <input ref={file} hidden type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];e.target.value="";void scan(f);}}/>
    {busy?<div className="mt-3 flex flex-wrap items-center gap-2"><p role="status" className="text-sm font-bold">{progress}</p><button type="button" className="fek-action secondary" onClick={cancel}><X size={15}/> Abbrechen</button></div>:<div className="mt-3 grid grid-cols-2 gap-2"><button type="button" className="fek-action primary" onClick={()=>camera.current?.click()}><Camera size={17}/> Foto aufnehmen</button><button type="button" className="fek-action secondary" onClick={()=>file.current?.click()}><FileImage size={17}/> Bild wählen</button></div>}
    {!busy&&selectedRef.current&&<div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" className="fek-action secondary" onClick={()=>void scan(selectedRef.current??undefined,(rotation+90)%360)}>90° nach rechts drehen</button><button type="button" className="fek-action secondary" onClick={()=>void scan(selectedRef.current??undefined,(rotation+270)%360)}>90° nach links drehen</button><button type="button" className="fek-action secondary" onClick={()=>void openCrop()}>Bildausschnitt wählen</button>{readCount!==null&&<span className="text-xs text-steel">{readCount} Wörter erkannt · {keys.length} Fahrzeugfelder</span>}</div>}
    {!busy&&preview&&<div className="mt-3 rounded border border-slate-200 p-2">
      <p className="mb-2 text-xs text-steel">Mit dem Finger ein Rechteck um die Fahrzeugdaten oder einen einzelnen Wert ziehen. Eigentümerdaten aussparen.</p>
      <div className="relative select-none overflow-hidden" style={{touchAction:"none"}} onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();const x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height));anchor.current={x,y};setCrop({x,y,w:0,h:0});e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!anchor.current)return;const r=e.currentTarget.getBoundingClientRect(),x=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width)),y=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height)),a=anchor.current;setCrop({x:Math.min(x,a.x),y:Math.min(y,a.y),w:Math.abs(x-a.x),h:Math.abs(y-a.y)});}} onPointerUp={()=>{anchor.current=null;}} onPointerCancel={()=>{anchor.current=null;}}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview} alt="Lokale Vorschau des Fahrzeugscheins" draggable={false} className="block h-auto w-full"/>
        {crop&&<div className="pointer-events-none absolute border-2 border-red-500 bg-red-500/10" style={{left:crop.x*100+"%",top:crop.y*100+"%",width:crop.w*100+"%",height:crop.h*100+"%"}}/>}
      </div>
      <label className="mt-2 block text-xs font-bold">Was enthält der Ausschnitt?<select className="fek-edit-input mt-1 w-full" value={cropField} onChange={e=>setCropField(e.target.value as RegistrationKey|"all")}><option value="all">Mehrere Fahrzeugfelder</option>{(Object.keys(registrationLabels) as RegistrationKey[]).map(k=><option key={k} value={k}>{registrationLabels[k]}</option>)}</select></label>
      <button type="button" className="fek-action primary mt-2 w-full" disabled={!crop||crop.w<.025||crop.h<.015} onClick={()=>{if(crop&&selectedRef.current)void scan(selectedRef.current,rotation,crop,cropField);}}>Ausschnitt lesen</button>
      <button type="button" className="mt-2 text-xs underline" onClick={()=>setPreview("")}>Vorschau schließen</button>
    </div>}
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

