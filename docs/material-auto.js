import * as T from 'three';
import {weldIds,geometryScale} from './topology.js';
export const gemTypes=new Set(['diamond','ruby','emerald','sapphire']);
export const metalTypes=new Set(['white','gold','rose']);
export const materialLabels={diamond:'Kim cương',ruby:'Ruby',emerald:'Emerald',sapphire:'Sapphire',white:'Vàng trắng',gold:'Vàng vàng',rose:'Vàng hồng',original:'Vật liệu gốc',backdrop:'Nền / phụ trợ'};
export function words(name){
 return String(name||'').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/([A-Za-z])([0-9]+)/g,'$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
function textRole(name){
 const s=words(name);if(!s)return null;
 const backdrop=/\b(backdrop|background|floor|ground|stage|platform|plane|nen|stand|support)\b/.test(s)&&! /\b(stone|gem|diamond|ruby|emerald|sapphire)\b/.test(s);
 if(backdrop)return 'backdrop';
 const metal=/\b(metal|gold|silver|platinum|pt950|18k|14k|10k|band|shank|prongs?|setting|mount|bezel|claw|clasp|ring|vong|vo|chau|vang|bac|kim loai|o da)\b/.test(s);
 const stone=/\b(diamonds?|dia|diam|gems?|gemstones?|stones?|ruby|rubies|emeralds?|sapphires?|moissanite|cz|kim cuong|da quy|da tam|da chu|xoan)\b/.test(s);
 // A broad filename such as "Diamond ring" is not a stone assignment.
 if(metal&&stone)return null;
 if(stone){
  if(/\b(diamonds?|dia|diam|kim cuong|xoan)\b/.test(s))return 'diamond';
  if(/\b(ruby|rubies)\b/.test(s))return 'ruby';
  if(/\b(emeralds?)\b/.test(s))return 'emerald';
  if(/\b(sapphires?)\b/.test(s))return 'sapphire';
  return 'diamond';
 }
 if(metal){if(/\b(rose|pink|hong)\b/.test(s))return 'rose';if(/\b(yellow|vang vang)\b/.test(s))return 'gold';return 'white';}
 return null;
}
// Conservative fallback for unnamed, small, closed, faceted, nearly convex solids.
// It never splits or rewrites a connected model and does not claim gemstone identity.
export function looksFacetedGem(geometry,relaxed=false){
 const p=geometry?.attributes?.position,idx=geometry?.index;if(!p)return false;
 const n=(idx?.count||p.count)/3;if(n<(relaxed?8:16)||n>12000)return false;
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 const box=geometry.boundingBox;if(!box||box.isEmpty())return false;const size=box.getSize(new T.Vector3()),mx=Math.max(size.x,size.y,size.z);
 if(!Number.isFinite(mx)||mx<=0||Math.min(size.x,size.y,size.z)/mx<(relaxed?.34:.26))return false;
 const origin=box.getCenter(new T.Vector3()),tol=Math.max(mx*1e-5,1e-9);
 const vec=new T.Vector3(),points=[],keys=new Map(),ids=new Int32Array(p.count),edges=new Map(),planes=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),normal=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3();
 for(let i=0;i<p.count;i++){vec.fromBufferAttribute(p,i).sub(origin);const hash=[vec.x,vec.y,vec.z].map(x=>Math.round(x/tol)).join(',');let id=keys.get(hash);if(id===undefined){id=points.length;keys.set(hash,id);points.push(vec.clone());if(points.length>(relaxed?2400:1600))return false;}ids[i]=id;}
 function edge(u,v){const s=u<v?u+':'+v:v+':'+u;edges.set(s,(edges.get(s)||0)+1);}
 for(let i=0;i<n*3;i+=3){const ia=ids[idx?idx.getX(i):i],ib=ids[idx?idx.getX(i+1):i+1],ic=ids[idx?idx.getX(i+2):i+2];if(ia===ib||ia===ic||ib===ic)continue;edge(ia,ib);edge(ib,ic);edge(ic,ia);
  a.copy(points[ia]);b.copy(points[ib]);c.copy(points[ic]);normal.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a));if(normal.lengthSq()<tol*tol*tol*tol)continue;normal.normalize();const d=normal.dot(a);const q=[normal.x,normal.y,normal.z,d/mx].map(x=>Math.round(x*300)).join(',');if(!planes.has(q)){planes.set(q,{n:normal.clone(),d});if(planes.size>(relaxed?350:160))return false;}
 }
 if(planes.size<(relaxed?6:12)||[...edges.values()].some(v=>v!==2))return false;
 // Each face should be a support plane of a single convex solid. Reject a torus/setting or mixed disconnected CAD.
 const convexTol=Math.max(tol*6,mx*.008);for(const plane of planes.values()){let pos=false,neg=false;for(const point of points){const d=plane.n.dot(point)-plane.d;if(d>convexTol)pos=true;else if(d<-convexTol)neg=true;if(pos&&neg)return false;}}
 return true;
}
export function inferMaterial(mesh,format){
 const meta=mesh.userData.studio||{},existing=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 const orig=existing.find(Boolean),materialNames=existing.filter(Boolean).map(m=>m.name),names=[meta.originalName,meta.layer,...(meta.groups||[]).map(g=>g.name),...materialNames];
 if(/\buser layer\b/.test(words(meta.layer))||/\b(backdrop|background|floor|ground|stage|platform|plane|nen|support)\b/.test(words(meta.layer)))return {type:'backdrop',reason:'Layer phụ trợ, kiểm tra thủ công'};
 if(mesh.userData.preset&&format==='demo')return {type:mesh.userData.preset,reason:'Mẫu minh họa'};
 for(const x of names){const type=textRole(x);if(type==='backdrop')return {type,reason:'Tên / layer'};if(type){if((format==='glb'||format==='gltf')&&metalTypes.has(type)&&orig?.metalness>.65)return {type:'original',reason:'Giữ PBR kim loại nguồn',smooth:true,role:'metal'};return {type,reason:'Tên / layer'};}}
 if(orig?.transmission>.35&&orig.ior>2.15)return {type:'diamond',reason:'Vật liệu nguồn'};
 // Preserve authored PBR material on GLB when no unambiguous name is available.
 if((format==='glb'||format==='gltf')&&(orig?.map||orig?.metalness>.65||orig?.transmission>.2))return {type:'original',reason:'Giữ PBR nguồn',smooth:orig.metalness>.65,role:orig.metalness>.65?'metal':'original'};
 if(looksFacetedGem(mesh.geometry))return {type:'diamond',reason:'Ước tính hình học dạng facet'};
 if(format==='stl'&&mesh.userData.stlRelativeSize<.72&&looksFacetedGem(mesh.geometry,true))return {type:'diamond',reason:'Ước tính STL: phần nhỏ, kín, lồi, nhiều facet; kiểm tra lại'};
 if(format==='obj'||format==='stl'||format==='3dm'){
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();const s=mesh.geometry.boundingBox?.getSize(new T.Vector3());
  if(s&&Math.min(s.x,s.y,s.z)<Math.max(s.x,s.y,s.z)*.013)return {type:'original',reason:'Mặt mỏng, kiểm tra thủ công'};
  return {type:'white',reason:'Kim loại mặc định, kiểm tra thủ công'};
 }
 return {type:'original',reason:'Giữ vật liệu nguồn'};
}
// Angle-weighted crease normals, with a scale-aware positional weld used only to calculate shading.
// All vertex coordinates, face triangles and material groups remain the same.
export function creasedMetalGeometry(source,degrees=55){
 const tri=(source.index?.count||source.attributes.position.count)/3;
 if(tri>500000)return {geometry:source,skipped:true};
 const result=source.index?source.toNonIndexed():source.clone(),p=result.attributes.position,count=p.count;
 result.computeBoundingBox();const box=result.boundingBox,size=box.getSize(new T.Vector3()),tol=Math.max(size.length()*1e-6,1e-9),min=box.min;
 const {ids,vertexCount}=weldIds(p,Math.max(size.length()*1e-5,1e-9));const head=new Int32Array(vertexCount);head.fill(-1);
 const links=new Int32Array(count);links.fill(-1);const faceN=new Float32Array(count),weight=new Float32Array(count),norms=new Float32Array(count*3);
 const point=[new T.Vector3(),new T.Vector3(),new T.Vector3()],n=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3();
 for(let i=0;i<count;i+=3){
  for(let k=0;k<3;k++)point[k].fromBufferAttribute(p,i+k);
  n.crossVectors(u.subVectors(point[1],point[0]),v.subVectors(point[2],point[0])).normalize();faceN[i]=n.x;faceN[i+1]=n.y;faceN[i+2]=n.z;
  for(let k=0;k<3;k++){const j=i+k,key=ids[j];links[j]=head[key];head[key]=j;u.subVectors(point[(k+1)%3],point[k]);v.subVectors(point[(k+2)%3],point[k]);const den=Math.sqrt(u.lengthSq()*v.lengthSq());weight[j]=den>0?Math.acos(T.MathUtils.clamp(u.dot(v)/den,-1,1)):0;}
 }
 const crease=Math.cos(T.MathUtils.degToRad(degrees)),acc=new T.Vector3(),other=new T.Vector3(),vertex=new T.Vector3();
 for(let i=0;i<count;i++){
  const f=i-i%3;n.fromArray(faceN,f);let j=head[ids[i]];acc.set(0,0,0);
  while(j!==-1&&j!==undefined){const k=j-j%3;other.fromArray(faceN,k);if(n.dot(other)>=crease&&weight[j]>0)acc.addScaledVector(other,weight[j]);j=links[j];}
  if(acc.lengthSq()<1e-12)acc.copy(n);if(acc.lengthSq()<1e-12&&source.attributes.normal){const originalNormal=result.attributes.normal;if(originalNormal)acc.fromBufferAttribute(originalNormal,i);}if(acc.lengthSq()<1e-12)acc.set(0,1,0);acc.normalize();acc.toArray(norms,i*3);
 }
 result.setAttribute('normal',new T.BufferAttribute(norms,3));return {geometry:result,skipped:false};
}
