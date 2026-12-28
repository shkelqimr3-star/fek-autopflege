"use client";
import {AssemblyExplorer} from "./assembly-explorer";
import type {Vehicle} from "@/lib/workshop-types";

// Preserve the workshop navigation contract; the explorer works solely with the imported assembly.
export function TechnicalWorkspace(_props:{vehicles:Vehicle[];initialVehicleId?:string|null;onOpenVehicle?:(id:string)=>void}){
 return <AssemblyExplorer/>;
}
