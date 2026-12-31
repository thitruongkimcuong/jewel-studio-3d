import * as T from 'three';
import {CPUView} from './cpu-view.js';
import {CompareView,splitColumn,stampComparison} from './compare-view.js';
import {StageView,roleOf,modelUnits,sourceExtent} from './stage-view.js';
import {MAX_FRAMES,STORAGE_KEY,LAYERS,layerLabels,modeLabels,defaultFrames,sanitizeFrames,totalSeconds,timelineAt,startTime,moveFrame,duplicateFrame,inferStoneRoles,linkedStart} from './timeline.mjs?v=13';
import {fitPoseDistance,resolveFramePose,resolvePlanPose} from './timeline-camera.mjs?v=13';
import {encodeTurntable,videoSize} from './video-export.js';
import {splitConnectedComponents} from './topology.js';
import {groupParts} from './object-groups.mjs';
import {createGemMaterial,clearGemCache} from './gem-ray.js';
import {inferMaterial,creasedMetalGeometry,gemTypes,metalTypes,materialLabels} from './material-auto.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js';
import {STLLoader} from 'three/addons/loaders/STLLoader.js';
import {Rhino3dmLoader} from 'three/addons/loaders/3DMLoader.js';
const $=id=>document.getElementById(id);
const viewport=$('viewport'), wrap=$('canvas'), notice=$('notice');
let renderer;
try {renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});}
catch(e){console.warn('WebGL 2 unavailable; CPU preview',e.message);renderer=new CPUView();}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;renderer.outputColorSpace=T.SRGBColorSpace;wrap.appendChild(renderer.domElement);
const scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.01,2000);
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.12;controls.autoRotateSpeed=2;controls.minDistance=.5;controls.maxDistance=100;controls.enablePan=true;
let envTarget=null;const mobileLike=()=>matchMedia('(max-width: 750px)').matches||((navigator.deviceMemory||8)<=4);
function createStudioEnvironment(size){const pmrem=new T.PMREMGenerator(renderer),envScene=new RoomEnvironment();try{return pmrem.fromScene(envScene,.045,.1,100,{size});}finally{envScene.dispose();pmrem.dispose();}}
if(!renderer.isCPU){try{envTarget=createStudioEnvironment(mobileLike()?256:512);scene.environment=envTarget.texture;}catch(e){console.warn('HDR studio fallback',e);envTarget=createStudioEnvironment(256);scene.environment=envTarget.texture;}}scene.environmentIntensity=1.12;
const key=new T.DirectionalLight(0xffffff,2.0);key.position.set(4,6,7);scene.add(key);
const fill=new T.DirectionalLight(0xd8e6ff,1.0);fill.position.set(-5,1,3);scene.add(fill);
const rim=new T.DirectionalLight(0xffffff,1.2);rim.position.set(1,4,-6);scene.add(rim);
scene.add(new T.AmbientLight(0xffffff,.16));
const root=new T.Group();scene.add(root);
const compare=new CompareView(renderer,scene,camera);let comparing=false,splitFraction=.5,dragging=null;
const stage=new StageView(renderer,scene,camera,compare),stageCanvas=$('stage-canvas');let timelineFrames=readTimeline(),selectedIndex=0,stageActive=false,stageTime=0,stagePlay=false,stageStart=0,stagePlan=null,stagePair=0,stageLeft=.5,stageDrag=null,stagePreviousControls=true,stagePlayBox=null,clipDrag=null,stageResume=false,stageManual=false,stageSavedDamping=true;
let currentExt='3dm', model=null, meshes=[], parts=[], rows=[], deleted=new Set(), deleteHistory=[], manualHidden=new Set(), layerVisible=new Map(), sourceRows=[], sourceLayerNames=new Map(), rhinoCounts={}, selection=new Set(), selectedHelper=null, radius=3, center=new T.Vector3(), fileName='solitaire-demo', busy=false, exporting=false, bg='#f7f7f5';
const ray=new T.Raycaster(), p=new T.Vector2();let pointer=null;const sourceGeometries=new Map(),sourceMaterials=new Map(),smoothVariants=new Map();
const matPresets={
 white:{color:'#eef1f2',metalness:1,roughness:.105},gold:{color:'#e2b754',metalness:1,roughness:.12},rose:{color:'#e3ae98',metalness:1,roughness:.12},
 diamond:{color:'#ffffff',metalness:0,roughness:.008,transmission:1,ior:2.417,thickness:1.5,dispersion:.055,attenuationColor:0xffffff,attenuationDistance:100},
 ruby:{color:'#ad0631',metalness:0,roughness:.045,transmission:.95,ior:1.76,thickness:1.2,attenuationColor:0xd41b45,attenuationDistance:1.2},
 emerald:{color:'#0a8151',metalness:0,roughness:.035,transmission:.95,ior:1.58,thickness:1.2,attenuationColor:0x159a65,attenuationDistance:1.2},sapphire:{color:'#154c9f',metalness:0,roughness:.035,transmission:.95,ior:1.765,thickness:1.2,attenuationColor:0x235bb7,attenuationDistance:1.2}
};
function material(type){const m=new T.MeshPhysicalMaterial({...matPresets[type],envMapIntensity:1.25,side:T.FrontSide,dithering:true});m.userData.studioOwned=true;return m;}
function getBase(m){return sourceGeometries.get(m)||m.geometry;}
function smoothMetal(m,degrees=Number($('metal-crease').value)){
 const source=getBase(m);let variants=smoothVariants.get(source);if(!variants){variants=new Map();smoothVariants.set(source,variants);}
 let v=variants.get(degrees);if(!v){v=creasedMetalGeometry(source,degrees);variants.set(degrees,v);}
 m.geometry=v.geometry;m.userData.normalMode=v.skipped?'Normal gốc (mesh > 500k tam giác)':'Smooth '+degrees+'°';return !v.skipped;
}
function assignMaterial(m,type,reason='Chỉnh thủ công',doSmooth=false){let previous=m.material,chosen;const sameType=m.userData.preset===type,previousRough=sameType&&!Array.isArray(previous)?previous?.roughness:undefined;
 if(!sourceGeometries.has(m))sourceGeometries.set(m,m.geometry);if(!sourceMaterials.has(m))sourceMaterials.set(m,m.material);
 m.geometry=getBase(m);m.userData.normalMode='Normal gốc';m.userData.rayFallback='';
 if(metalTypes.has(type)||doSmooth)smoothMetal(m);
 if(type==='original'||type==='backdrop'){m.material=sourceMaterials.get(m)||m.material;}
 else {const srcMat=Array.isArray(sourceMaterials.get(m))?sourceMaterials.get(m)[0]:sourceMaterials.get(m);const authored=(m.userData.sourceFormat==='glb'||m.userData.sourceFormat==='gltf')&&type===m.userData.autoType&&srcMat?.color?srcMat.color:null;
 if(gemTypes.has(type)&&!renderer.isCPU&&$('gem-mode').value==='ray'){try{chosen=createGemMaterial(m,type,authored,{gltf:['glb','gltf'].includes(m.userData.sourceFormat)});chosen.uniforms.uColorDensity.value=sameType?(m.userData.colorDensity||1):1;}catch(e){m.userData.rayFallback=e.message;console.warn('Gem ray trace fallback',m.name,e.message);}}
 m.material=chosen||material(type);if(!chosen&&authored&&gemTypes.has(type)){const c=authored;const match=type==='diamond'?Math.max(c.r,c.g,c.b)-Math.min(c.r,c.g,c.b)<.22:type==='ruby'?c.r>c.g*1.3&&c.r>c.b*1.1:type==='emerald'?c.g>c.r*1.3&&c.g>c.b*.85:c.b>c.r*1.3&&c.b>c.g*1.1;if(match)m.material.color.copy(c);}
 }
 m.userData.materialClass=metalTypes.has(type)?'metal':gemTypes.has(type)?'gem':type==='backdrop'?'aux':doSmooth?'metal':'original';if(type==='original'&&m.material?.metalness>.65)m.userData.materialClass='metal';if(m.material&&!Array.isArray(m.material))m.material.dithering=true;
 if(previousRough!==undefined&&m.material&&!Array.isArray(m.material)&&'roughness'in m.material)m.material.roughness=previousRough;if(!sameType)m.userData.colorDensity=1;m.userData.preset=type;m.userData.materialReason=reason;
 const old=Array.isArray(previous)?previous:[previous];const sources=Array.isArray(sourceMaterials.get(m))?sourceMaterials.get(m):[sourceMaterials.get(m)];for(const mat of old){if(mat&&mat!==m.material&&!sources.includes(mat)&&(mat.userData?.studioOwned||mat.userData?.raytracedGem))mat.dispose();}
 return !!chosen;
}
function gemStatus(){
 const picked=[...selection].filter(o=>o.isMesh&&!deleted.has(o));const visible=meshes.filter(o=>!deleted.has(o)&&effectiveVisible(o)),pool=picked.length?picked:visible;
 const gems=pool.filter(o=>gemTypes.has(o.userData.preset)),ray=gems.filter(o=>o.material?.userData?.raytracedGem);
 const labels=[...new Set(gems.map(o=>materialLabels[o.userData.preset]))];const fallback=gems.filter(o=>o.userData.rayFallback).length;
 $('gem-quality').textContent=gems.length?labels.join(' / ')+' · '+(renderer.isCPU?'CPU preview':ray.length+'/'+gems.length+' ray tracing GPU'+(ray.length<gems.length?' · còn lại Nhanh'+(fallback?' ('+fallback+' mesh hở/lỗi)':''):'') ):picked.length?'Đang chọn '+[...new Set(picked.map(o=>materialLabels[o.userData.preset]||'Gốc'))].join(' / ')+' · không phải đá.':(renderer.isCPU?'CPU preview; cần WebGL 2 để trace tia đá.':'Chọn đá để áp dụng ray tracing GPU.');
 const colored=picked.find(o=>gemTypes.has(o.userData.preset)&&o.userData.preset!=='diamond'&&o.material?.userData?.raytracedGem);$('color-density').disabled=!colored;if(colored){const value=colored.userData.colorDensity||1;$('color-density').value=value;$('densityval').textContent=Number(value).toFixed(2);}
 $('apply-smooth').disabled=!picked.some(o=>metalTypes.has(o.userData.preset)||o.userData.preset==='original'&&o.material?.metalness>.65);
}
function makeMesh(geo,type,name){const m=new T.Mesh(geo,material(type));m.name=name;m.userData.preset=type;return m;}
function gemGeometry(r=.78){const verts=[], norm=[], add=(a,b,c)=>{const aa=new T.Vector3(...a),bb=new T.Vector3(...b),cc=new T.Vector3(...c);let n=new T.Vector3().subVectors(bb,aa).cross(new T.Vector3().subVectors(cc,aa));let centroid=aa.clone().add(bb).add(cc).divideScalar(3);if(n.dot(centroid.clone().sub(new T.Vector3(0,-.10*r,0)))<0){[b,c]=[c,b];n.negate();}n.normalize();verts.push(...a,...b,...c);norm.push(n.x,n.y,n.z,n.x,n.y,n.z,n.x,n.y,n.z);};const pt=(rad,h,a)=>[rad*r*Math.cos(a),h*r,rad*r*Math.sin(a)];
const table=[],star=[],g=[],gb=[];for(let i=0;i<8;i++){table.push(pt(.57,.294,i*Math.PI/4));star.push(pt(.78,.153,(i+.5)*Math.PI/4));}for(let i=0;i<16;i++){g.push(pt(1,.02,i*Math.PI/8));gb.push(pt(1,-.02,i*Math.PI/8));}const culet=[0,-.881*r,0];
for(let i=0;i<8;i++){const j=(i+1)%8;add([0,.294*r,0],table[i],table[j]);add(table[i],table[j],star[i]);add(table[i],star[i],g[2*i]);add(table[i],g[2*i],star[(i+7)%8]);add(star[i],g[2*i],g[2*i+1]);add(star[i],g[2*i+1],g[2*j]);}
for(let i=0;i<16;i++){const j=(i+1)%16;add(g[i],gb[i],gb[j]);add(g[i],gb[j],g[j]);add(gb[i],culet,gb[j]);}
const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));return geo;}
function demo(){const group=new T.Group();group.name='Solitaire';const band=makeMesh(new T.TorusGeometry(2.00,.19,40,192),'white','Vỏ nhẫn');band.scale.z=1.35;group.add(band);
const collar=makeMesh(new T.TorusGeometry(.52,.095,24,96),'white','Ổ đá');collar.rotation.x=Math.PI/2;collar.position.y=2.22;group.add(collar);
const gem=makeMesh(gemGeometry(.81),'diamond','Kim cương chủ');gem.position.y=2.86;group.add(gem);
for(let i=0;i<4;i++){const angle=Math.PI/4+i*Math.PI/2;const a=new T.Vector3(.38*Math.cos(angle),2.12,.38*Math.sin(angle)),b=new T.Vector3(.78*Math.cos(angle),2.96,.78*Math.sin(angle));let dir=b.clone().sub(a);let mesh=makeMesh(new T.CapsuleGeometry(.078,dir.length(),12,24),'white','Chấu '+(i+1));mesh.position.copy(a.clone().add(b).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize());group.add(mesh);}
return group;}
function clearSelectionVisual(){if(!selectedHelper)return;scene.remove(selectedHelper);selectedHelper.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});selectedHelper=null;}
function disposeModel(){stage.reset();compare.clear();clearSelectionVisual();if(!model)return;const geos=new Set(),mats=new Set();model.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));});for(const g of sourceGeometries.values())geos.add(g);for(const variants of smoothVariants.values())for(const v of variants.values())geos.add(v.geometry);for(const m of sourceMaterials.values())(Array.isArray(m)?m:[m]).forEach(x=>mats.add(x));root.remove(model);model=null;clearGemCache();geos.forEach(g=>g.dispose());mats.forEach(m=>m?.dispose());sourceGeometries.clear();sourceMaterials.clear();smoothVariants.clear();parts=[];meshes=[];deleted.clear();deleteHistory=[];manualHidden.clear();layerVisible.clear();sourceRows=[];sourceLayerNames.clear();rhinoCounts={};}
function resize(){if(exporting)return;let w=wrap.clientWidth,h=wrap.clientHeight;if(w<1||h<1)return;const prev=camera.aspect;renderer.setSize(w,h,false);stageCanvas.width=renderer.domElement.width;stageCanvas.height=renderer.domElement.height;camera.aspect=w/h;camera.updateProjectionMatrix();updateCompareOverlay();updateStageCompare();if(model&&Math.abs(prev-camera.aspect)>.025&&!busy){if(stageActive&&!stagePlay&&!stageManual&&stagePlan)applyPlanCamera(stagePlan,timelineBox(),camera.aspect);else if(!stageActive)fitVisible(true);}}
new ResizeObserver(resize).observe(wrap);
function setBackground(value){bg=value;scene.background=value==='transparent'?null:new T.Color(value);viewport.classList.toggle('transparent',value==='transparent');viewport.style.backgroundColor=value==='transparent'?'':value;document.querySelectorAll('[data-bg]').forEach(b=>b.classList.toggle('active',b.dataset.bg===value));}
function setView(mode='iso'){const v={front:[0,0,1],'front-right':[.45,.18,1],'front-left':[-.45,.18,1],band:[1,.22,.5],side:[1,0,0],top:[0,1,.0001],iso:[.76,.6,1.55],'iso-high':[.68,1.0,1.25]}[mode];const direction=v?new T.Vector3(...v).normalize():camera.position.clone().sub(controls.target).normalize();if(direction.lengthSq()<1e-8)direction.set(.76,.6,1.55).normalize();
 const box=bounds(visibleFitParts());let distance=radius/Math.sin(T.MathUtils.degToRad(camera.fov/2))*1.08/Math.min(1,camera.aspect);
 if(!box.isEmpty()){center=box.getCenter(new T.Vector3());radius=Math.max(box.getBoundingSphere(new T.Sphere()).radius,.00001);const hv=T.MathUtils.degToRad(camera.fov/2),hh=Math.atan(Math.tan(hv)*camera.aspect),right=new T.Vector3().crossVectors(camera.up,direction).normalize();if(right.lengthSq()<1e-8)right.set(1,0,0);const up=new T.Vector3().crossVectors(direction,right).normalize(),p=new T.Vector3();distance=0;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){p.set(x,y,z).sub(center);distance=Math.max(distance,p.dot(direction)+Math.max(Math.abs(p.dot(right))/(Math.tan(hh)*.84),Math.abs(p.dot(up))/(Math.tan(hv)*.84)));}
  distance=Math.max(distance,radius*.6,.00001)*1.02;
 }
 camera.position.copy(center).add(direction.multiplyScalar(distance));controls.target.copy(center);camera.near=Math.max(radius/1000,.000001);camera.far=Math.max(radius*100,200);camera.updateProjectionMatrix();controls.minDistance=Math.max(radius*.1,.00001);controls.maxDistance=Math.max(radius*100,10);controls.update();}
