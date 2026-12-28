import test from "node:test";
import assert from "node:assert/strict";
import {inspectGLB} from "../public/assembly-viewer/glb-check.mjs";
const base={asset:{version:"2.0"},nodes:[{name:"A",mesh:0},{name:"B",mesh:1}],meshes:[{},{}]};
function glb(json){const data=Buffer.from(JSON.stringify(json));const n=Math.ceil(data.length/4)*4;const b=Buffer.alloc(20+n,32);b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(n,12);b.writeUInt32LE(0x4e4f534a,16);data.copy(b,20);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}
test("keeps supplied node labels",()=>assert.deepEqual(inspectGLB(glb(base)).nodes.map(x=>x.name),["A","B"]));
test("blocks external buffers",()=>assert.throws(()=>inspectGLB(glb({...base,buffers:[{uri:"https://example.com/model.bin"}]})),/Externe/));
test("blocks external images",()=>assert.throws(()=>inspectGLB(glb({...base,images:[{uri:"/api/data"}]})),/Externe/));
test("blocks unsupported compressed files",()=>assert.throws(()=>inspectGLB(glb({...base,extensionsRequired:["KHR_draco_mesh_compression"]})),/Erweiterung/));
test("blocks cycles",()=>assert.throws(()=>inspectGLB(glb({...base,nodes:[{children:[1]},{children:[0]}]})),/hierarchie/i));
test("blocks massive accessor",()=>assert.throws(()=>inspectGLB(glb({...base,accessors:[{count:12000001}]})),/Geometriedaten/));
test("blocks invalid magic",()=>assert.throws(()=>inspectGLB(new ArrayBuffer(25)),/GLB/));
test("blocks skin assemblies",()=>assert.throws(()=>inspectGLB(glb({...base,skins:[{}]})),/Skin/));
