const fs=require("node:fs");const path=require("node:path");
const root=path.join(__dirname,".."),target=path.join(root,"public","ocr");
const source=(...p)=>path.join(root,"node_modules",...p);
for(const dir of [target,path.join(target,"core"),path.join(target,"lang")])fs.mkdirSync(dir,{recursive:true});
fs.copyFileSync(source("tesseract.js","dist","worker.min.js"),path.join(target,"worker.min.js"));
for(const name of fs.readdirSync(source("tesseract.js-core")))if(/^tesseract-core.*\.wasm(?:\.js)?$/.test(name))fs.copyFileSync(source("tesseract.js-core",name),path.join(target,"core",name));
fs.copyFileSync(source("@tesseract.js-data","deu","4.0.0_best_int","deu.traineddata.gz"),path.join(target,"lang","deu.traineddata.gz"));
console.log("Prepared local German OCR worker, core and language assets.");