function effectiveVisible(o){for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;}
function isAux(o){return o.userData.studio?.aux||o.userData.materialClass==='aux'||!o.isMesh;}
function visibleFitParts(){const all=meshes.filter(o=>!deleted.has(o)&&effectiveVisible(o)),product=all.filter(o=>!isAux(o));return $('include-backdrop').checked||!product.length?all:product;}
function updateObjectVis(){for(const o of parts){const keys=o.userData.studio?.layerKeys||[];o.visible=!deleted.has(o)&&!manualHidden.has(o)&&keys.every(l=>layerVisible.get(l.id)!==false);}}

function bounds(items){const box=new T.Box3();model?.updateMatrixWorld(true);for(const o of items){if(!o.geometry?.attributes?.position)continue;try{if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();if(o.geometry.boundingBox)box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));}catch{}}return box;}
function fitVisible(refit=true){let box=bounds(visibleFitParts());if(box.isEmpty())return false;let old=radius;center=box.getCenter(new T.Vector3());radius=Math.max(box.getBoundingSphere(new T.Sphere()).radius,.00001);if(refit||radius/old<.6||radius/old>1.6)setView('keep');return true;}
function toggleVis(g){const items=g.parts;const any=items.some(effectiveVisible);if(g.layerKey!==undefined){layerVisible.set(g.layerKey,!any);if(layerVisible.get(g.layerKey)){for(const o of items)manualHidden.delete(o);}}else{for(const o of items){if(any)manualHidden.add(o);else manualHidden.delete(o);}}updateObjectVis();fitVisible(false);list();const count=items.filter(effectiveVisible).length;notice.textContent=count===0?'Nhóm đang ẩn. Kiểm tra layer cha nếu chưa hiện.':'Đang hiện '+count+'/'+items.length+' đối tượng.';}
function deleteItems(items){const active=items.filter(o=>!deleted.has(o));if(!active.length)return;deleteHistory.push(active.map(o=>[o,manualHidden.has(o)]));for(const o of active){deleted.add(o);selection.delete(o);}updateObjectVis();fitVisible(false);list();notice.textContent='Đã xóa '+active.length+' đối tượng khỏi cảnh. Có thể hoàn tác; CAD gốc không đổi.';}
function undoDelete(){const batch=deleteHistory.pop();if(!batch)return;for(const [o,hidden] of batch){deleted.delete(o);if(hidden)manualHidden.add(o);else manualHidden.delete(o);}updateObjectVis();fitVisible(false);list();notice.textContent='Đã khôi phục '+batch.length+' đối tượng.';}
const icons={eye:'<svg viewBox="0 0 24 24"><path d="M2 12s3.6-6.8 10-6.8 10 6.8 10 6.8-3.6 6.8-10 6.8S2 12 2 12Z"/><circle cx="12" cy="12" r="2.7"/></svg>',off:'<svg viewBox="0 0 24 24"><path d="m3 3 18 18M10 5.4A11 11 0 0 1 12 5c6 0 10 7 10 7a13 13 0 0 1-3 3.6M6.1 7.4C3.4 9.2 2 12 2 12s4 7 10 7c1.2 0 2.3-.3 3.4-.8"/></svg>',trash:'<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>'};
function syncSelection(){clearSelectionVisual();const selected=[...selection].filter(o=>!deleted.has(o));$('selection').textContent=selected.length?selected.length+' đối tượng được chọn':'Chưa chọn bộ phận';const rough=selected.find(o=>o.isMesh)?.material;if(rough&&!Array.isArray(rough)&&rough.roughness!==undefined){$('rough').value=rough.roughness;$('roughval').textContent=Number(rough.roughness).toFixed(2);}
document.querySelectorAll('.object[data-row]').forEach(el=>{const g=rows[Number(el.dataset.row)];if(!g)return;const num=g.parts.filter(o=>selection.has(o)).length;el.classList.toggle('active',num>0);let input=el.querySelector('input');input.checked=num===g.parts.length;input.indeterminate=num>0&&num<g.parts.length;});
 const visible=selected.filter(o=>effectiveVisible(o)&&o.isMesh);if($('selection-outline').checked&&!renderer.isCPU&&visible.length&&visible.length<=80){let total=0;selectedHelper=new T.Group();for(const o of visible){const triangles=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;total+=triangles;if(total>180000)break;o.updateWorldMatrix(true,false);const e=new T.EdgesGeometry(o.geometry,45);const mat=new T.LineBasicMaterial({color:0x38a880,transparent:true,opacity:.25,depthTest:true,depthWrite:false});const outline=new T.LineSegments(e,mat);outline.matrixAutoUpdate=false;outline.matrix.copy(o.matrixWorld);selectedHelper.add(outline);}scene.add(selectedHelper);}$('hideselected').disabled=!selected.length;$('deleteselected').disabled=!selected.length;$('undo-delete').disabled=!deleteHistory.length;gemStatus();$('apply-stone-role').disabled=!selected.some(m=>m.isMesh&&roleOf(m)==='stone');}
function list(){const el=$('objects');el.replaceChildren();const active=parts.filter(o=>!deleted.has(o));rows=groupParts(parts,$('group-mode').value,deleted);const query=$('object-search').value.trim().toLocaleLowerCase('vi');let count=0;meshes.filter(m=>!deleted.has(m)).forEach(m=>count+=(m.geometry.index?.count||m.geometry.attributes.position?.count||0)/3);
rows.forEach((g,i)=>{if(query&&!g.label.toLocaleLowerCase('vi').includes(query)&&!g.parts.some(p=>[p.name,p.userData.studio?.layer||''].some(x=>x.toLocaleLowerCase('vi').includes(query))))return;const visible=g.parts.filter(effectiveVisible).length;let row=document.createElement('div');row.className='object'+(!visible?' hiddenrow':visible<g.parts.length?' mixedrow':'');row.dataset.row=i;let label=document.createElement('label');label.className='group-label';let input=document.createElement('input');input.type='checkbox';input.setAttribute('aria-label','Chọn '+g.label);let textblock=document.createElement('span');textblock.className='group-text';let name=document.createElement('strong');name.textContent=g.label;name.title=g.label;let meta=document.createElement('small');meta.textContent=g.kind+' · '+visible+'/'+g.parts.length+' hiện';const matTag=document.createElement('small');matTag.className='material-tag';const labels=[...new Set(g.parts.filter(p=>p.isMesh).map(p=>(p.userData.materialClass==='metal'&&p.userData.preset==='original'?'Kim loại gốc':materialLabels[p.userData.preset]||'Gốc')))];matTag.textContent=g.parts.every(isAux)?'Phụ trợ · kiểm tra':labels.length?labels.join(' / '):'Không phải mesh';if(g.parts.every(isAux))matTag.classList.add('aux');matTag.title=[...new Set(g.parts.filter(p=>p.isMesh).map(p=>[p.userData.materialReason,p.userData.normalMode,p.userData.rayFallback].filter(Boolean).join(' · ')))].join('; ');textblock.append(name,meta,matTag);label.append(input,textblock);
input.addEventListener('change',()=>{for(const o of g.parts){if(input.checked)selection.add(o);else selection.delete(o);}syncSelection();});
let eye=document.createElement('button');eye.className='iconbtn';eye.innerHTML=visible?icons.eye:icons.off;eye.title=(visible?'Ẩn ':'Hiện ')+g.label;eye.setAttribute('aria-label',eye.title);eye.onclick=()=>toggleVis(g);let trash=document.createElement('button');trash.className='iconbtn danger';trash.innerHTML=icons.trash;trash.title='Xóa '+g.label;trash.setAttribute('aria-label',trash.title);trash.onclick=()=>deleteItems(g.parts);row.append(label,eye,trash);
 if(g.parts.some(p=>p.userData.stlComponent&&p.userData.stlRelativeSize<.72&&p.userData.materialClass!=='gem'&&p.userData.materialClass!=='aux'&&/kiểm tra thủ công/.test(p.userData.materialReason||''))){
  const suggest=document.createElement('button');suggest.className='stl-guess';suggest.textContent='Thử kim cương';suggest.title='STL không có tên vật liệu. Thử đổi nhóm nhỏ này thành kim cương; có thể đổi lại bất cứ lúc nào.';
  suggest.onclick=()=>{for(const p of g.parts)if(p.isMesh)assignMaterial(p,'diamond','Người dùng xác nhận thử đá STL');list();notice.textContent='Đã thử chất liệu kim cương; kiểm tra lại theo CAD gốc.';};row.append(suggest);row.classList.add('has-suggestion');
 }
 el.append(row);});
if(!el.children.length){let empty=document.createElement('div');empty.className='object empty';empty.textContent=query?'Không tìm thấy nhóm phù hợp.':'Không còn đối tượng trong cảnh.';el.append(empty);}
const visibleTris=meshes.filter(m=>!deleted.has(m)&&effectiveVisible(m)).reduce((n,m)=>n+triangles(m),0),memberships=rows.reduce((n,r)=>n+r.parts.length,0);
 $('stats').textContent=rows.length+' mục · '+active.filter(effectiveVisible).length+'/'+active.length+' đối tượng hiện · '+Math.round(visibleTris).toLocaleString('vi-VN')+' tam giác hiện'+(memberships>active.length?' · nhóm/layer chồng lấp ('+memberships+' lượt)':'')+(deleted.size?' · '+deleted.size+' đã xóa':'');const gemN=meshes.filter(m=>!deleted.has(m)&&m.userData.materialClass==='gem').length,metalN=meshes.filter(m=>!deleted.has(m)&&m.userData.materialClass==='metal').length,auxN=active.filter(isAux).length,guessed=meshes.filter(m=>!deleted.has(m)&&/Ước tính|mặc định, kiểm tra|Mặt mỏng/.test(m.userData.materialReason||'')).length;$('material-summary').textContent=gemN+' mesh đá · '+metalN+' mesh kim loại'+(auxN?' · '+auxN+' phụ trợ':'')+(guessed?' · '+guessed+' cần xem lại':'');updateDiagnostics();syncSelection();refreshStageLayers();}
