export const MAX_PHOTOS_PER_PHASE=5;
export const MAX_PHOTO_BYTES=500_000;
export const MAX_SIGNATURE_BYTES=120_000;
export const ACCEPTANCE_STATEMENT="Ich bestätige die oben dokumentierten Angaben und den erfassten Fahrzeugzustand bei Annahme. Dies ist keine Freigabe zusätzlicher kostenpflichtiger Arbeiten.";
export type PhotoPhase="BEFORE"|"AFTER";
export type DocumentationRole="ADMIN"|"MECHANIC"|"RECEPTION";
export function documentationPermissions(role:DocumentationRole,status:string,invoiced:boolean,signed:boolean){
  const before = !invoiced && !signed && ["GEPLANT","ANGENOMMEN","DIAGNOSE_LAEUFT"].includes(status);
  const after = !invoiced && role!=="RECEPTION" && ["IN_ARBEIT","FERTIG"].includes(status);
  return { before, after, sign:before&&role!=="MECHANIC", viewSignature:role!=="MECHANIC", viewAfter:role!=="RECEPTION" };
}
