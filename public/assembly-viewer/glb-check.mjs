export const MAX_BYTES = 60 * 1024 * 1024;
export function inspectGLB(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 20 || buffer.byteLength > MAX_BYTES) throw Error("GLB-Datei zu groß oder ungültig (max. 60 MB).");
  const v = new DataView(buffer);
  if (v.getUint32(0,true)!==0x46546c67 || v.getUint32(4,true)!==2 || v.getUint32(8,true)!==buffer.byteLength || v.getUint32(16,true)!==0x4e4f534a) throw Error("Nur eigenständige glTF 2.0 GLB-Dateien werden unterstützt.");
  const length=v.getUint32(12,true);
  if(length>8*1024*1024 || length+20>buffer.byteLength) throw Error("Ungültiger GLB-Aufbau.");
  const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
  if(json.asset?.version!=="2.0" || !Array.isArray(json.nodes) || !Array.isArray(json.meshes) || !json.nodes.length || !json.meshes.length) throw Error("Keine 3D-Baugruppe in der Datei.");
  if(json.skins?.length) throw Error("Animierte Skin-Modelle werden nicht als statische Baugruppe unterstützt.");
  if(json.nodes.length>10000 || json.meshes.length>10000 || (json.images?.length??0)>100) throw Error("Dieses Modell ist für den mobilen Viewer zu komplex.");
  if((json.buffers??[]).some(b=>b.uri!==undefined) || (json.images??[]).some(i=>i.uri!==undefined || i.bufferView===undefined)) throw Error("Externe Dateien und URLs sind nicht erlaubt. Bitte als eigenständige GLB exportieren.");
  if((json.extensionsRequired??[]).some(e=>!["KHR_materials_unlit","KHR_texture_transform","KHR_mesh_quantization","KHR_materials_clearcoat","KHR_materials_ior","KHR_materials_sheen","KHR_materials_specular","KHR_materials_emissive_strength","KHR_materials_transmission","KHR_materials_volume"].includes(e))) throw Error("Nicht unterstützte GLB-Erweiterung. Bitte ohne Draco/Meshopt/KTX2 exportieren.");
  if((json.accessors??[]).reduce((n,a)=>n+(Number.isSafeInteger(a.count)&&a.count>=0?a.count:Infinity),0)>12000000) throw Error("Zu viele Geometriedaten für den mobilen Viewer.");
  const nodes=json.nodes; const visiting=new Set(),done=new Set();
  function walk(i,depth){if(!Number.isInteger(i)||i<0||i>=nodes.length||depth>100||visiting.has(i))throw Error("Ungültige Modellhierarchie.");if(done.has(i))return;visiting.add(i);for(const n of nodes[i].children??[])walk(n,depth+1);visiting.delete(i);done.add(i);}
  for(let i=0;i<nodes.length;i++)walk(i,0);
  return json;
}
