import * as T from "./three.module.min.js";
import {OrbitControls} from "./OrbitControls.js";
import {GLTFLoader} from "./GLTFLoader.js";
import {inspectGLB} from "./glb-check.mjs";
export async function createAssemblyViewer(host, buffer, onSelect) {
  inspectGLB(buffer);
  const manager=new T.LoadingManager(); manager.setURLModifier(url=>{if(!url.startsWith("blob:"))throw Error("Externe Modellressource blockiert.");return url;});
  const loader = new GLTFLoader(manager);
  const gltf=await loader.parseAsync(buffer,"");
  const model=gltf.scene;
  const scene=new T.Scene(); scene.background=new T.Color(0x151d27);
  scene.add(model);scene.add(new T.HemisphereLight(0xe4f0ff,0x555555,3));
  const light=new T.DirectionalLight(0xffffff,3); light.position.set(6,9,5);scene.add(light);
  const fill=new T.DirectionalLight(0xb5cfff,1.8);fill.position.set(-5,2,-4);scene.add(fill);
  const bounds=new T.Box3().setFromObject(model);
  const size=bounds.getSize(new T.Vector3()).length();const center=bounds.getCenter(new T.Vector3());
  if(!Number.isFinite(size)||size<=0)throw Error("Das Modell enthält keine sichtbare Geometrie.");
  const camera=new T.PerspectiveCamera(42,1,size/10000,size*100);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false}); renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.toneMapping=T.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
  host.appendChild(renderer.domElement);
  const control=new OrbitControls(camera,renderer.domElement);control.target.copy(center);control.minDistance=size*.015;control.maxDistance=size*8;
  camera.position.copy(center).add(new T.Vector3(1,.65,1).normalize().multiplyScalar(size*1.35));control.update();control.saveState();
  const objects=[];model.updateMatrixWorld(true);model.traverse(o=>{if(o.isMesh){objects.push({object:o,id:objects.length,label:o.name||o.parent?.name||("Geometrie "+(objects.length+1)),matrix:o.matrixWorld.clone()});}});
  // Preserve the supplied world transform exactly while making each mesh independently visible.
  // This is a static assembly viewer, not a reconstruction or animation system.
  for(const p of objects){p.object.removeFromParent();p.object.matrixAutoUpdate=false;p.object.matrix.copy(p.matrix);scene.add(p.object);}
  scene.updateMatrixWorld(true);
  if(!objects.length){control.dispose();renderer.dispose();renderer.domElement.remove();throw Error("Keine einzeln auswählbaren Geometrien erkannt.");}
  const colors=new Map();let selected=-1,disposed=false;
  function refresh(){if(!disposed)renderer.render(scene,camera);}
  function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);refresh();}
  const observer=new ResizeObserver(resize);observer.observe(host);control.addEventListener("change",refresh);resize();
  function clearSelection(){for(const [mesh,mat] of colors){for(const m of (Array.isArray(mesh.material)?mesh.material:[mesh.material]))m.dispose();mesh.material=mat;}colors.clear();}
  function select(id){clearSelection();selected=id;const item=objects[id];if(item){const mesh=item.object;colors.set(mesh,mesh.material);const clone=m=>{const c=m.clone();if(c.emissive)c.emissive.set(0xdc2626);if('emissiveIntensity' in c)c.emissiveIntensity=.9;if(c.color)c.color.lerp(new T.Color(0xff3939),.55);return c;};mesh.material=Array.isArray(mesh.material)?mesh.material.map(clone):clone(mesh.material);}refresh();}
  let down;const ray=new T.Raycaster();
  function pointerDown(e){down={x:e.clientX,y:e.clientY};}
  function pointerUp(e){if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;const r=renderer.domElement.getBoundingClientRect();ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);const hit=ray.intersectObjects(objects.filter(x=>x.object.visible).map(x=>x.object),false)[0];if(hit){const item=objects.find(x=>x.object===hit.object);if(item){select(item.id);onSelect(item.id);}}}
  renderer.domElement.addEventListener("pointerdown",pointerDown);renderer.domElement.addEventListener("pointerup",pointerUp);
  return {parts:objects.map(({id,label})=>({id,label})),select,visibility(ids){const visible=new Set(ids);for(const p of objects)p.object.visible=visible.has(p.id);refresh();},reset(){control.reset();refresh();},dispose(){disposed=true;clearSelection();observer.disconnect();control.dispose();const materials=new Set(),geometries=new Set(),textures=new Set();scene.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of [].concat(o.material||[])){materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);}});for(const t of textures)t.dispose();for(const m of materials)m.dispose();for(const g of geometries)g.dispose();renderer.dispose();renderer.domElement.remove();}};
}
