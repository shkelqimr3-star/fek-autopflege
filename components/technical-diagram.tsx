"use client";
import {useEffect,useRef,useState} from "react";
import {Play,Pause,Plus,Minus,RotateCcw,Layers,ArrowLeft,ArrowRight,ArrowUp,ArrowDown} from "lucide-react";
import type {TechSystem} from "@/lib/technical-library";

const W=528,H=420;
const metal="#aebdcb",stroke="#354c60",accent="#ef4444",cyan="#38bdf8",gold="#fbbf24";
type Ctx=CanvasRenderingContext2D;
function rect(c:Ctx,x:number,y:number,w:number,h:number,r:number,fill:string,outline=stroke){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();if(outline){c.strokeStyle=outline;c.lineWidth=2;c.stroke();}}
function circle(c:Ctx,x:number,y:number,r:number,fill:string,outline=stroke){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();c.strokeStyle=outline;c.lineWidth=2;c.stroke();}
function line(c:Ctx,pts:number[][],color:string,width=3,dash:number[]=[]){c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.lineCap="round";c.lineJoin="round";c.setLineDash(dash);c.stroke();c.setLineDash([]);}
function gear(c:Ctx,x:number,y:number,r:number,phase:number){c.save();c.translate(x,y);c.rotate(phase);c.beginPath();for(let i=0;i<64;i++){const a=i*Math.PI/32,rr=i%4<2?r:r-6;c.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}c.closePath();c.fillStyle=metal;c.fill();c.strokeStyle=stroke;c.lineWidth=2;c.stroke();circle(c,0,0,r*.69,"#62798d");circle(c,0,0,r*.22,"#142c3d");for(let i=0;i<5;i++){const a=i*2*Math.PI/5;circle(c,Math.cos(a)*r*.46,Math.sin(a)*r*.46,Math.max(3,r*.08),"#20394a");}c.restore();}
function gradient(c:Ctx,x:number,y:number,w:number,h:number){const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,"#e0e9ef");g.addColorStop(.4,"#9eafbf");g.addColorStop(1,"#4c667b");return g;}
function box(c:Ctx,x:number,y:number,w:number,h:number,color=metal){rect(c,x+8,y+8,w,h,7,"#314556");rect(c,x,y,w,h,7,color);}
function flow(c:Ctx,pts:number[][],color:string,phase:number){line(c,pts,"#4a6378",12);line(c,pts,color,4);let previous=c.lineDashOffset;c.lineDashOffset=-phase*160;line(c,pts,"#f8fafc",3,[3,17]);c.lineDashOffset=previous;}
function point(system:TechSystem,id:string,exploded:boolean){const p=system.components.find(v=>v.id===id)!;return [p.x+(exploded?(p.dx??0):0),p.y+(exploded?(p.dy??0):0)];}
function render(c:Ctx,s:TechSystem,phase:number,zoom:number,exploded:boolean,selected:string,panX=0,panY=0){
 c.clearRect(0,0,W,H);c.fillStyle="#101e2b";c.fillRect(0,0,W,H);
 c.strokeStyle="#233749";c.lineWidth=.5;for(let x=0;x<W;x+=24){c.beginPath();c.moveTo(x,0);c.lineTo(x,H);c.stroke();}for(let y=0;y<H;y+=24){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.stroke();}
 c.save();c.translate(W/2+panX,H/2+panY);c.scale(zoom,zoom);c.translate(-W/2,-H/2);
 const p=(id:string)=>point(s,id,exploded);
 const theta=phase*Math.PI*4;
 if(exploded)for(const v of s.components){line(c,[[v.x,v.y],p(v.id)],"#577589",1,[4,5]);}
 switch(s.id){
 case "engine":{
  const [ix,iy]=p("intake"),[ex,ey]=p("exhaust"),[px,py]=p("piston"),[rx,ry]=p("rod"),[cx,cy]=p("crank");
  const shift=exploded?0:Math.sin(theta-Math.PI/2)*50;const pistonY=py+shift;
  rect(c,177,142,174,155,13,"#243e50");rect(c,196,154,136,135,6,"#132a3c");
  const cycle=Math.floor(phase*4)%4;const gases=[cyan,"#a3b8c5",gold,"#ef6b6b"][cycle];
  if(!exploded){c.fillStyle=gases+"55";c.fillRect(199,156,130,Math.max(3,pistonY-156));}
  line(c,[[ix-50,iy-35],[ix,iy-35],[ix,iy+20]],cyan,10);
  line(c,[[ex,ey+20],[ex,ey-35],[ex+50,ey-35]],"#f59e0b",10);
  line(c,[[ix,iy-26],[ix,iy+10]],metal,7);line(c,[[ex,ey-26],[ex,ey+10]],metal,7);
  rect(c,ix-15,iy+8+(cycle===0&&!exploded?9:0),30,8,3,metal);
  rect(c,ex-15,ey+8+(cycle===3&&!exploded?9:0),30,8,3,metal);
  circle(c,cx,cy,29,"#6e899f");circle(c,cx,cy,12,"#192e42");
  const pinX=cx+Math.sin(theta)*16,pinY=cy-Math.cos(theta)*16;
  line(c,exploded?[[rx,ry-30],[rx,ry+30]]:[[px,pistonY+16],[pinX,pinY]],"#7d9bb2",15);
  rect(c,px-47,pistonY-17,94,34,7,"#b5c5d2");for(let a=0;a<3;a++)line(c,[[px-46,pistonY-13+6*a],[px+46,pistonY-13+6*a]],stroke,2);circle(c,px,pistonY+7,7,"#203949");
  break;}
 case "belt":case "chain":{
  const [x,y]=p("cam"),[cx,cy]=p("crank"),[tx,ty]=p("tension"),[gx,gy]=p("guide");
  const route=exploded?[[150,127],[133,174],[133,299],[167,337]]:[[264,61],[217,82],[203,125],[217,306],[239,349],[289,349],[327,311],[377,236],[376,140],[315,85],[264,61]];
  line(c,route,"#52697c",s.id==="chain"?15:22);
  line(c,route,s.id==="chain"?"#dce4ec":"#202c36",s.id==="chain"?9:15);
  c.lineDashOffset=-phase*180;line(c,route,s.id==="chain"?"#304554":"#d4c3a3",s.id==="chain"?3:4,[7,7]);c.lineDashOffset=0;
  gear(c,x,y,55,theta/2);gear(c,cx,cy,35,theta);circle(c,tx,ty,25,"#a0b0bd");circle(c,tx,ty,10,"#2b4353");circle(c,gx,gy,19,"#9fb5c6");circle(c,gx,gy,6,"#2b4353");
  break;}
 case "brake":{
  const [dx,dy]=p("disc"),[hx,hy]=p("hub"),[cx,cy]=p("caliper"),[px,py]=p("pad"),[kx,ky]=p("piston");
  circle(c,dx+8,dy+8,107,"#506d80");circle(c,dx,dy,107,"#b2c4d2");circle(c,dx,dy,90,"#718ba0");circle(c,dx,dy,59,"#b2c4d2");
  c.save();c.translate(dx,dy);c.rotate(phase*Math.PI*2);for(let i=0;i<16;i++){const a=i*Math.PI/8;circle(c,Math.cos(a)*79,Math.sin(a)*79,3,"#203b50");}c.restore();
  circle(c,hx,hy,37,"#91abbe");circle(c,hx,hy,14,"#1d354a");for(let i=0;i<5;i++){const a=i*2*Math.PI/5;circle(c,hx+Math.cos(a)*25,hy+Math.sin(a)*25,4,"#28465a");}
  box(c,cx-31,cy-45,67,140,"#e65a5d");rect(c,px-11,py-55,18,110,4,"#e8b857");rect(c,px+17,py-39,15,78,4,"#a9b5c1");circle(c,kx,ky,15,"#465e70");break;}
 case "oil":{
  const a=p("sump"),b=p("pump"),d=p("filter"),e=p("gallery"),f=p("return");flow(c,[a,[b[0],a[1]],b,d,[d[0],e[1]],e],"#fbbf24",phase);flow(c,[e,[f[0],e[1]],f,[f[0],a[1]],a],"#d99532",phase);
  box(c,a[0]-75,a[1]-24,150,48,"#465d70");rect(c,a[0]-68,a[1],136,17,5,"#db942d");circle(c,b[0],b[1],31,"#a9bbc8");gear(c,b[0]-9,b[1],13,theta);gear(c,b[0]+13,b[1],12,-theta);
  box(c,d[0]-24,d[1]-42,48,84,"#b3c0cc");for(let i=-16;i<=16;i+=8)line(c,[[d[0]+i,d[1]-32],[d[0]+i,d[1]+32]],"#657d90",2);
  box(c,e[0]-74,e[1]-31,148,62,"#8da5b8");for(let i=0;i<3;i++){circle(c,e[0]-45+i*45,e[1],17,"#d1dce5");circle(c,e[0]-45+i*45,e[1],8,"#3d576a");}break;}
 case "cooling":{
  const b=p("block"),m=p("pump"),r=p("rad"),t=p("thermostat"),a=p("tank");flow(c,[b,[b[0],t[1]],t,[r[0],t[1]],r],"#ef7670",phase);flow(c,[r,[r[0],m[1]],m,b],cyan,phase);line(c,[a,[a[0],t[1]+55]],"#6faec9",6);
  box(c,b[0]-49,b[1]-61,98,122,"#91a7b9");for(let i=-1;i<2;i++)rect(c,b[0]+i*27-10,b[1]-38,20,76,6,"#384e62");gear(c,m[0],m[1],26,theta);
  box(c,r[0]-42,r[1]-66,84,132,"#c2d0db");for(let i=-52;i<=52;i+=9)line(c,[[r[0]-32,r[1]+i],[r[0]+32,r[1]+i]],"#48677a",2);circle(c,t[0],t[1],21,"#a7c0d0");
  rect(c,a[0]-28,a[1]-23,56,46,9,"#d4e4ef");rect(c,a[0]-22,a[1],44,17,5,"#4bb7d9");break;}
 case "electrical":{
  const a=p("battery"),b=p("fuse"),d=p("load"),e=p("ground");flow(c,[a,[a[0],b[1]],b,[d[0],b[1]],d],accent,phase);flow(c,[d,[d[0],e[1]],e,[a[0],e[1]],a],cyan,phase);
  box(c,a[0]-48,a[1]-34,96,68,"#687e91");rect(c,a[0]-41,a[1]-42,82,14,4,"#bac8d4");c.fillStyle="#fff";c.font="bold 22px system-ui";c.fillText("+",a[0]-34,a[1]+7);c.fillText("−",a[0]+20,a[1]+7);
  box(c,b[0]-38,b[1]-18,76,36,"#ecad52");line(c,[[b[0]-26,b[1]],[b[0]-10,b[1]],[b[0]+10,b[1]-9],[b[0]+26,b[1]]],"#283748",4);circle(c,d[0],d[1],38,"#e3ce83");circle(c,d[0],d[1],23,"#fff2bf");for(let i=0;i<3;i++)line(c,[[e[0]-25+i*7,e[1]+i*7],[e[0]+25-i*7,e[1]+i*7]],"#c6deea",3);break;}
 }
 s.components.forEach((v,i)=>{let [x,y]=p(v.id);if(s.id==="brake"&&v.id==="disc")x-=65;if(s.id==="engine"&&v.id==="piston"&&!exploded)y+=Math.sin(theta-Math.PI/2)*50;circle(c,x,y,13,selected===v.id?"#e82736":"#102433",selected===v.id?"#fff":"#b6d2e7");c.fillStyle="#fff";c.font="bold 11px system-ui";c.textAlign="center";c.textBaseline="middle";c.fillText(String(i+1),x,y);});
 c.restore();
}
export function TechnicalDiagram({system,selected,onSelect}:{system:TechSystem;selected:string;onSelect:(id:string)=>void}){
 const ref=useRef<HTMLCanvasElement>(null),phase=useRef(0);
 const [playing,setPlaying]=useState(false),[zoom,setZoom]=useState(1),[exploded,setExploded]=useState(false),[cycle,setCycle]=useState(0),[pan,setPan]=useState({x:0,y:0});
 useEffect(()=>{const canvas=ref.current,ctx=canvas?.getContext("2d");if(!canvas||!ctx)return;let raf=0,last=0;
 const draw=(time:number)=>{if(playing&&last)phase.current=(phase.current+Math.min(time-last,100)/8000)%1;last=time;
 ctx.setTransform(2,0,0,2,0,0);render(ctx,system,phase.current,zoom,exploded,selected,pan.x,pan.y);setCycle(Math.floor(phase.current*4)%4);if(playing)raf=requestAnimationFrame(draw);};raf=requestAnimationFrame(draw);return()=>cancelAnimationFrame(raf);
 },[system,selected,zoom,exploded,playing,pan]);
 function select(e:React.MouseEvent<HTMLCanvasElement>){const rect=e.currentTarget.getBoundingClientRect();const x=((e.clientX-rect.left)*W/rect.width-W/2-pan.x)/zoom+W/2,y=((e.clientY-rect.top)*H/rect.height-H/2-pan.y)/zoom+H/2;let d=Infinity,id="";for(const v of system.components){let [px,py]=point(system,v.id,exploded);if(system.id==="brake"&&v.id==="disc")px-=65;if(system.id==="engine"&&v.id==="piston"&&!exploded)py+=Math.sin(phase.current*Math.PI*4-Math.PI/2)*50;const dd=Math.hypot(x-px,y-py);if(dd<d){d=dd;id=v.id;}}if(d<28)onSelect(id);}
 return <div className="min-w-0">
 <div className="overflow-hidden rounded-xl border border-slate-700 bg-[#101e2b]"><canvas ref={ref} width={W*2} height={H*2} onClick={select} className="block h-auto w-full max-w-full" role="img" aria-label={system.title+": schematische Ansicht; Bauteile über die Liste auswählen"}/><div className="flex items-center justify-between gap-2 border-t border-slate-700 px-3 py-2 text-xs text-slate-300"><span>{exploded?"Schematisch getrennt":"Funktionsansicht"}</span><span>{system.id==="engine"?["Ansaugen","Verdichten","Arbeiten","Ausstoßen"][cycle]:playing?"Animation aktiv":"Animation pausiert"}</span></div></div>
 <div className="mt-2 flex flex-wrap gap-2 items-center">
 <button type="button" className="fek-action secondary flex-1" aria-pressed={playing} onClick={()=>setPlaying(v=>!v)}>{playing?<Pause size={17}/>:<Play size={17}/>} {playing?"Pause":"Animation"}</button>
 <button type="button" className="fek-action secondary" aria-label="Verkleinern" disabled={zoom<=.8} onClick={()=>{setZoom(v=>Math.max(.8,+(v-.2).toFixed(1)));setPan({x:0,y:0});}}><Minus size={17}/></button><button type="button" className="fek-action secondary" aria-label="Vergrößern" disabled={zoom>=1.8} onClick={()=>setZoom(v=>Math.min(1.8,+(v+.2).toFixed(1)))}><Plus size={17}/></button>
 <button type="button" className="fek-action secondary" aria-label="Ansicht zurücksetzen" onClick={()=>{phase.current=0;setPlaying(false);setExploded(false);setZoom(1);setPan({x:0,y:0});setCycle(0);const ctx=ref.current?.getContext("2d");if(ctx){ctx.setTransform(2,0,0,2,0,0);render(ctx,system,0,1,false,selected);}}}><RotateCcw size={17}/></button>
 <button type="button" className="fek-action secondary w-full" aria-pressed={exploded} onClick={()=>setExploded(v=>!v)}>{exploded?<Layers size={17}/>:<Layers size={17}/>} {exploded?"Zusammengebaute Ansicht":"Bauteile getrennt anzeigen"}</button>
 </div>
 {zoom>1&&<div className="mt-2 flex flex-wrap gap-2 justify-center" aria-label="Bildausschnitt verschieben">{([{x:1,y:0,Icon:ArrowLeft,label:"Nach links"},{x:-1,y:0,Icon:ArrowRight,label:"Nach rechts"},{x:0,y:1,Icon:ArrowUp,label:"Nach oben"},{x:0,y:-1,Icon:ArrowDown,label:"Nach unten"}]).map(({x,y,Icon,label})=><button type="button" className="fek-action secondary" key={label} aria-label={label} onClick={()=>setPan(p=>({x:Math.max(-W*(zoom-1)/2,Math.min(W*(zoom-1)/2,p.x+x*40)),y:Math.max(-H*(zoom-1)/2,Math.min(H*(zoom-1)/2,p.y+y*40))}))}><Icon size={17}/></button>)}</div>}
 </div>;
}
