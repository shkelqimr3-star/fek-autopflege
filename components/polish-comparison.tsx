"use client";
import { useState } from "react";
import { ChevronsLeftRight } from "lucide-react";
import styles from "@/app/home.module.css";

export function PolishComparison(){
  const [position,setPosition]=useState(50);
  return <figure className={styles.comparisonFigure}>
    <div className={styles.comparisonImage}>
      <div className={styles.comparisonAfter} aria-hidden="true"/>
      <div className={styles.comparisonBefore} style={{clipPath:`inset(0 ${100-position}% 0 0)`}} aria-hidden="true"/>
      <span className={styles.beforeTag}>Vorher</span><span className={styles.afterTag}>Nachher</span>
      <span className={styles.comparisonDivider} style={{left:`${position}%`}} aria-hidden="true"><span><ChevronsLeftRight size={23}/></span></span>
      <input type="range" min={0} max={100} value={position} onChange={event=>setPosition(Number(event.target.value))} aria-label="Vorher-Nachher-Vergleich verschieben" aria-valuetext={`${position} Prozent Vorher, ${100-position} Prozent Nachher`} className={styles.comparisonRange}/>
    </div>
    <figcaption className={styles.comparisonCaption}><span>Regler verschieben, um den Unterschied zu sehen.</span><span>KI-Symbolbild · keine Kundenreferenz</span></figcaption>
  </figure>;
}
