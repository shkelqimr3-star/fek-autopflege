/** Optional catalogue identifiers; the internal SKU stays independent. */
export type PartCatalogFields = {
  ean?: string | null;
  oeNumber?: string | null;
  manufacturerNumber?: string | null;
  manufacturer?: string | null;
};
export const partCatalogueLabels = {
  ean: "EAN / GTIN",
  oeNumber: "OE-Nummer",
  manufacturerNumber: "Hersteller-Artikelnummer",
  manufacturer: "Hersteller"
} as const;

/** GS1 GTIN-8/12/13/14 checksum. Store text so leading zeroes survive. */
export function validGtin(value: string) {
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(value)) return false;
  const sum = value.slice(0,-1).split("").reverse().reduce((s,c,i)=>s+Number(c)*(i%2===0?3:1),0);
  return (10-sum%10)%10 === Number(value.charAt(value.length-1));
}
export function normalizePartCatalogue(values: Record<string, unknown>) {
  const result: Partial<Record<keyof PartCatalogFields, string | null>> = {};
  for (const [key,label] of Object.entries(partCatalogueLabels) as [keyof PartCatalogFields,string][]) {
    if (values[key] === undefined) continue;
    if (values[key] !== null && typeof values[key] !== "string") throw new Error(label+" ist ungültig.");
    const value = String(values[key] ?? "").trim();
    if (value.length > 128 || Array.from(value).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)) throw new Error(label+" ist ungültig.");
    if (key==="ean" && value && !validGtin(value)) throw new Error("EAN / GTIN: Bitte 8, 12, 13 oder 14 Ziffern mit gültiger Prüfziffer eingeben.");
    result[key]=value || null;
  }
  return result;
}
export function partSearchText(part: PartCatalogFields & {name:string;sku:string}) {
  return [part.name,part.sku,part.ean,part.oeNumber,part.manufacturerNumber,part.manufacturer].filter(Boolean).join(" ").toLowerCase();
}
export function partIdentifiers(part: PartCatalogFields & {sku:string}) {
  return [part.sku,part.ean,part.oeNumber,part.manufacturerNumber].filter((value):value is string=>typeof value==="string"&&value.length>0);
}
