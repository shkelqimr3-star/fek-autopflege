import {readFileSync,writeFileSync,renameSync} from "node:fs";
import {resolve} from "node:path";
import {parseEeaCsv,uniqueCatalogue,type CatalogueEntry} from "../lib/vehicle-catalogue";
// Run only with authorised public EEA passenger-car CSV exports; never upload customer data.
// Shared snapshot is checked into the repository and deployed normally, not written to the live DB.
const paths=process.argv.slice(2);
if(!paths.length)throw Error("Usage: npx tsx scripts/import-eea-catalogue.ts <export.csv> [export2.csv...]");
let result:CatalogueEntry[]=[];
for(const path of paths){
 const buffer=readFileSync(path);if(buffer.byteLength>20_000_000)throw Error("Each filtered EEA CSV must be <= 20 MB.");
 result=uniqueCatalogue([...result,...parseEeaCsv(buffer.toString("utf8"))]);
 if(result.length>50_000)throw Error("Shared snapshot limit: 50,000 unique variants. Filter the exports.");
}
const output=resolve("data/vehicle-catalogue-eea.json");
writeFileSync(output+".tmp",JSON.stringify(result)+"\n","utf8");
renameSync(output+".tmp",output);
console.log("Prepared "+result.length+" distinct technical variants. Review and commit the snapshot; live database unchanged.");
