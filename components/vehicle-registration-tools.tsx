"use client";

import type { RefObject } from "react";
import { VehicleVinLookup } from "@/components/vehicle-vin-lookup";
import { VehicleRegistrationScan } from "@/components/vehicle-registration-scan";
import { applyRegistrationToForm } from "@/lib/vehicle-registration";

export function VehicleRegistrationTools({ formRef }: { formRef: RefObject<HTMLFormElement> }) {
  const apply = (values: Parameters<typeof applyRegistrationToForm>[1]) =>
    applyRegistrationToForm(formRef.current, values);
  return <>
    <VehicleVinLookup onApply={apply} />
    <details className="mb-4">
      <summary className="cursor-pointer text-sm font-bold">Alternativ: Fahrzeugschein fotografieren</summary>
      <div className="mt-2"><VehicleRegistrationScan onApply={apply} /></div>
    </details>
  </>;
}