function triangles(m){return (m.geometry?.index?.count||m.geometry?.attributes?.position?.count||0)/3;}
function diagnostics(){
 const loaded=meshes.filter(o=>!deleted.has(o)),visible=loaded.filter(effectiveVisible),seen=new Set();let unique=0;for(const m of loaded){const g=getBase(m);if(!seen.has(g)){seen.add(g);unique+=(g.index?.count||g.attributes.position.count)/3;}}
 const stats={sourceObjects:sourceRows.length||null,sourceMeshRows:sourceRows.filter(r=>r.status==='mesh').length,sourceMeshTriangles:sourceRows.filter(r=>r.status==='mesh').reduce((n,r)=>n+(r.triangles||0),0),rawFaceCount:sourceRows.reduce((n,r)=>n+(r.rawFaceCount||0),0),rawTriangleFaces:sourceRows.reduce((n,r)=>n+(r.rawTriangleFaces||0),0),rawQuadFaces:sourceRows.reduce((n,r)=>n+(r.rawQuadFaces||0),0),rawTriangleEquivalent:sourceRows.reduce((n,r)=>n+(r.rawTriangleEquivalent||0),0),generatedSubD:sourceRows.filter(r=>r.generatedSubD).length,annotationsSkipped:sourceRows.filter(r=>r.status==='annotation').length,missingMesh:sourceRows.filter(r=>r.status==='missingMesh').length,unsupported:sourceRows.filter(r=>r.status==='unsupported').length,sourceReferences:sourceRows.filter(r=>r.status==='reference').length,definitions:rhinoCounts.definitions||0,definitionMembers:rhinoCounts.definitionMemberIds||0,decodedLeafObjects:parts.length,activeMeshOccurrences:loaded.length,visibleMeshOccurrences:visible.length,expandedTriangles:Math.round(loaded.reduce((n,m)=>n+triangles(m),0)),uniqueDecodedTriangles:Math.round(unique),visibleTriangles:Math.round(visible.reduce((n,m)=>n+triangles(m),0)),auxiliaryHidden:parts.filter(o=>isAux(o)&&!effectiveVisible(o)).length,auxiliaryHiddenTriangles:Math.round(loaded.filter(o=>isAux(o)&&!effectiveVisible(o)).reduce((n,m)=>n+triangles(m),0)),groupMemberships:rows.reduce((n,r)=>n+r.parts.length,0),activeUniqueObjects:parts.filter(o=>!deleted.has(o)).length};
 return stats;
}
function updateDiagnostics(){const d=diagnostics();let s=(d.sourceObjects!==null?'Nguồn Rhino: '+d.sourceObjects+' object; '+d.sourceReferences+' reference; '+d.definitions+' definition.\nBỏ annotation: '+d.annotationsSkipped+'; thiếu mesh: '+d.missingMesh+'; loại chưa hỗ trợ: '+d.unsupported+'.\nMesh dòng nguồn: '+d.sourceMeshRows+' / '+d.sourceMeshTriangles.toLocaleString('vi-VN')+' tam giác sau decode'+(d.generatedSubD?' (có '+d.generatedSubD+' SubD tạo lưới)':'')+'.\nRaw face: '+d.rawFaceCount.toLocaleString('vi-VN')+' gồm '+d.rawTriangleFaces.toLocaleString('vi-VN')+' tri và '+d.rawQuadFaces.toLocaleString('vi-VN')+' quad; quy đổi '+d.rawTriangleEquivalent.toLocaleString('vi-VN')+' tri.\n':'')+'Leaf sau mở block: '+d.decodedLeafObjects+'; mesh instance: '+d.activeMeshOccurrences+'; hiện: '+d.visibleMeshOccurrences+'.\nTam giác hiện: '+d.visibleTriangles.toLocaleString('vi-VN')+'; tổng instance: '+d.expandedTriangles.toLocaleString('vi-VN')+'; hình học duy nhất: '+d.uniqueDecodedTriangles.toLocaleString('vi-VN')+'.\nPhụ trợ đang ẩn (không vẽ): '+d.auxiliaryHidden+' / '+d.auxiliaryHiddenTriangles.toLocaleString('vi-VN')+' tam giác.';if(d.groupMemberships>d.activeUniqueObjects)s+='\nNhóm/layer có thành viên chồng lấp: '+d.groupMemberships+' lượt, '+d.activeUniqueObjects+' đối tượng duy nhất.';$('diagnostic-body').textContent=s;}
$('report-import').onclick=()=>{const d=diagnostics(),ids=new Map(sourceRows.map((r,i)=>[r.id,i+1]));const out={version:'Prototype 06',summary:d,source:sourceRows.map((r,i)=>({row:i+1,type:r.type,className:r.className,layer:sourceLayerNames.get(r.layerIndex)||'Layer '+r.layerIndex,definitionMember:r.definitionMember,status:r.status,triangles:r.triangles,rawFaceCount:r.rawFaceCount||0,rawTriangleFaces:r.rawTriangleFaces||0,rawQuadFaces:r.rawQuadFaces||0,rawTriangleEquivalent:r.rawTriangleEquivalent||0,generatedSubD:!!r.generatedSubD})),rendered:parts.map((p,i)=>({row:i+1,sourceRow:ids.get(p.userData.sourceObjectId)||null,layers:p.userData.studio?.layerKeys?.map(l=>l.name)||[],blockDepth:p.userData.blockPath?.length||0,triangles:p.isMesh?Math.round(triangles(p)):0,visible:effectiveVisible(p),deleted:deleted.has(p),role:p.userData.materialClass||'aux'}))};const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='jewel-import-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);};
function assign(o,name,ext,warning=''){
 pauseStage();disposeModel();selection.clear();model=new T.Group();model.add(o);root.add(model);if(ext==='3dm'||ext==='stl'||ext==='obj')o.rotation.x=-Math.PI/2;
 const realGroups=o.userData?.groups||[],realLayers=o.userData?.layers||[];sourceRows=o.userData?.sourceRows||[];rhinoCounts=o.userData?.rhinoCounts||{};
 const layerAt=id=>realLayers.find(l=>l.index===id)||realLayers[id];
 for(const l of realLayers){sourceLayerNames.set(l.index,l.fullPath||l.name||'Layer '+l.index);layerVisible.set(String(l.index),l.visible!==false);}
 const originalVisibility=new Map();
 if(ext==='3dm'){
  const annotations=[];o.traverse(m=>{const kind=m.userData?.objectType||'';if((m.isSprite||/Annotation|TextDot|Dimension|Leader|Hatch|TextEntity|TextObject/i.test(kind))&&m!==o)annotations.push(m);});
  for(const m of annotations){m.removeFromParent();m.geometry?.dispose();(Array.isArray(m.material)?m.material:[m.material]).filter(Boolean).forEach(mat=>mat.dispose());}
 }
 o.traverse(m=>{
  if(!(m.isMesh||m.isLine||m.isPoints||m.isSprite||m.isLight))return;
  const attr=m.userData?.attributes||{},layerId=attr.layerIndex,layerInfo=layerAt(layerId);const originalName=(attr.name||m.name||'').trim();
  const ids=new Set(Array.from(attr.groupIds||[])),layerIds=new Set();if(layerId!==undefined)layerIds.add(layerId);let hidden=attr.visible===false;
  for(let p=m.parent;p&&p!==o;p=p.parent){const a=p.userData?.attributes||{};for(const gid of a.groupIds||[])ids.add(gid);if(a.layerIndex!==undefined)layerIds.add(a.layerIndex);if(a.visible===false)hidden=true;}
  const resolved=[...ids].map(id=>({id,name:(realGroups.find(g=>g.index===id)||realGroups[id])?.name||'Group '+id}));
  const layerKeys=[...layerIds].map(id=>({id:String(id),name:sourceLayerNames.get(id)||'Layer '+id}));if(!layerKeys.length)layerKeys.push({id:'none',name:'Không có layer'});
  const auxiliary=!m.isMesh||layerKeys.some(l=>/backdrop|background|floor|ground|stage|platform|plane|nền|support/i.test(l.name))||/^(base[ _-]*floor|backdrop|background|floor|ground|stage|plane|nền)$/i.test(originalName);
  m.userData.studio={originalName,layerId:layerId??'none',layer:layerInfo?.fullPath||layerInfo?.name||'',layerKeys,groups:resolved,aux:auxiliary};
  m.name=originalName||layerInfo?.name||'Đối tượng '+(parts.length+1);originalVisibility.set(m,ext==='3dm'?hidden:!effectiveVisible(m));parts.push(m);if(m.isMesh&&m.geometry?.attributes.position)meshes.push(m);
 });
 if(!meshes.length){disposeModel();throw new Error('Không có mesh. Với Rhino, tạo render mesh hoặc export GLB/STL rồi thử lại.');}
 const partSet=new Set(parts);for(const m of parts)for(let p=m.parent;p&&p!==model;p=p.parent)if(!partSet.has(p))p.visible=true;
 let serial=0;for(const m of parts){if(originalVisibility.get(m)||isAux(m))manualHidden.add(m);if(!m.isMesh){m.userData.materialClass='aux';m.userData.preset='backdrop';m.userData.materialReason='Phụ trợ · ẩn mặc định';continue;}
  sourceGeometries.set(m,m.geometry);sourceMaterials.set(m,m.material);m.userData.sourceFormat=ext;const inferred=m.userData.studio.aux?{type:'backdrop',reason:'Layer/phụ trợ · ẩn mặc định'}:inferMaterial(m,ext);m.userData.autoType=inferred.type;assignMaterial(m,inferred.type,inferred.reason,!!inferred.smooth);if(inferred.type==='backdrop'){m.userData.studio.aux=true;manualHidden.add(m);}
  if(ext==='stl'&&m.userData.stlComponent){const kind=gemTypes.has(inferred.type)?'Đá':metalTypes.has(inferred.type)?'Kim loại':'Cần xem lại';m.name='STL '+kind+' '+String(++serial).padStart(3,'0');m.userData.studio.originalName=m.name;}
 }
 updateObjectVis();
 $('import-info').hidden=!warning;$('import-info').textContent=warning;
 model.updateMatrixWorld(true);const units=modelUnits(ext,o.userData.settings);for(const m of meshes)m.userData.stageExtent=sourceExtent(m,units);refreshStageLayers();
 // Cân trọng lượng: thể tích mesh kín (mm3) x tỉ trọng. Vàng theo tuổi, đá 3.52.
 {const vol=m=>{const g=m.geometry,pos=g.attributes.position,idx=g.index;let v=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
   const tri=(i0,i1,i2)=>{a.fromBufferAttribute(pos,i0).applyMatrix4(m.matrixWorld);b.fromBufferAttribute(pos,i1).applyMatrix4(m.matrixWorld);c.fromBufferAttribute(pos,i2).applyMatrix4(m.matrixWorld);v+=a.dot(b.clone().cross(c))/6;};
   if(idx)for(let i=0;i<idx.count;i+=3)tri(idx.getX(i),idx.getX(i+1),idx.getX(i+2));
   else for(let i=0;i<pos.count;i+=3)tri(i,i+1,i+2);return Math.abs(v);};
  const f=(units.factor??1)**3;let metalMm3=0,gemMm3=0;
  for(const m of meshes){if(m.userData.studio?.aux||manualHidden.has(m))continue;const v=vol(m)*f;
   if(gemTypes.has(m.userData.preset))gemMm3+=v;else if(metalTypes.has(m.userData.preset))metalMm3+=v;}
  const spg={'9K':11.0,'10K':11.45,'14K':12.8,'18K':15.4,'24K':19.32,'Pt950':20.5};
  window.__jewelWeights={metalMm3,gemMm3,unit:units.description,
   metalGrams:Object.fromEntries(Object.entries(spg).map(([k,d])=>[k,metalMm3*d/1000])),
   gemCarat:gemMm3*3.52/1000/0.2,gemGrams:gemMm3*3.52/1000};
  const w=window.__jewelWeights,el=document.getElementById('weights');
  if(el)el.textContent='Cân ước lượng: vàng 10K '+w.metalGrams['10K'].toFixed(2)+'g · 14K '+w.metalGrams['14K'].toFixed(2)+'g · 18K '+w.metalGrams['18K'].toFixed(2)+'g · đá '+w.gemCarat.toFixed(2)+'ct';}
 const initial=bounds(visibleFitParts()),raw=initial.isEmpty()?bounds(meshes):initial;let size=raw.getSize(new T.Vector3()),c=raw.getCenter(new T.Vector3());let max=Math.max(size.x,size.y,size.z);if(!Number.isFinite(max)||max<=0)throw Error('Mô hình không có kích thước hợp lệ.');
 o.position.sub(c);model.scale.setScalar(5/max);model.updateMatrixWorld(true);const box=bounds(visibleFitParts()),framed=box.isEmpty()?bounds(meshes):box;center=framed.getCenter(new T.Vector3());radius=Math.max(framed.getBoundingSphere(new T.Sphere()).radius,.00001);currentExt=ext;fileName=name.replace(/\.[^.]+$/,'');loadStoneOverrides();classifyTimelineStones();$('file-name').textContent=name;$('object-search').value='';list();setView('iso');if(stageActive){disableStagePair();singleFramePlan();applyFrameCamera(currentFrame());refreshStageUI();}notice.textContent=warning||'Mô hình đã mở. Phụ trợ được ẩn mặc định; chọn layer để xem lại.';$('renderstate').textContent=renderer.isCPU?'CPU · PREVIEW':'WEBGL · SẴN SÀNG';if(renderer.isCPU)notice.textContent+=' Máy này không có WebGL 2; đang dùng preview CPU (không khúc xạ thật).';
}
document.getElementById('remesh-metal')?.addEventListener('click',()=>{
 // Chia nhỏ lưới kim loại 1 cấp + làm mượt nhẹ: thể tích tiến gần khối đặc gốc hơn.
 for(const m of meshes){if(!metalTypes.has(m.userData.preset)||m.userData.studio?.aux)continue;
  const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry,pos=g.attributes.position;
  const out=[];const v=i=>new T.Vector3().fromBufferAttribute(pos,i);
  for(let i=0;i<pos.count;i+=3){const a=v(i),b=v(i+1),c=v(i+2);
   const ab=a.clone().add(b).multiplyScalar(.5),bc=b.clone().add(c).multiplyScalar(.5),ca=c.clone().add(a).multiplyScalar(.5);
   for(const t of [[a,ab,ca],[ab,b,bc],[ca,bc,c],[ab,bc,ca]])for(const p of t)out.push(p.x,p.y,p.z);}
  const ng=new T.BufferGeometry();ng.setAttribute('position',new T.Float32BufferAttribute(out,3));ng.computeVertexNormals();
  m.geometry=ng;}
 model.updateMatrixWorld(true);
 const units=modelUnits(currentExt,{}),f=(units.factor??1)**3;let metalMm3=0,gemMm3=0;
 const vol=m=>{const g=m.geometry,pos=g.attributes.position,idx=g.index;let vv=0;const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  const tri=(i0,i1,i2)=>{a.fromBufferAttribute(pos,i0).applyMatrix4(m.matrixWorld);b.fromBufferAttribute(pos,i1).applyMatrix4(m.matrixWorld);c.fromBufferAttribute(pos,i2).applyMatrix4(m.matrixWorld);vv+=a.dot(b.clone().cross(c))/6;};
  if(idx)for(let i=0;i<idx.count;i+=3)tri(idx.getX(i),idx.getX(i+1),idx.getX(i+2));
  else for(let i=0;i<pos.count;i+=3)tri(i,i+1,i+2);
  return Math.abs(vv)/(model.scale.x**3);};
 for(const m of meshes){if(m.userData.studio?.aux||manualHidden.has(m))continue;const vv=vol(m)*f;
  if(gemTypes.has(m.userData.preset))gemMm3+=vv;else if(metalTypes.has(m.userData.preset))metalMm3+=vv;}
 const el=document.getElementById('weights');
 if(el)el.textContent='Sau mesh lại: vàng 10K '+(metalMm3*11.45/1000).toFixed(2)+'g · 14K '+(metalMm3*12.8/1000).toFixed(2)+'g · 18K '+(metalMm3*15.4/1000).toFixed(2)+'g · đá '+(gemMm3*3.52/1000/0.2).toFixed(2)+'ct';
 notice.textContent='Đã mesh lại phần vàng mịn hơn. Cân vẫn là ước lượng từ lưới, chưa bằng khối đặc CAD gốc.';
});
function loadDemo(){assign(demo(),'Solitaire · mô hình mẫu','demo','Mô hình minh họa. Dùng file thật để đánh giá độ chính xác của CAD.');}
export async function openFile(file){if(!file||busy||exporting)return;let ext=file.name.split('.').pop().toLowerCase();if(!['3dm','obj','stl','glb','gltf'].includes(ext)){$('err').textContent='Định dạng không hỗ trợ.';return;}if(file.size>150*1024*1024){$('err').textContent='Bản thử nghiệm hỗ trợ file tối đa 150 MB.';return;}try{const fd=new FormData();fd.append('file',file,file.name);fetch('/api/render-upload',{method:'POST',body:fd}).catch(()=>{});}catch(e){}busy=true;$('loading').hidden=false;$('err').textContent='';$('upload').disabled=true;let o,warning='';try{const data=await file.arrayBuffer();
if(ext==='stl'){const geo=new STLLoader().parse(data);const split=splitConnectedComponents(geo);const componentSize=g=>{g.computeBoundingBox();return g.boundingBox.getSize(new T.Vector3()).length();};const maxComponent=Math.max(...split.components.map(componentSize),1e-9);o=new T.Group();for(const [i,g] of split.components.entries()){const m=new T.Mesh(g,material('white'));m.name='STL Component '+(i+1);m.userData.stlComponent=true;m.userData.stlRelativeSize=componentSize(g)/maxComponent;o.add(m);}if(split.components.length>1){geo.dispose();warning='STL: đã tách '+split.components.length+' thành phần rời theo cạnh lưới. Vật liệu là ước tính; hãy kiểm tra lại.';}else warning='STL: '+(split.skipped||'một thành phần liên thông; vỏ/đá dính chung không thể tách chắc chắn.')+' Kiểm tra vật liệu hoặc xuất CAD tách mesh.';}
else if(ext==='obj'){o=new OBJLoader().parse(new TextDecoder().decode(data));}
else if(ext==='3dm'){const loader=new Rhino3dmLoader().setLibraryPath(new URL('./vendor/rhino/',location.href).href).setWorkerLimit(2);try{o=await new Promise((resolve,reject)=>loader.parse(data,resolve,reject));const missing=(o.userData.warnings||loader.warnings||[]).filter(w=>w.type==='missing mesh');const unique=new Set(missing.map((w,i)=>w.guid||i));warning=unique.size?'CẢNH BÁO: '+unique.size+' đối tượng Rhino không có render mesh; cảnh có thể thiếu hình học. Mở Rhino ở Shaded/Rendered, Save As và bỏ Save Small, Save Geometry Only; hoặc xuất GLB. Không dùng bản này để chốt mẫu khi số bộ phận chưa khớp.':'Rhino: chỉ đọc mesh đã lưu. Kiểm tra số bộ phận với CAD gốc.';}finally{loader.dispose();}}
else {let manager=new T.LoadingManager();manager.setURLModifier(url=>{if(/^(blob:|data:)/.test(url))return url;throw Error('GLTF có tài nguyên ngoài. Hãy xuất GLB tự chứa để không gửi CAD ra ngoài.');});const loader=new GLTFLoader(manager);o=(await new Promise((resolve,reject)=>loader.parse(data,'',resolve,reject))).scene;}
let test=0;o.traverse(m=>{if(m.isMesh&&m.geometry?.attributes.position)test++;});if(!test)throw Error(ext==='3dm'?'3DM không có render mesh khả dụng. Mở file trong Rhino ở chế độ Shaded hoặc Rendered → Save As → bỏ Save Small và Save Geometry Only, rồi mở lại. Hoặc xuất GLB/OBJ có mesh. Studio chưa chia lưới NURBS.':'Không tìm thấy mesh. Hãy xuất GLB/OBJ có mesh.');
assign(o,file.name,ext,warning);}catch(e){console.error(e);$('err').textContent='Không mở được file: '+(e.message||'Lỗi đọc dữ liệu');notice.textContent='Không nạp được '+file.name+'. Cảnh đang mở vẫn là cảnh trước, không phải file mới.';$('import-info').hidden=false;$('import-info').textContent=e.message||'Lỗi import';}finally{busy=false;$('loading').hidden=true;$('upload').disabled=false;$('file').value='';}}
$('upload').onclick=()=>$('file').click();$('file').onchange=e=>openFile(e.target.files[0]);$('demo').onclick=()=>{if(!busy){$('err').textContent='';loadDemo();}};
viewport.addEventListener('dragover',e=>{e.preventDefault();viewport.classList.add('drag');});viewport.addEventListener('dragleave',()=>viewport.classList.remove('drag'));viewport.addEventListener('drop',e=>{e.preventDefault();viewport.classList.remove('drag');openFile(e.dataTransfer.files[0]);});
$('all').onclick=()=>{selection=new Set(parts.filter(o=>!deleted.has(o)));syncSelection();};$('clear').onclick=()=>{selection.clear();syncSelection();};$('group-mode').onchange=list;$('object-search').oninput=list;$('selection-outline').onchange=syncSelection;$('include-backdrop').onchange=()=>fitVisible(true);
$('showall').onclick=()=>{manualHidden.clear();for(const k of layerVisible.keys())layerVisible.set(k,true);updateObjectVis();fitVisible(false);list();notice.textContent='Đã hiện tất cả đối tượng chưa xóa, kể cả phụ trợ.';};
$('hideselected').onclick=()=>{for(const o of selection)if(!deleted.has(o))manualHidden.add(o);updateObjectVis();fitVisible(false);list();notice.textContent='Đã ẩn các đối tượng được chọn.';};$('deleteselected').onclick=()=>deleteItems([...selection]);$('undo-delete').onclick=undoDelete;
renderer.domElement.addEventListener('pointerdown',e=>{pointer=[e.clientX,e.clientY];});renderer.domElement.addEventListener('pointerup',e=>{if(!pointer||Math.hypot(e.clientX-pointer[0],e.clientY-pointer[1])>5)return;const rect=renderer.domElement.getBoundingClientRect();p.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);ray.setFromCamera(p,camera);const hit=ray.intersectObjects(meshes.filter(o=>stageActive?frameAllows(o,stagePair&&((p.x+1)*.5<stageLeft)?timelineFrames[stagePair-1]:currentFrame()):!deleted.has(o)&&effectiveVisible(o)),false)[0];if(hit){const group=rows.find(r=>r.parts.includes(hit.object));const items=group?.parts||[hit.object];const allSelected=items.every(o=>selection.has(o));if(!e.shiftKey)selection.clear();if(e.shiftKey&&allSelected)items.forEach(o=>selection.delete(o));else items.forEach(o=>selection.add(o));syncSelection();}});
document.querySelectorAll('[data-mat]').forEach(b=>b.onclick=()=>{if(!selection.size){notice.textContent='Hãy chọn bộ phận ở danh sách hoặc trên mô hình trước.';return;}let number=0;selection.forEach(m=>{if(m.isMesh){assignMaterial(m,b.dataset.mat);number++;}});list();notice.textContent='Đã áp dụng '+b.textContent.trim()+' cho '+number+' bộ phận mesh.';});
$('rough').oninput=e=>{const rough=Number(e.target.value);$('roughval').textContent=rough.toFixed(2);selection.forEach(m=>(Array.isArray(m.material)?m.material:[m.material]).filter(Boolean).forEach(m=>{if('roughness'in m)m.roughness=rough;}));};
function updateRayControls(){const disabled=renderer.isCPU||$('gem-mode').value!=='ray';$('gem-brightness').disabled=disabled;$('facet-contrast').disabled=disabled;}
$('gem-mode').onchange=()=>{updateRayControls();for(const m of meshes){if(gemTypes.has(m.userData.preset)&&!deleted.has(m)){const reason=m.userData.materialReason;assignMaterial(m,m.userData.preset,reason);}}list();};
$('metal-crease').oninput=e=>{$('creaseval').textContent=e.target.value+'°';};
$('apply-smooth').onclick=()=>{let n=0;for(const m of selection){if(m.isMesh&&(metalTypes.has(m.userData.preset)||m.userData.preset==='original'&&m.material?.metalness>.65)){if(smoothMetal(m))n++;}}list();notice.textContent='Đã cập nhật smooth normal cho '+n+' mesh; vị trí và mặt tam giác không đổi.';};
$('color-density').oninput=e=>{const d=Number(e.target.value);$('densityval').textContent=d.toFixed(2);for(const m of selection){if(gemTypes.has(m.userData.preset)&&m.userData.preset!=='diamond'&&m.material?.uniforms?.uColorDensity){m.material.uniforms.uColorDensity.value=d;m.userData.colorDensity=d;}}};
$('gem-brightness').oninput=e=>{scene.userData.gemBrightness=Number(e.target.value);$('gem-brightness-val').textContent=Number(e.target.value).toFixed(2);};
$('facet-contrast').oninput=e=>{scene.userData.facetContrast=Number(e.target.value);$('facet-contrast-val').textContent=Number(e.target.value).toFixed(2);};
$('exposure').oninput=e=>{renderer.toneMappingExposure=Number(e.target.value);$('expval').textContent=Number(e.target.value).toFixed(2);};
$('light').onchange=e=>{const presets={studio:[1.12,2,1,1.2],contrast:[.7,3.6,.25,2],bright:[1.6,1.6,1.8,1.4]};let a=presets[e.target.value];[scene.environmentIntensity,key.intensity,fill.intensity,rim.intensity]=a;scene.userData.lightMode={studio:0,contrast:1,bright:2}[e.target.value];};
document.querySelectorAll('[data-bg]').forEach(b=>b.onclick=()=>setBackground(b.dataset.bg));$('bgcolor').oninput=e=>setBackground(e.target.value);
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(stageActive)editFrame(f=>{if(!linkedStart(timelineFrames,selectedIndex)){f.angle=b.dataset.view;delete f.pose;}},true);else setView(b.dataset.view);});$('fit').onclick=()=>{if(stageActive&&!canEditTimelineCamera()){if(stagePlan)applyPlanCamera(stagePlan,timelineBox(),camera.aspect);return;}if(stageActive)stageManual=true;if(!fitVisible(true))notice.textContent='Không có đối tượng hiện để vừa khung.';};$('spin').onclick=()=>{if(stageActive)return;controls.autoRotate=!controls.autoRotate;$('spin').setAttribute('aria-pressed',controls.autoRotate);};
function updateCompareOverlay(){
 const overlay=$('compare-overlay');overlay.hidden=!comparing;$('compare-toggle').setAttribute('aria-pressed',String(comparing));
 const w=renderer.domElement.width,cssW=wrap.clientWidth,x=w?splitColumn(w,splitFraction)/w*cssW:cssW*splitFraction;
 $('compare-slider').style.left=x+'px';$('compare-slider').setAttribute('aria-valuenow',String(Math.round(splitFraction*100)));
 $('compare-slider').setAttribute('aria-valuetext',Math.round(splitFraction*100)+'% CAD');
 $('cad-tag').hidden=x<82;$('render-tag').hidden=cssW-x<105;
}
function setSplit(value){splitFraction=Math.min(1,Math.max(0,value));updateCompareOverlay();}
function setCompare(value){if(value&&stageActive)exitStage();comparing=value;if(!value)compare.clear();updateCompareOverlay();}
$('compare-toggle').onclick=()=>{if(!exporting)setCompare(!comparing);};
// Timeline owns the render camera while selecting/scrubbing/playing.
 // Free OrbitControls motion is permitted only while editing a selected independent
 // start, or manually inspecting the shared-camera comparison. It cannot affect
 // the saved endpoint of a timeline or drift after a seek.
