import publicData from "../data/vehicle-catalogue-public.json";
import eeaData from "../data/vehicle-catalogue-eea.json";
import {matchesCatalogue,uniqueCatalogue,type CatalogueEntry,type CatalogueQuery} from "./vehicle-catalogue";
// Read-only, bundled snapshots: no database writes or external calls for model search.
const publicRows=publicData as CatalogueEntry[];
const eeaRows=eeaData as CatalogueEntry[];
export const sharedCatalogueCount=publicRows.length+eeaRows.length;
export function searchSharedCatalogue(query:CatalogueQuery):CatalogueEntry[]{
 // None of these sources provides an individual VIN/HSN/TSN mapping.
 if(query.prefix||query.hsn||query.tsn)return [];
 const rows=[...eeaRows,...publicRows.filter(e=>e.source==="cardata.wiki"),...publicRows.filter(e=>e.source==="autoseeker.eu")];
 return uniqueCatalogue(rows.filter(e=>matchesCatalogue(e,query)));
}
