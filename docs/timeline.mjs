// Browser-local timeline configuration, independent of any model bytes.
export const MAX_FRAMES=30, STORAGE_KEY='jewel-studio-timeline-v11';
export const LAYERS=['metal','prong','accent','center','unknown','aux'];
export const layerLabels={metal:'Vàng / kim loại',prong:'Chấu',accent:'Đá tấm',center:'Đá chủ',unknown:'Đá chưa rõ',aux:'Phụ trợ'};
export const modeLabels={sketch:'Phác thảo chì',wire:'Lưới CAD',cad:'CAD đặc',render:'Render thật'};
export const cameraLabels={iso:'3/4','iso-high':'3/4 cao',front:'Trước','front-right':'Trước phải','front-left':'Trước trái',band:'Mặt đai đá',side:'Bên',top:'Trên',current:'Góc đã lưu'};
export const transitionLabels={wipe:'Quét ↔',fade:'Hòa mờ',cut:'Cắt'};
export const id=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():Math.random().toString(36).slice(2)+Date.now().toString(36);
export const maskFor=(...roles)=>Object.fromEntries(LAYERS.map(r=>[r,roles.includes(r)]));
const allProduct=maskFor('metal','prong','accent','center','unknown');
export function defaultFrames(){return [
 {id:id(),name:'Phác thảo vàng',mode:'sketch',mask:maskFor('metal'),angle:'iso',seconds:1.6,transition:'wipe',orbit:false},
 {id:id(),name:'3D vàng',mode:'cad',mask:maskFor('metal','prong'),angle:'iso',seconds:1.6,transition:'wipe',orbit:false},
 {id:id(),name:'3D đủ xoàn',mode:'cad',mask:{...allProduct},angle:'iso',seconds:1.6,transition:'wipe',orbit:false},
 {id:id(),name:'Render vàng',mode:'render',mask:maskFor('metal','prong'),angle:'iso',seconds:1.6,transition:'wipe',orbit:false},
 {id:id(),name:'Render đầy đủ',mode:'render',mask:{...allProduct},angle:'iso',seconds:1.6,transition:'wipe',orbit:false}
];}
const finite=(v,d)=>Number.isFinite(Number(v))?Number(v):d;
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
function sanitizePose(p){if(!p||!Array.isArray(p.dir)||p.dir.length!==3||!p.dir.every(Number.isFinite)||Math.hypot(...p.dir)<.00001)return null;return {dir:p.dir.map(v=>clamp(v,-1,1)),offset:Array.isArray(p.offset)&&p.offset.length===3&&p.offset.every(Number.isFinite)?p.offset.map(v=>clamp(v,-4,4)):[0,0,0],zoom:clamp(finite(p.zoom,1),.15,5)};}
export function sanitizeFrames(frames){
 if(!Array.isArray(frames)||!frames.length)return defaultFrames();
 const seen=new Set();
 return frames.slice(0,MAX_FRAMES).map((f,i)=>{
  f=f&&typeof f==='object'?f:{};let uid=typeof f.id==='string'&&f.id&&!seen.has(f.id)?f.id:id();seen.add(uid);
  const pose=sanitizePose(f.pose);
  return {id:uid,name:String(f.name||'Frame '+(i+1)).slice(0,60),mode:modeLabels[f.mode]?f.mode:'cad',mask:Object.fromEntries(LAYERS.map(r=>[r,typeof f.mask?.[r]==='boolean'?f.mask[r]:allProduct[r]])),angle:cameraLabels[f.angle]&&(f.angle!=='current'||pose)?f.angle:'iso',...(pose?{pose}:{}),seconds:Math.round(clamp(finite(f.seconds,1.6),.5,30)*10)/10,transition:transitionLabels[f.transition]?f.transition:'wipe',orbit:!!f.orbit,linkPrevious:f.linkPrevious===true,assembleFollow:f.assembleFollow===true,cadGrid:f.cadGrid===true,assembleHover:Math.max(0,Math.min(10,Number(f.assembleHover)||0)),assembleLayout:f.assembleLayout==='rows'?'rows':null,dimensions:f.dimensions===true,...(['accent','center','stones'].includes(f.assemble)?{assemble:f.assemble}:{}),...(['around','left-right','center-out','outside-in'].includes(f.assembleOrder)?{assembleOrder:f.assembleOrder}:{})};
 });
}
export const linkedStart=(frames,index)=>index>0&&frames[index]?.linkPrevious===true;
export function totalSeconds(frames){return Math.round(frames.reduce((n,f)=>n+f.seconds,0)*10)/10;}
export function timelineAt(frames,time){
 const duration=totalSeconds(frames);let t=clamp(finite(time,0),0,duration),offset=0,index=0;
 for(;index<frames.length-1&&t>=Math.round((offset+frames[index].seconds)*10)/10;index++)offset=Math.round((offset+frames[index].seconds)*10)/10;
 const frame=frames[index],previous=frames[Math.max(0,index-1)],local=clamp(t-offset,0,frame.seconds);
 const transition=index===0?'cut':previous.transition,window=transition==='cut'?0:Math.min(.65,frame.seconds*.35,previous.seconds*.35),raw=window?Math.min(1,local/window):1;
 return {frame,previous,index,previousIndex:Math.max(0,index-1),local,progress:local/frame.seconds,mix:raw*raw*(3-2*raw),transition};
}
export function startTime(frames,index){return Math.round(frames.slice(0,index).reduce((n,f)=>n+f.seconds,0)*10)/10;}
export function moveFrame(frames,from,to){if(from===to||from<0||to<0||from>=frames.length||to>=frames.length)return frames;const next=frames.slice();next.splice(to,0,next.splice(from,1)[0]);return next;}
export function duplicateFrame(frame){return {...frame,id:id(),name:(frame.name+' bản sao').slice(0,60),mask:{...frame.mask},...(frame.pose?{pose:{dir:[...frame.pose.dir],offset:[...frame.pose.offset],zoom:frame.pose.zoom}}:{})};}
// Conservative stone classification. Name is strongest; largest-size gap is only
// a heuristic, and similar-size groups remain explicitly unclassified.
export function inferStoneRoles(stones){
 const sorted=[...stones].sort((a,b)=>(b.size||0)-(a.size||0));const biggest=sorted[0]?.size||0,second=sorted[1]?.size||0;
 return new Map(stones.map(s=>{const name=String(s.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/\b(main|center|centre|solitaire|central|chu)\b/.test(name.replace(/[_-]/g,' ')))return [s.key,'center'];
  if(/\b(melee|pave|accent|side|tam|small stones?)\b/.test(name.replace(/[_-]/g,' ')))return [s.key,'accent'];
  if(stones.length===1)return [s.key,'center'];
  if(biggest>0&&s.size>0&&s.size<biggest*.55)return [s.key,'accent'];
  if(biggest>0&&s.size===biggest&&second>0&&biggest/second>=1.4)return [s.key,'center'];
  return [s.key,'unknown'];
 }));
}