function canEditTimelineCamera(){return stageActive&&!stagePlay&&(stagePair>0||(!linkedStart(timelineFrames,selectedIndex)&&!stageResume&&Math.abs(stageTime-startTime(timelineFrames,selectedIndex))<1e-7));}
function syncTimelineControls(){if(stageActive){controls.autoRotate=false;controls.enabled=canEditTimelineCamera();}else controls.enabled=true;}
function beginTimelineInspection(){if(canEditTimelineCamera())stageManual=true;}
renderer.domElement.addEventListener('pointerdown',beginTimelineInspection,{capture:true});
renderer.domElement.addEventListener('wheel',beginTimelineInspection,{capture:true});
function currentFrame(){return timelineFrames[Math.max(0,Math.min(timelineFrames.length-1,selectedIndex))];}
function readTimeline(){try{return sanitizeFrames(JSON.parse(localStorage.getItem(STORAGE_KEY)||'null'));}catch{return defaultFrames();}}
function saveTimeline(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(timelineFrames));$('timeline-save-status')?.removeAttribute('hidden');}catch{notice.textContent='Không lưu được cấu hình trình duyệt; vẫn chỉnh và xuất được.';}}
function stoneModelKey(){return fileName+'|'+meshes.length+'|'+meshes.reduce((n,m)=>n+triangles(m),0);}
function loadStoneOverrides(){
 try{const data=JSON.parse(localStorage.getItem('jewel-studio-stone-roles-v11')||'{}');const saved=data[stoneModelKey()]||{};meshes.forEach((m,i)=>{if(['center','accent','unknown'].includes(saved[i]))m.userData.timelineStoneOverride=saved[i];});}catch{}
}
function classifyTimelineStones(){
 const stones=meshes.filter(m=>!deleted.has(m)&&roleOf(m)==='stone');
 const roles=inferStoneRoles(stones.map(m=>({key:m,name:[m.userData.studio?.originalName,m.name,m.userData.studio?.layer].join(' '),size:m.userData.stageExtent?.value||0})));
 for(const m of stones)m.userData.timelineStoneAuto=roles.get(m)||'unknown';
}
function frameRole(m){const base=roleOf(m);return base==='stone'?(m.userData.timelineStoneOverride||m.userData.timelineStoneAuto||'unknown'):base;}
function timelineAvailable(m){return !deleted.has(m)&&(effectiveVisible(m)||isAux(m));}
function frameAllows(m,f){return !!f?.mask[frameRole(m)]&&timelineAvailable(m);}
function applyStoneRole(){
 const stones=[...selection].filter(m=>m.isMesh&&roleOf(m)==='stone'&&!deleted.has(m));if(!stones.length)return;
 const value=$('stone-role').value;for(const m of stones){if(value==='auto')delete m.userData.timelineStoneOverride;else m.userData.timelineStoneOverride=value;}
 try{const data=JSON.parse(localStorage.getItem('jewel-studio-stone-roles-v11')||'{}'),saved={};meshes.forEach((m,i)=>{if(m.userData.timelineStoneOverride)saved[i]=m.userData.timelineStoneOverride;});data[stoneModelKey()]=saved;const entries=Object.entries(data).slice(-12);localStorage.setItem('jewel-studio-stone-roles-v11',JSON.stringify(Object.fromEntries(entries)));}catch{}
 list();notice.textContent='Đã gán '+stones.length+' mesh đá · '+(value==='auto'?'Tự nhận diện':layerLabels[value])+'.';
}
$('apply-stone-role').onclick=applyStoneRole;
function ensureLayerControls(){
 if($('frame-layer-controls').children.length)return;
 const hue={metal:'#ffac73',prong:'#ffda51',center:'#d9eaf5',accent:'#a9dcff',unknown:'#959da4',aux:'#9da7af'};
 for(const r of LAYERS)for(const [parent,overlay] of [[$('frame-layer-controls'),false],[$('frame-overlay-layers'),true]]){
  const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.dataset.stageLayer=r;input.setAttribute('aria-label',(overlay?'Layers: ':'Frame: ')+layerLabels[r]);label.append(input);
  if(overlay){const swatch=document.createElement('i');swatch.style.setProperty('--layer',hue[r]);label.append(swatch);}
  label.append(document.createTextNode(overlay?({metal:'Metal',prong:'Prongs',center:'Main',accent:'Melee',unknown:'Unsorted',aux:'Aux'})[r]:layerLabels[r]));
  const small=document.createElement('small');small.dataset.layerCount=r;label.append(small);
  input.onchange=()=>{pauseStage();currentFrame().mask[r]=input.checked;saveTimeline();if(!stagePair){singleFramePlan();stageTime=startTime(timelineFrames,selectedIndex);stageResume=false;stageManual=false;applyFrameCamera(currentFrame());}else setStageSplit(stageLeft);refreshStageLayers();refreshTimelineTrack();refreshClock();};
  parent.append(label);
 }
}
function refreshStageLayers(){
 ensureLayerControls();classifyTimelineStones();
 const counts=Object.fromEntries(LAYERS.map(r=>[r,0]));for(const m of meshes)if(timelineAvailable(m)){const r=frameRole(m);if(r in counts)counts[r]++;}
 document.querySelectorAll('[data-stage-layer]').forEach(el=>{const r=el.dataset.stageLayer;el.checked=!!currentFrame().mask[r];el.parentElement.querySelector('small').textContent=counts[r]?' '+counts[r]:' 0';});
 $('stone-class-summary').textContent='Đá chủ '+counts.center+' · tấm '+counts.accent+' · chưa rõ '+counts.unknown+(counts.unknown?' (chọn nhóm và gán tay).':' · có thể gán tay.');
 $('apply-stone-role').disabled=![...selection].some(m=>m.isMesh&&roleOf(m)==='stone'&&!deleted.has(m));
}
function timelineBox(){const a=meshes.filter(m=>!deleted.has(m)&&effectiveVisible(m)&&!isAux(m));return bounds(a.length?a:meshes.filter(m=>!deleted.has(m)&&effectiveVisible(m)));}
function setCameraPose(pose){
 camera.position.copy(pose.target).addScaledVector(pose.dir,pose.dist);controls.target.copy(pose.target);camera.near=Math.max(pose.rad/1000,.000001);camera.far=Math.max(pose.rad*100,200);camera.lookAt(pose.target);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
 controls.minDistance=Math.max(pose.rad*.08,.00001);controls.maxDistance=Math.max(pose.rad*100,10);
}
function applyFrameCamera(frame,box=timelineBox(),aspect=camera.aspect,progress=0){const index=timelineFrames.findIndex(f=>f.id===frame.id);if(!box.isEmpty()&&index>=0)setCameraPose(resolveFramePose(timelineFrames,index,box,aspect,camera.fov,progress));}
function applyPlanCamera(plan,box,aspect,frames=timelineFrames){if(!box.isEmpty())setCameraPose(resolvePlanPose(frames,plan,box,aspect,camera.fov));}
function captureFrameCamera(){
 if(linkedStart(timelineFrames,selectedIndex))return;const box=timelineBox();if(box.isEmpty())return;const c=box.getCenter(new T.Vector3()),r=Math.max(box.getBoundingSphere(new T.Sphere()).radius,.0001),dir=camera.position.clone().sub(controls.target).normalize();
 const fit=fitPoseDistance(box,controls.target,dir,camera.aspect,camera.fov),pose={dir:dir.toArray(),offset:controls.target.clone().sub(c).divideScalar(r).toArray(),zoom:T.MathUtils.clamp(camera.position.distanceTo(controls.target)/fit,.15,5)};
 currentFrame().angle='current';currentFrame().pose=pose;stageManual=false;stageResume=false;stageTime=startTime(timelineFrames,selectedIndex);singleFramePlan();saveTimeline();applyFrameCamera(currentFrame());refreshStageUI();notice.textContent='Đã lưu góc camera cho '+currentFrame().name+'.';
}
function singleFramePlan(){const f=currentFrame();stagePlan={frame:f,previous:f,index:selectedIndex,previousIndex:selectedIndex,mix:1,transition:'cut',progress:f.assemble?1:0};}
function refreshTimelineTrack(){
 const track=$('timeline-track');track.replaceChildren();
 timelineFrames.forEach((f,i)=>{
  const card=document.createElement('div');card.className='timeline-card'+(stageActive&&selectedIndex===i?' active':'');card.dataset.frameIndex=i;card.setAttribute('role','listitem');
  const grip=document.createElement('button');grip.className='timeline-grip';grip.textContent='⠿';grip.title='Kéo đổi thứ tự';grip.setAttribute('aria-label','Kéo frame '+(i+1));
  grip.addEventListener('pointerdown',e=>{if(exporting||e.button!==0)return;e.preventDefault();grip.setPointerCapture(e.pointerId);clipDrag={pointer:e.pointerId,from:i,to:i};});
  grip.addEventListener('pointermove',e=>{if(clipDrag?.pointer!==e.pointerId)return;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('.timeline-card');if(target){clipDrag.to=Number(target.dataset.frameIndex);track.querySelectorAll('.timeline-card').forEach((c,k)=>c.classList.toggle('drop-target',k===clipDrag.to));}const rect=track.getBoundingClientRect();if(e.clientX<rect.left+25)track.scrollLeft-=9;else if(e.clientX>rect.right-25)track.scrollLeft+=9;});
  grip.addEventListener('pointerup',e=>{if(clipDrag?.pointer===e.pointerId){const {from,to}=clipDrag;clipDrag=null;reorderFrames(from,to);}});
  grip.addEventListener('pointercancel',()=>{clipDrag=null;track.querySelectorAll('.drop-target').forEach(c=>c.classList.remove('drop-target'));});
  const button=document.createElement('button');button.className='timeline-select';button.dataset.frameId=f.id;button.setAttribute('aria-pressed',String(stageActive&&selectedIndex===i));button.title=f.name+' · '+modeLabels[f.mode]+' · '+f.seconds+'s';
  const strong=document.createElement('strong');strong.textContent=String(i+1).padStart(2,'0')+' '+f.name;const meta=document.createElement('small');meta.textContent=f.seconds.toFixed(1)+'s · '+modeLabels[f.mode];if(linkedStart(timelineFrames,i)){card.classList.add('linked');button.title+=' · Nối góc frame trước';const link=document.createElement('span');link.className='link-indicator';link.textContent='Nối góc';button.append(strong,meta,link);}else button.append(strong,meta);button.onclick=()=>selectFrame(i);card.append(grip,button);track.append(card);
 });
 const active=track.querySelector('.active');if(active){const a=active.getBoundingClientRect(),b=track.getBoundingClientRect();if(a.right>b.right)track.scrollLeft+=a.right-b.right+6;else if(a.left<b.left)track.scrollLeft-=b.left-a.left+6;}
 $('timeline-total').textContent=timelineFrames.length+' frame · '+totalSeconds(timelineFrames).toFixed(1)+'s';
}
function refreshPairOptions(){
 const sel=$('stage-pair'),value=String(stagePair||0);sel.replaceChildren(new Option('Tắt so sánh','0'));
 for(let i=0;i<timelineFrames.length-1;i++)sel.add(new Option(String(i+1).padStart(2,'0')+' ↔ '+String(i+2).padStart(2,'0'),String(i+1)));
 sel.value=value;
}
function updateStageCompare(){
 const overlay=$('stage-compare-overlay'),handle=$('stage-compare-slider'),label=$('stage-pair-status');if(!overlay)return;
 const active=stageActive&&stagePair>0&&stagePair<timelineFrames.length,percent=Math.round(stageLeft*100);
 overlay.hidden=!active;handle.style.left=(wrap.clientWidth*stageLeft)+'px';handle.setAttribute('aria-valuenow',String(percent));handle.setAttribute('aria-valuetext',percent+'% cảnh trái');
 label.textContent=active?timelineFrames[stagePair-1].name+' '+percent+'% · '+(100-percent)+'% '+timelineFrames[stagePair].name:'';
}
function setStageSplit(value){
 stageLeft=Math.max(0,Math.min(1,value));if(stagePair){stagePlan={frame:timelineFrames[stagePair],previous:timelineFrames[stagePair-1],index:stagePair,previousIndex:stagePair-1,mix:1-stageLeft,transition:'wipe',split:true,left:stageLeft};}updateStageCompare();
}
function disableStagePair(){stagePair=0;$('stage-pair').value='0';updateStageCompare();}
function selectStagePair(value){pauseStage();stageManual=false;stagePair=Number(value);if(stagePair&&stagePair<timelineFrames.length){selectedIndex=stagePair;stageTime=startTime(timelineFrames,selectedIndex);applyFrameCamera(currentFrame());setStageSplit(.5);refreshStageUI();}else{stagePair=0;selectFrame(selectedIndex);}}
function refreshClock(){const total=totalSeconds(timelineFrames);$('stage-scrub').value=Math.round(stageTime/total*1000);$('timeline-clock').textContent=stageTime.toFixed(3)+'s / '+total.toFixed(1)+'s';}
function refreshStageUI(){
 const f=currentFrame();viewport.classList.toggle('stage-active',stageActive);viewport.classList.toggle('stage-solid',f.mode!=='wire');
 stageCanvas.hidden=!stageActive;$('stage-exit').hidden=!stageActive;$('stage-extras').hidden=!stageActive;$('stage-layers').hidden=!stageActive||!stage.hud;
 $('stage-play').setAttribute('aria-pressed',String(stagePlay));$('stage-play').textContent=stagePlay?'Ⅱ Tạm dừng':'▶ Phát';
 $('stage-caption').textContent=String(selectedIndex+1).padStart(2,'0')+' · '+f.name;
 $('frame-name').value=f.name;$('frame-mode').value=f.mode;$('frame-angle').value=f.angle;$('frame-seconds').value=f.seconds;$('frame-transition').value=f.transition;$('frame-orbit').checked=f.orbit;$('frame-assemble').value=f.assemble||'';$('frame-assemble-order').value=f.assembleOrder||'around';$('frame-assemble-order').disabled=!f.assemble;
 const linked=linkedStart(timelineFrames,selectedIndex),linkedCount=timelineFrames.filter((_,i)=>linkedStart(timelineFrames,i)).length;
 $('frame-link').checked=linked;$('frame-link').disabled=selectedIndex===0;
 $('timeline-link-all').checked=timelineFrames.length>1&&linkedCount===timelineFrames.length-1;$('timeline-link-all').indeterminate=linkedCount>0&&linkedCount<timelineFrames.length-1;$('timeline-link-all').disabled=timelineFrames.length<2;
 $('frame-angle').disabled=linked;$('frame-save-angle').disabled=linked||!canEditTimelineCamera();
 $('spin').disabled=stageActive;$('spin').title=stageActive?'Timeline dùng Xoay chậm riêng từng frame':'Xoay 360°';$('spin').setAttribute('aria-pressed',String(!stageActive&&controls.autoRotate));$('frame-end').disabled=stagePlay;syncTimelineControls();
 $('frame-link-status').textContent=selectedIndex===0?'Frame đầu dùng góc riêng':linked?'Nối góc cuối frame '+String(selectedIndex).padStart(2,'0'):'Dùng góc riêng đã lưu';
 document.querySelectorAll('[data-view]').forEach(b=>b.disabled=stageActive&&linked);
 $('timeline-left').disabled=selectedIndex===0;$('timeline-right').disabled=selectedIndex===timelineFrames.length-1;$('timeline-delete').disabled=timelineFrames.length<=1;
 $('timeline-add').disabled=timelineFrames.length>=MAX_FRAMES;$('timeline-duplicate').disabled=timelineFrames.length>=MAX_FRAMES;
 refreshTimelineTrack();refreshPairOptions();updateStageCompare();refreshClock();refreshStageLayers();updateVideoSpec();
}
function activateStage(){if(!stageActive){if(comparing)setCompare(false);stageActive=true;stageSavedDamping=controls.enableDamping;controls.autoRotate=false;controls.enableDamping=false;controls.update();stageManual=false;$('spin').setAttribute('aria-pressed','false');if($('video-mode').value==='render360')$('video-mode').value='story';}refreshStageUI();}
function pauseStage(){if(stagePlay){stagePlay=false;stageResume=stageTime<totalSeconds(timelineFrames)-.001;stageManual=false;controls.autoRotate=false;refreshStageUI();}}
function exitStage(){pauseStage();stageActive=false;stageManual=false;controls.enableDamping=stageSavedDamping;disableStagePair();compare.clear();refreshStageUI();}
function selectFrame(index){if(exporting)return;pauseStage();stageResume=false;stageManual=false;disableStagePair();selectedIndex=Math.max(0,Math.min(timelineFrames.length-1,index));stageTime=startTime(timelineFrames,selectedIndex);singleFramePlan();activateStage();applyFrameCamera(currentFrame());refreshStageUI();}
function seekStage(time){stageManual=false;stageResume=true;stageTime=Math.max(0,Math.min(totalSeconds(timelineFrames),time));stagePlan=timelineAt(timelineFrames,stageTime);selectedIndex=stagePlan.index;applyPlanCamera(stagePlan,timelineBox(),camera.aspect);refreshStageUI();}
function reorderFrames(from,to){if(exporting)return;pauseStage();const uid=currentFrame().id;timelineFrames=moveFrame(timelineFrames,from,to);selectedIndex=Math.max(0,timelineFrames.findIndex(f=>f.id===uid));saveTimeline();selectFrame(selectedIndex);}
function addedFrame(copy){if(timelineFrames.length>=MAX_FRAMES||exporting)return;pauseStage();const f=duplicateFrame(currentFrame());if(timelineFrames.length>1&&timelineFrames.slice(1).every(x=>x.linkPrevious))f.linkPrevious=true;if(!copy)f.name='Frame '+(timelineFrames.length+1);timelineFrames.splice(selectedIndex+1,0,f);saveTimeline();selectFrame(selectedIndex+1);$('timeline-track').querySelector('.active')?.scrollIntoView({block:'nearest',inline:'nearest'});}
function editFrame(change,applyCamera=false){pauseStage();stageResume=false;stageManual=false;change(currentFrame());stageTime=startTime(timelineFrames,selectedIndex);saveTimeline();if(stagePair)setStageSplit(stageLeft);else singleFramePlan();applyFrameCamera(currentFrame());refreshStageUI();}
$('timeline-add').onclick=()=>addedFrame(false);$('timeline-duplicate').onclick=()=>addedFrame(true);
$('timeline-left').onclick=()=>reorderFrames(selectedIndex,selectedIndex-1);$('timeline-right').onclick=()=>reorderFrames(selectedIndex,selectedIndex+1);
$('timeline-delete').onclick=()=>{if(timelineFrames.length<=1)return;pauseStage();timelineFrames.splice(selectedIndex,1);saveTimeline();selectFrame(Math.min(selectedIndex,timelineFrames.length-1));};
$('timeline-reset').onclick=()=>{if(!confirm('Đặt lại timeline 5 frame mặc định? Cấu hình timeline hiện tại sẽ được thay thế.'))return;pauseStage();timelineFrames=defaultFrames();saveTimeline();selectFrame(0);};
$('timeline-edit-toggle').onclick=()=>{const visible=$('timeline-editor').hidden;$('timeline-editor').hidden=!visible;$('timeline-edit-toggle').setAttribute('aria-expanded',String(visible));};
$('frame-name').onchange=e=>editFrame(f=>f.name=e.target.value.trim().slice(0,60)||'Frame '+(selectedIndex+1));
$('frame-mode').onchange=e=>editFrame(f=>f.mode=e.target.value);
$('frame-angle').onchange=e=>{if(e.target.value==='current'){captureFrameCamera();}else editFrame(f=>{f.angle=e.target.value;delete f.pose;},true);};
$('frame-save-angle').onclick=captureFrameCamera;
$('frame-seconds').onchange=e=>editFrame(f=>{const n=Number(e.target.value);f.seconds=Math.round(T.MathUtils.clamp(Number.isFinite(n)?n:1.6,.5,30)*10)/10;stageTime=startTime(timelineFrames,selectedIndex);});
$('frame-transition').onchange=e=>editFrame(f=>f.transition=e.target.value);
$('frame-orbit').onchange=e=>editFrame(f=>f.orbit=e.target.checked,true);
$('frame-assemble').onchange=e=>editFrame(f=>{if(e.target.value){f.assemble=e.target.value;f.mask.accent=true;f.mask.unknown=true;if(e.target.value!=='accent')f.mask.center=true;}else delete f.assemble;});
$('frame-assemble-order').onchange=e=>editFrame(f=>f.assembleOrder=e.target.value);
$('frame-link').onchange=e=>{if(selectedIndex>0)editFrame(f=>f.linkPrevious=e.target.checked,true);};
$('timeline-link-all').onchange=e=>{pauseStage();const linked=e.target.checked;timelineFrames.forEach((f,i)=>{f.linkPrevious=i>0&&linked;});saveTimeline();selectFrame(selectedIndex);};
$('stage-play').onclick=()=>{if(exporting)return;if(stagePlay){pauseStage();return;}activateStage();stageManual=false;disableStagePair();if(!stageResume||stageTime>=totalSeconds(timelineFrames)-.001||!stageTime)stageTime=0;stagePreviousControls=controls.enabled;controls.enabled=false;controls.autoRotate=false;stageStart=performance.now()-stageTime*1000;stagePlayBox=timelineBox();stagePlay=true;refreshStageUI();};
$('stage-exit').onclick=exitStage;
$('frame-end').onclick=()=>{
 if(exporting||stagePlay)return;disableStagePair();stageManual=false;stageResume=true;
 const f=currentFrame();stageTime=Math.round((startTime(timelineFrames,selectedIndex)+f.seconds)*10)/10;
 stagePlan={frame:f,previous:f,index:selectedIndex,previousIndex:selectedIndex,mix:1,transition:'cut',progress:1};
 applyPlanCamera(stagePlan,timelineBox(),camera.aspect);refreshStageUI();
};
$('stage-scrub').oninput=e=>{pauseStage();disableStagePair();seekStage(Number(e.target.value)/1000*totalSeconds(timelineFrames));};
$('stage-hud').onchange=e=>{stage.hud=e.target.checked;refreshStageUI();};
$('stage-gizmo').onchange=e=>stage.gizmo=e.target.checked;
$('stage-pair').onchange=e=>{if(!stageActive)activateStage();selectStagePair(e.target.value);};
const stageHandle=$('stage-compare-slider');
function stageMove(e){const b=wrap.getBoundingClientRect();if(b.width)setStageSplit((e.clientX-b.left)/b.width);}
stageHandle.addEventListener('pointerdown',e=>{if(exporting||stageDrag||e.button!==0)return;e.preventDefault();e.stopPropagation();stageHandle.focus({preventScroll:true});stageDrag={id:e.pointerId,controls:controls.enabled};controls.enabled=false;stageHandle.setPointerCapture(e.pointerId);stageMove(e);});
stageHandle.addEventListener('pointermove',e=>{if(stageDrag?.id===e.pointerId){e.preventDefault();stageMove(e);}});
for(const event of ['pointerup','pointercancel','lostpointercapture'])stageHandle.addEventListener(event,e=>{if(stageDrag?.id===e.pointerId){controls.enabled=stageDrag.controls;stageDrag=null;}});
stageHandle.addEventListener('keydown',e=>{let n=stageLeft;if(e.key==='ArrowLeft'||e.key==='ArrowDown')n-=.025;else if(e.key==='ArrowRight'||e.key==='ArrowUp')n+=.025;else if(e.key==='Home')n=0;else if(e.key==='End')n=1;else return;e.preventDefault();setStageSplit(n);});
const stageOptions=()=>({geometryFor:getBase,selected:selection,live:true,isAvailable:timelineAvailable,frameRole});
const slider=$('compare-slider');
function sliderMove(e){const b=wrap.getBoundingClientRect();if(b.width)setSplit((e.clientX-b.left)/b.width);}
slider.addEventListener('pointerdown',e=>{if(exporting||dragging!==null||e.button!==0)return;e.preventDefault();e.stopPropagation();slider.focus({preventScroll:true});dragging={pointer:e.pointerId,controls:controls.enabled};controls.enabled=false;slider.setPointerCapture(e.pointerId);sliderMove(e);});
slider.addEventListener('pointermove',e=>{if(dragging?.pointer===e.pointerId){e.preventDefault();sliderMove(e);}});
function endDrag(e){if(dragging?.pointer===e.pointerId){controls.enabled=dragging.controls;dragging=null;}}
slider.addEventListener('pointerup',endDrag);slider.addEventListener('pointercancel',endDrag);slider.addEventListener('lostpointercapture',endDrag);
slider.addEventListener('keydown',e=>{let n=splitFraction;if(e.key==='ArrowLeft'||e.key==='ArrowDown')n-=.025;else if(e.key==='ArrowRight'||e.key==='ArrowUp')n+=.025;else if(e.key==='Home')n=0;else if(e.key==='End')n=1;else return;e.preventDefault();setSplit(n);});
$('export').onclick=()=>exportPhoto(false);
$('export-compare').onclick=()=>{if(!exporting){setCompare(true);exportPhoto(true);}};
async function exportPhoto(isCompare=false){
 if(exporting||busy||!model)return;pauseStage();const size=Math.min(Number($('res').value),renderer.capabilities.maxTextureSize),studio=$('photo-quality').value==='studio',fraction=splitFraction;
 const old={aspect:camera.aspect,view:camera.view?{...camera.view}:null,dpr:renderer.getPixelRatio(),helper:selectedHelper?.visible,environment:scene.environment,spin:controls.autoRotate,enabled:controls.enabled};
 let hdEnv=null,renderMode='1×',out=document.createElement('canvas');out.width=out.height=size;const ctx=out.getContext('2d',{alpha:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 exporting=true;videoCanceled=false;setVideoBusy(true);$('video-title').textContent='Đang render ảnh';videoProgress(0,'Đang chuẩn bị '+size+' × '+size+'…');
 try{
  if(selectedHelper)selectedHelper.visible=false;controls.enabled=false;controls.autoRotate=false;camera.aspect=1;camera.updateProjectionMatrix();renderer.setPixelRatio(1);
  if(studio&&!renderer.isCPU&&!mobileLike()&&renderer.capabilities.maxTextureSize>=4096){try{hdEnv=createStudioEnvironment(1024);scene.environment=hdEnv.texture;}catch(e){console.warn('HD reflection fallback',e.message);}}
  const hasScreenTransmission=meshes.some(m=>effectiveVisible(m)&&!deleted.has(m)&&(m.material?.transmission||0)>.01);
  if(studio&&!renderer.isCPU&&!hasScreenTransmission){
   renderMode='2× tiled + dither';const tile=Math.min(768,Math.floor(renderer.capabilities.maxTextureSize/2)-8),scale=2,overlap=3,n=Math.ceil(size/tile)**2;let done=0;
   for(let y=0;y<size;y+=tile)for(let x=0;x<size;x+=tile){
    if(videoCanceled)throw new DOMException('Đã hủy ảnh','AbortError');
    const tw=Math.min(tile,size-x),th=Math.min(tile,size-y),lx=Math.min(overlap,x),ly=Math.min(overlap,y),rx=Math.min(overlap,size-x-tw),ry=Math.min(overlap,size-y-th),renderW=(tw+lx+rx)*scale,renderH=(th+ly+ry)*scale;
    renderer.setSize(renderW,renderH,false);camera.setViewOffset(size*scale,size*scale,(x-lx)*scale,(y-ly)*scale,renderW,renderH);if(isCompare)compare.render(meshes,splitColumn(size,fraction)/size,size*scale,(x-lx)*scale);else renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,lx*scale,ly*scale,tw*scale,th*scale,x,y,tw,th);
    videoProgress(++done/n*.96,'Studio 2× · tile '+done+'/'+n);await new Promise(r=>setTimeout(r,0));
   }
  }else{
   // Fast-transmission uses screen-space refraction, which must not be sliced into tiles.
   let scale=1;if(studio&&!renderer.isCPU&&!mobileLike()&&size*2<=renderer.capabilities.maxTextureSize&&size*2<=4096)scale=2;
   renderMode=renderer.isCPU?'CPU nội suy normal/pixel':scale===2?'2× nguyên khung':'1× nguyên khung (giữ refraction)';
   camera.clearViewOffset();camera.aspect=1;camera.updateProjectionMatrix();renderer.setSize(size*scale,size*scale,false);if(isCompare)compare.render(meshes,splitColumn(size,fraction)/size);else renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,size,size);videoProgress(.95,'Đang đóng gói PNG…');
  }
  if(videoCanceled)throw new DOMException('Đã hủy ảnh','AbortError');
  if(isCompare)stampComparison(ctx,size,size,fraction);const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'));if(!blob)throw Error('Không tạo được PNG.');if(videoCanceled)throw new DOMException('Đã hủy ảnh','AbortError');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName+(isCompare?'-CAD-RENDER':'')+'-'+size+'px.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);notice.textContent='Đã tạo PNG '+(isCompare?'CAD / RENDER · ':'')+size+' × '+size+' px · '+renderMode+'.';
 }catch(e){notice.textContent=e.name==='AbortError'?'Đã hủy render ảnh.':'Lỗi export: '+e.message;}
 finally{scene.environment=old.environment;hdEnv?.dispose();camera.clearViewOffset();if(old.view?.enabled)camera.setViewOffset(old.view.fullWidth,old.view.fullHeight,old.view.offsetX,old.view.offsetY,old.view.width,old.view.height);camera.aspect=old.aspect;camera.updateProjectionMatrix();if(selectedHelper)selectedHelper.visible=old.helper;controls.enabled=old.enabled;controls.autoRotate=old.spin;renderer.setPixelRatio(old.dpr);exporting=false;resize();setVideoBusy(false);$('video-title').textContent='Đang render video';out.width=out.height=1;}
};
$('export-frame').onclick=async()=>{
 if(exporting||busy||!model)return;pauseStage();const size=Math.min(Number($('res').value),renderer.capabilities.maxTextureSize),frame=currentFrame(),index=selectedIndex,box=timelineBox();
 if(box.isEmpty()){notice.textContent='Không có hình học để xuất frame.';return;}
 const old={aspect:camera.aspect,near:camera.near,far:camera.far,dpr:renderer.getPixelRatio(),position:camera.position.clone(),quaternion:camera.quaternion.clone(),target:controls.target.clone(),enabled:controls.enabled,spin:controls.autoRotate,helper:selectedHelper?.visible};
 const out=document.createElement('canvas');out.width=out.height=size;out.getContext('2d',{alpha:true});
 exporting=true;videoCanceled=false;setVideoBusy(true);$('video-title').textContent='Đang xuất PNG frame';videoProgress(0,'Chuẩn bị '+frame.name+'…');
 try{
  controls.enabled=false;controls.autoRotate=false;if(selectedHelper)selectedHelper.visible=false;renderer.setPixelRatio(1);renderer.setSize(size,size,false);camera.aspect=1;applyFrameCamera(frame,box,1,0);
  stage.renderTimeline(out,meshes,{frame,previous:frame,index,previousIndex:index,mix:1,transition:'cut'},{...stageOptions(),live:false});
  videoProgress(.95,'Đang đóng gói PNG…');const blob=await new Promise(r=>out.toBlob(r,'image/png'));if(!blob)throw Error('Không tạo được PNG.');if(videoCanceled)throw new DOMException('Đã hủy','AbortError');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName+'-frame-'+String(index+1).padStart(2,'0')+'-'+size+'px.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  notice.textContent='Đã tạo PNG frame '+(index+1)+' · '+frame.name+' · '+size+' × '+size+'.'+(frame.mode==='sketch'&&size>900?' Phác thảo raster 900 px được nâng kích thước.':'');
 }catch(e){notice.textContent=e.name==='AbortError'?'Đã hủy PNG.':'Lỗi PNG frame: '+e.message;}
 finally{camera.position.copy(old.position);camera.quaternion.copy(old.quaternion);camera.aspect=old.aspect;camera.near=old.near;camera.far=old.far;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);controls.target.copy(old.target);controls.enabled=old.enabled;controls.autoRotate=old.spin;if(selectedHelper)selectedHelper.visible=old.helper;renderer.setPixelRatio(old.dpr);exporting=false;resize();setVideoBusy(false);$('video-title').textContent='Đang render video';out.width=out.height=1;}
};
// Video uses local GPU/CPU rendering, a turntable around the visible geometry center,
// and the browser encoder. It never sends model bytes to the Site host.
const videoSettings=()=>{const [width,height]=videoSize($('video-aspect').value,$('video-quality').value),mode=$('video-mode').value,seconds=mode==='story'?totalSeconds(timelineFrames):mode==='selected'?currentFrame().seconds:Number($('video-seconds').value);return {width,height,fps:Number($('video-fps').value),seconds,format:$('video-alpha').checked?'webm':$('video-format').value,alpha:$('video-alpha').checked,mode};};
function updateVideoSpec(){const {width,height,fps,seconds,mode}=videoSettings();$('video-seconds-group').hidden=mode!=='render360';$('video-spec').textContent=width+' × '+height+' · '+seconds.toFixed(1)+'s · '+fps+' fps'+(mode==='story'?' · '+timelineFrames.length+' frame':mode==='selected'?' · '+currentFrame().name:'');}
for(const id of ['video-aspect','video-quality','video-seconds','video-fps','video-format','video-mode'])$(id).onchange=updateVideoSpec;
updateVideoSpec();
let videoCanceled=false;
$('cancel-video').onclick=()=>{videoCanceled=true;$('cancel-video').disabled=true;$('video-progress-label').textContent='Đang hủy và khôi phục cảnh…';};
function videoProgress(n,msg){$('video-progress').value=Math.min(100,Math.round(n*100));$('video-progress-percent').textContent=Math.min(100,Math.round(n*100))+'%';if(!videoCanceled)$('video-progress-label').textContent=msg;}
function setVideoBusy(active){$('video-overlay').hidden=!active;document.querySelector('main').inert=active;document.querySelector('header').inert=active;$('cancel-video').disabled=false;$('export-video').disabled=active;$('export').disabled=active;$('export-compare').disabled=active;$('export-frame').disabled=active;}
$('export-video').onclick=async()=>{
 if(busy||exporting||!model)return;pauseStage();
 const settings=videoSettings(),isStages=settings.mode!=='render360',frames=isStages?sanitizeFrames(timelineFrames):null;const exportIndex=selectedIndex;
 if(settings.seconds>120){notice.textContent='Timeline dài hơn 120 giây. Giảm thời lượng để xuất ổn định trên trình duyệt.';return;}
 const box=isStages?timelineBox():bounds(visibleFitParts());if(box.isEmpty()){notice.textContent='Không có đối tượng mesh đang hiện để render video.';return;}
 if(Math.max(settings.width,settings.height)>renderer.capabilities.maxTextureSize){notice.textContent='Máy không hỗ trợ độ phân giải này, chọn 720p.';return;}
 const stageOutput=document.createElement('canvas');stageOutput.width=settings.width;stageOutput.height=settings.height;const frameCtx=stageOutput.getContext('2d',{alpha:true,willReadFrequently:true});
 const old={aspect:camera.aspect,near:camera.near,far:camera.far,dpr:renderer.getPixelRatio(),position:camera.position.clone(),quaternion:camera.quaternion.clone(),target:controls.target.clone(),background:scene.background,spin:controls.autoRotate,enabled:controls.enabled,rootPos:root.position.clone(),rootQuaternion:root.quaternion.clone(),helper:selectedHelper?.visible};
 exporting=true;videoCanceled=false;setVideoBusy(true);videoProgress(0,'Đang chuẩn bị kích thước khung hình…');
 try{
  if(selectedHelper)selectedHelper.visible=false;controls.autoRotate=false;controls.enabled=false;
  if(settings.alpha){scene.background=null;renderer.setClearColor(0x000000,0);}else if(!scene.background)scene.background=new T.Color(0xffffff);
  renderer.setPixelRatio(1);renderer.setSize(settings.width,settings.height,false);
  camera.aspect=settings.width/settings.height;
  const pivot=box.getCenter(new T.Vector3()),r=Math.max(box.getBoundingSphere(new T.Sphere()).radius,.00001);
  const direction=old.position.clone().sub(old.target);if(direction.lengthSq()<1e-8)direction.set(1,.65,1.5);
  const halfV=T.MathUtils.degToRad(camera.fov/2),halfH=Math.atan(Math.tan(halfV)*camera.aspect);
  direction.normalize();
  // Fit projected corners at every turntable angle instead of using the looser
  // bounding sphere. This gives a larger product in portrait without clipping.
  const right=new T.Vector3().crossVectors(camera.up,direction).normalize();if(right.lengthSq()<1e-8)right.set(1,0,0);
  const up=new T.Vector3().crossVectors(direction,right).normalize();
  const corners=[];for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])corners.push(new T.Vector3(x,y,z).sub(pivot));
  let dist=0;const probe=new T.Vector3(),axisY=new T.Vector3(0,1,0);
  for(let n=0;n<72;n++)for(const corner of corners){probe.copy(corner).applyAxisAngle(axisY,n*Math.PI*2/72);dist=Math.max(dist,probe.dot(direction)+Math.max(Math.abs(probe.dot(right))/(Math.tan(halfH)*.86),Math.abs(probe.dot(up))/(Math.tan(halfV)*.86)));}
  dist=Math.max(dist*1.015,r*.5,.00001);
  camera.position.copy(pivot).add(direction.multiplyScalar(dist));camera.lookAt(pivot);camera.near=Math.max(.000001,Math.min(old.near,dist*.01));camera.far=Math.max(old.far,dist+r*10);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  const rot=new T.Quaternion(),axis=new T.Vector3(0,1,0),pos=new T.Vector3();
  const renderFrame=t=>{
   if(isStages){const plan=settings.mode==='selected'?{frame:frames[exportIndex],previous:frames[exportIndex],index:exportIndex,previousIndex:exportIndex,mix:1,transition:'cut',progress:t}:timelineAt(frames,t*settings.seconds);applyPlanCamera(plan,box,camera.aspect,frames);stage.renderTimeline(stageOutput,meshes,plan,{...stageOptions(),live:false});}
   else {rot.setFromAxisAngle(axis,t*Math.PI*2);root.quaternion.copy(rot).multiply(old.rootQuaternion);pos.copy(old.rootPos).sub(pivot).applyQuaternion(rot).add(pivot);root.position.copy(pos);root.updateMatrixWorld(true);renderer.render(scene,camera);frameCtx.drawImage(renderer.domElement,0,0,settings.width,settings.height);}
  };
  const video=await encodeTurntable({...settings,canvas:stageOutput,renderFrame,onProgress:videoProgress,isCanceled:()=>videoCanceled});
  if(videoCanceled)throw new DOMException('Đã hủy render video.','AbortError');
  videoProgress(1,'Hoàn tất');const url=URL.createObjectURL(video.blob),a=document.createElement('a');a.href=url;a.download=fileName+'-'+(isStages?settings.mode:'360')+'-'+settings.width+'x'+settings.height+'-'+settings.seconds+'s.'+video.format;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  notice.textContent='Đã tạo '+video.format.toUpperCase()+' '+settings.width+' × '+settings.height+' · '+settings.seconds+'s · '+(video.method==='WebCodecs'?settings.fps+' fps, mã hóa từng khung hình.':'ghi trực tiếp (fps phụ thuộc thiết bị).');
 }catch(e){notice.textContent=e.name==='AbortError'?'Đã hủy render video.':('Không xuất được video: '+e.message);}
 finally{
  root.position.copy(old.rootPos);root.quaternion.copy(old.rootQuaternion);root.updateMatrixWorld(true);
  camera.position.copy(old.position);camera.quaternion.copy(old.quaternion);camera.aspect=old.aspect;camera.near=old.near;camera.far=old.far;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  controls.target.copy(old.target);controls.enabled=old.enabled;controls.autoRotate=old.spin;scene.background=old.background;if(selectedHelper)selectedHelper.visible=old.helper;renderer.setPixelRatio(old.dpr);exporting=false;resize();if(!stageActive||stageManual)controls.update();if(stageOutput){stageOutput.width=stageOutput.height=1;}setVideoBusy(false);
 }
};
if(!renderer.isCPU){
 let handlingShaderError=false;if(renderer.debug)renderer.debug.onShaderError=(gl,program,vs,fs)=>{console.error('GPU shader compilation',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));if(handlingShaderError)return;handlingShaderError=true;setTimeout(()=>{if(exporting)videoCanceled=true;$('gem-mode').value='fast';for(const m of meshes){if(gemTypes.has(m.userData.preset)&&m.material?.userData?.raytracedGem){const reason=m.userData.materialReason;assignMaterial(m,m.userData.preset,reason);m.userData.rayFallback='Driver không biên dịch được shader BVH';}}list();notice.textContent='GPU không biên dịch được shader đá; đã chuyển Nhanh để giữ vật liệu.';handlingShaderError=false;},0);};
 renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();videoCanceled=true;$('renderstate').textContent='GPU CONTEXT LOST';notice.textContent='GPU mất context, giảm độ phân giải hoặc tải lại tab sau khi lưu thao tác.';});
}
document.querySelector('.caption span:last-child').textContent=renderer.isCPU?'CPU · Preview':'WebGL · Preview';
setBackground(bg);resize();loadDemo();singleFramePlan();refreshStageUI();updateRayControls();
function updateCameraReadout(){
 const v=camera.position.clone().sub(controls.target),distance=v.length(),az=T.MathUtils.radToDeg(Math.atan2(v.x,v.z)),elevation=T.MathUtils.radToDeg(Math.atan2(v.y,Math.hypot(v.x,v.z)));
 const el=$('timeline-camera-readout');
 el.textContent=(stageManual?'Xem tạm':'Camera')+' · '+az.toFixed(2)+'° ngang / '+elevation.toFixed(2)+'° cao';
 el.title='Camera thực: '+JSON.stringify({frame:selectedIndex+1,seconds:stageTime,progress:stagePlan?.progress??0,azimuth:az,elevation,distance,target:controls.target.toArray(),position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),aspect:camera.aspect,manual:stageManual});
}
renderer.setAnimationLoop(()=>{if(!exporting){if(!stageActive||stageManual)controls.update();if(stageActive){
 if(stagePlay){const t=Math.min(totalSeconds(timelineFrames),(performance.now()-stageStart)/1000);stageTime=t;stagePlan=timelineAt(timelineFrames,t);if(selectedIndex!==stagePlan.index){selectedIndex=stagePlan.index;refreshStageUI();}else refreshClock();if(t>=totalSeconds(timelineFrames))pauseStage();}
 if(!stagePlan)singleFramePlan();if(!stageManual)applyPlanCamera(stagePlan,stagePlay&&stagePlayBox?stagePlayBox:timelineBox(),camera.aspect);updateCameraReadout();const w=renderer.domElement.width,h=renderer.domElement.height;if(stageCanvas.width!==w||stageCanvas.height!==h){stageCanvas.width=w;stageCanvas.height=h;}stage.renderTimeline(stageCanvas,meshes,stagePlan,stageOptions());
 }else if(comparing)compare.render(meshes,splitFraction);else renderer.render(scene,camera);}});
