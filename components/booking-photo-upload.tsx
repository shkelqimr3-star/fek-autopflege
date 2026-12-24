"use client";
import { useRef, useState } from "react";
import { Camera, X, ImagePlus } from "lucide-react";
import { MAX_BOOKING_PHOTOS, MAX_BOOKING_PHOTO_BYTES, MAX_BOOKING_PHOTO_DIMENSION } from "@/lib/booking-photos";
import styles from "@/app/booking/service-picker.module.css";

async function compress(file:File):Promise<string>{
  if(file.size>15_000_000||file.size===0)throw Error("Bitte ein Bild unter 15 MB auswählen.");
  // A file is decoded by the browser and re-encoded to JPEG; no original
  // document, filename, EXIF or location metadata is submitted.
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>60_000_000)throw Error("Bild ist zu groß.");
    const canvas=document.createElement("canvas");
    for(const max of [MAX_BOOKING_PHOTO_DIMENSION,1200,900,650]){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext("2d");if(!ctx)throw Error("Bildverarbeitung nicht verfügbar.");
      ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      for(const q of [.8,.65,.5]){
        const data=canvas.toDataURL("image/jpeg",q);
        if(data.startsWith("data:image/jpeg;base64,")&&data.length<=Math.floor(MAX_BOOKING_PHOTO_BYTES/3)*4+23)return data;
      }
    }
    throw Error("Foto konnte nicht ausreichend komprimiert werden.");
  }finally{URL.revokeObjectURL(url);}
}

export function BookingPhotoUpload({photos,onChange,busy,onProcessing}:{photos:string[];onChange:(photos:string[])=>void;busy:boolean;onProcessing:(value:boolean)=>void}){
  const [processing,setProcessing]=useState(false),[error,setError]=useState("");
  const input=useRef<HTMLInputElement>(null),processingRef=useRef(false);
  async function add(files:FileList|null){
    if(!files||!files.length||processingRef.current)return;
    const selected=Array.from(files);
    if(selected.length+photos.length>MAX_BOOKING_PHOTOS){setError("Maximal drei Fotos pro Anfrage.");return;}
    processingRef.current=true;setProcessing(true);onProcessing(true);setError("");
    try{const next=[...photos];for(const file of selected){if(!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type)&&!(/\.(jpe?g|png|webp|heic|heif|avif)$/i.test(file.name)&&!file.type))throw Error("Bitte ein Fahrzeugfoto auswählen (JPG, PNG, WebP oder HEIC).");next.push(await compress(file));}onChange(next);}
    catch(e){setError(e instanceof Error&&e.message&&!e.message.includes("decode")?e.message:"Foto konnte nicht geöffnet werden. Bitte JPG oder PNG verwenden.");}
    finally{processingRef.current=false;setProcessing(false);onProcessing(false);}
  }
  return <section className={styles.upload} aria-label="Fahrzeugfotos">
    <div className={styles.uploadHeading}><Camera size={22} aria-hidden="true"/><div><h3>Fahrzeugfotos (optional)</h3><p>Bis zu 3 Fotos der betroffenen Stelle. Bitte keine Personen, Ausweise oder Dokumente fotografieren.</p></div></div>
    {!!photos.length&&<div className={styles.photoPreview}>{photos.map((photo,i)=><div key={i}><img src={photo} alt={`Fahrzeugfoto ${i+1}`}/><button type="button" disabled={processing||busy} onClick={()=>onChange(photos.filter((_,idx)=>idx!==i))} aria-label={`Foto ${i+1} entfernen`}><X size={17}/></button></div>)}</div>}
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif" multiple hidden onChange={event=>{const files=event.target.files;void add(files);event.target.value="";}}/>
    <button className={styles.uploadButton} type="button" disabled={busy||processing||photos.length>=MAX_BOOKING_PHOTOS} onClick={()=>input.current?.click()}><ImagePlus size={19}/>{processing?"Fotos werden vorbereitet…":`Fotos hinzufügen (${photos.length}/3)`}</button>
    {error&&<p role="alert" className={styles.photoError}>{error}</p>}
    <small>Fotos werden verkleinert und erst mit Ihrer Anfrage gesendet.</small>
  </section>;
}
