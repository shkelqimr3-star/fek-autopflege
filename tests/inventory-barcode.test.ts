import test from "node:test";
import assert from "node:assert/strict";
import { resolveInventoryCode } from "../lib/inventory-barcode";
const parts = [{sku:"0123456789012"},{sku:"Bosch-001"},{sku:"ITF-123"}];
test("EAN preserves leading zeros and trims only surrounding whitespace",()=>{
 assert.equal(resolveInventoryCode(parts," 0123456789012 ").status,"found");
 assert.equal(resolveInventoryCode(parts,"123456789012").status,"missing");
});
test("manual and camera lookup use exact or unique case-insensitive matches",()=>{
 const exact=resolveInventoryCode(parts,"Bosch-001"); assert.equal(exact.status,"found");
 const unique=resolveInventoryCode(parts,"bosch-001"); assert.equal(unique.status,"found");
 assert.equal(resolveInventoryCode([{sku:"AB"},{sku:"ab"}],"aB").status,"ambiguous");
});
test("unknown code is retained for explicit new article creation",()=>{
 assert.deepEqual(resolveInventoryCode(parts,"4006381333931"),{status:"missing",code:"4006381333931"});
});
test("empty, oversized, URL and control-character payloads are rejected",()=>{
 for(const data of ["", "A".repeat(129),"https://example.com","AB\nCD"]){
 assert.equal(resolveInventoryCode(parts,data).status,"invalid");
 }
});

import { BarcodeFormat, BinaryBitmap, DecodeHintType, HybridBinarizer, MultiFormatReader, QRCodeWriter, RGBLuminanceSource } from "@zxing/library";

function decodePixels(pixels: Uint8ClampedArray, width: number, height: number, format: BarcodeFormat) {
 const reader = new MultiFormatReader();
 const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS,[format]]]);
 return reader.decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(pixels,width,height))),hints).getText();
}
test("decoder reads a synthetic EAN-13 product label",()=>{
 const l=["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
 const g=l.map(s=>s.split("").reverse().map(c=>c==="0"?"1":"0").join(""));
 const r=l.map(s=>s.split("").map(c=>c==="0"?"1":"0").join(""));
 const value="4006381333931";
 const parity="LGLLGG"; // EAN-13 first digit 4
 const bits="0".repeat(12)+"101"+value.slice(1,7).split("").map((d,i)=>(parity[i]==="L"?l:g)[Number(d)]).join("")+"01010"+value.slice(7).split("").map(d=>r[Number(d)]).join("")+"101"+"0".repeat(12);
 const width=bits.length*4,height=120,pixels=new Uint8ClampedArray(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels[y*width+x]=bits[Math.floor(x/4)]==="1"?0:255;
 assert.equal(decodePixels(pixels,width,height,BarcodeFormat.EAN_13),value);
});
test("decoder reads a synthetic QR article label",()=>{
 const value="TEST-PART-0001",matrix=new QRCodeWriter().encode(value,BarcodeFormat.QR_CODE,200,200,new Map());
 const width=matrix.getWidth(),height=matrix.getHeight(),pixels=new Uint8ClampedArray(width*height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels[y*width+x]=matrix.get(x,y)?0:255;
 assert.equal(decodePixels(pixels,width,height,BarcodeFormat.QR_CODE),value);
});
