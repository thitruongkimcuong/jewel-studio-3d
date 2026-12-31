import * as T from 'three';
import {cadRole} from './compare-view.js';
import {weldIds,geometryScale} from './topology.js';
import {SketchView} from './sketch-view.js';

export const names=['','Phác thảo vàng','Thêm kim / đá','CAD đặc','Render'];
const colors={metal:'#ffac73',stone:'#e9f5ff',prong:'#ffda51',aux:'#9da7af'};
const stageColors={metal:0xc9a227,stone:0xc92840,prong:0xe4b92f};
const roles=['metal','stone','prong'];
export const roleOf=m=>{const r=cadRole(m);if(r==='aux'||r==='prong')return r;return m.userData.materialClass==='gem'?'stone':m.userData.materialClass==='metal'?'metal':r;};
export const belongs=(m,phase,mask)=>{const r=roleOf(m);return r!=='aux'&&mask[r]&&(phase!==1||r==='metal');};
export const visible=m=>{for(let p=m;p;p=p.parent)if(!p.visible)return false;return true;};
export const stageOrbitAngle=(t,story=true)=>story?Math.sin(Math.PI*Math.max(0,Math.min(1,t)))*Math.PI*.22:t*Math.PI*.35;
export function phaseAt(t,transition='fade'){
 // Holds: 0–20%, 20–43%, 43–66%, 66–100%. Crossfade for the first
 // 7% of each new phase, leaving the last third to admire the render.
 const u=Math.max(0,Math.min(1,t)),starts=[0,.2,.43,.66];let phase=1;
 for(let i=1;i<starts.length;i++)if(u>=starts[i])phase=i+1;
 const mix=phase===1?1:Math.min(1,(u-starts[phase-1])/(transition==='wipe'?.09:.055));return {phase,previous:Math.max(1,phase-1),mix:mix*mix*(3-2*mix),wipe:transition==='wipe'};
}
const mmUnits={Angstroms:1e-7,Nanometers:1e-6,Microns:.001,Millimeters:1,Centimeters:10,Decimeters:100,Meters:1000,Inches:25.4,Feet:304.8,Yards:914.4,Mils:.0254,Microinches:.0000254,Kilometers:1e6};
export function modelUnits(ext,settings={}){if(ext==='glb'||ext==='gltf')return {factor:1000,description:'m (glTF)'};if(ext==='3dm'){const raw=String(settings.modelUnitName||settings.modelUnitSystem?.name||settings.modelUnitSystem||'').replace(/^UnitSystem_/,'');if(mmUnits[raw])return {factor:mmUnits[raw],description:raw};}return {factor:null,description:'đơn vị file'};}
export function sourceExtent(mesh,units){
 const g=mesh.geometry;if(!g.boundingBox)g.computeBoundingBox();const s=g.boundingBox.getSize(new T.Vector3()),a=mesh.matrixWorld.elements;
 const max=Math.max(s.x*Math.hypot(a[0],a[1],a[2]),s.y*Math.hypot(a[4],a[5],a[6]),s.z*Math.hypot(a[8],a[9],a[10]));
 if(!Number.isFinite(max)||max<=0)return null;return {value:max*(units.factor??1),unit:units.factor?'mm':'đv file'};
}
const fmt=v=>v>=10?v.toFixed(1):v>=.01?v.toFixed(2):v.toPrecision(3);
export function commandText(mesh){
 if(!mesh)return 'Select a gemstone';
 const n=String(mesh.userData.studio?.originalName||mesh.name||'Gem').replace(/[\r\n]/g,' ').slice(0,46),s=mesh.userData.stageExtent;
 return n+(s?' · BBox ≈ '+fmt(s.value)+' '+s.unit:' · chưa rõ kích thước');
}
// Use mesh topology, not synthetic CAD control points. Merge duplicate vertices only
// for identifying edges; don't touch original coordinates or geometry.
export function wireEdges(geometry){
 const p=geometry.attributes.position,idx=geometry.index,n=Math.floor((idx?.count||p.count)/3),scale=geometryScale(geometry);
 if(n>250000){const out=[],stride=Math.ceil(n/40000);for(let t=0;t<n;t+=stride)for(const [a,b] of [[0,1],[1,2],[2,0]])out.push(idx?idx.getX(t*3+a):t*3+a,idx?idx.getX(t*3+b):t*3+b);return {pairs:new Uint32Array(out),sampled:true};}
 const {ids}=weldIds(p,Math.max(scale*1e-6,1e-12)),map=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),norm=new T.Vector3();
 for(let t=0;t<n;t++){
  const ia=idx?idx.getX(t*3):t*3,ib=idx?idx.getX(t*3+1):t*3+1,ic=idx?idx.getX(t*3+2):t*3+2;
  a.fromBufferAttribute(p,ia);b.fromBufferAttribute(p,ib);c.fromBufferAttribute(p,ic);norm.crossVectors(u.subVectors(b,a),v.subVectors(c,a));if(norm.lengthSq()<1e-30)continue;norm.normalize();
  for(const [x,y] of [[ia,ib],[ib,ic],[ic,ia]]){
   const i=ids[x],j=ids[y];if(i===j)continue;const k=i<j?i+':'+j:j+':'+i,old=map.get(k);
   if(!old)map.set(k,{x,y,nx:norm.x,ny:norm.y,nz:norm.z,count:1,edge:false});
   else{old.count++;if(norm.x*old.nx+norm.y*old.ny+norm.z*old.nz<.99985)old.edge=true;}
  }
 }
 const out=[];for(const e of map.values())if(e.count!==2||e.edge)out.push(e.x,e.y);return {pairs:new Uint32Array(out),sampled:false};
}
export const splitStageColumn=(width,fraction)=>Math.max(0,Math.min(width,Math.round(width*Math.max(0,Math.min(1,fraction)))));
export function stampStageSplit(ctx,w,h,x){
 const size=Math.max(14,Math.min(w,h)*.025),y=h*.50;
 ctx.save();ctx.lineWidth=Math.max(2,size*.12);ctx.strokeStyle='#51514b';ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(1,size*.06);ctx.stroke();
 if(x>size*1.2&&x<w-size*1.2){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x,y,size*1.1,0,2*Math.PI);ctx.fill();ctx.strokeStyle='#4a514b';ctx.stroke();ctx.fillStyle='#293a30';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+size+'px sans-serif';ctx.fillText('↔',x,y);}
 ctx.restore();
}
const ctx2d=c=>c.getContext('2d',{alpha:true});
const resizeCanvas=(c,w,h)=>{if(c.width!==w||c.height!==h){c.width=w;c.height=h;}};
function roundRect(ctx,x,y,w,h,r,fill,stroke=null){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
function grid(ctx,w,h){
 const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#18283c');grad.addColorStop(1,'#0c1521');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 const space=Math.max(18,Math.min(w,h)/24);for(let band=0;band<2;band++){ctx.strokeStyle=band?'#36506b77':'#31425a55';ctx.lineWidth=band?1.1:.55;ctx.beginPath();const step=space*(band?4:1);for(let x=0;x<w;x+=step){ctx.moveTo(x,0);ctx.lineTo(x,h);}for(let y=0;y<h;y+=step){ctx.moveTo(0,y);ctx.lineTo(w,y);}ctx.stroke();}
}
export class StageView{
 constructor(renderer,scene,camera,compare){
  this.renderer=renderer;this.scene=scene;this.camera=camera;this.compare=compare;this.edgeCache=new WeakMap();this.scratch=document.createElement('canvas');this.mask={metal:true,stone:true,prong:true};this.hud=true;this.gizmo=true;this.lineStyle='sketch';this.sketch=new SketchView(scene,camera);this.sketchMetal=new SketchView(scene,camera);
 }
 reset(){this.sketch.clear();this.sketchMetal.clear();this.edgeCache=new WeakMap();this.mask={metal:true,stone:true,prong:true};}
 render(target,meshes,plan,options={}){
  const w=target.width,h=target.height;if(w<2||h<2)return;
  const available=meshes.filter(visible),opts={...options,available};this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  if(plan.split||plan.wipe&&plan.mix<1&&plan.previous!==plan.phase){this.renderSplit(target,meshes,plan,opts);return;}
  if(plan.mix<1&&plan.previous!==plan.phase){resizeCanvas(this.scratch,w,h);this.renderPhase(this.scratch,meshes,plan.previous,opts);}
  this.renderPhase(target,meshes,plan.phase,opts);
  if(plan.mix<1&&plan.previous!==plan.phase){const c=ctx2d(target);c.save();c.globalAlpha=1-plan.mix;c.drawImage(this.scratch,0,0);c.restore();}
 }
 renderSplit(target,meshes,plan,opts){
  const w=target.width,h=target.height,left=splitStageColumn(w,plan.split?plan.left:1-plan.mix),ctx=ctx2d(target);
  const clean={...opts,split:true};
  if(left===w){this.renderPhase(target,meshes,plan.previous,clean);}
  else if(left===0){this.renderPhase(target,meshes,plan.phase,clean);}
  else{
   resizeCanvas(this.scratch,w,h);this.renderPhase(this.scratch,meshes,plan.previous,clean);
   this.renderPhase(target,meshes,plan.phase,clean);
   ctx.clearRect(0,0,left,h);ctx.drawImage(this.scratch,0,0,left,h,0,0,left,h);
  }
  // The manual divider lives in HTML so it is accessible and touch draggable.
  // Timeline exports draw the same moving divider into the actual video.
  if(!plan.split&&left>0&&left<w)stampStageSplit(ctx,w,h,left);
 }
 // Frame specs are independent of the old four hard-coded stages.
 renderTimeline(target,meshes,plan,options={}){
  const w=target.width,h=target.height;if(w<2||h<2)return;
  this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);
  const available=meshes.filter(m=>options.isAvailable(m)),opts={...options,available};
  const draw=(canvas,frame,index,split=false,progress=1)=>this.renderTimelineFrame(canvas,meshes,frame,index,{...opts,split},progress);
  const mixed=plan.frame.id!==plan.previous.id&&plan.mix<1;
  if(plan.split||(mixed&&plan.transition==='wipe')){
   const left=splitStageColumn(w,plan.split?plan.left:1-plan.mix),ctx=ctx2d(target);
   if(left===w)draw(target,plan.previous,plan.previousIndex,true,1);
   else if(!left)draw(target,plan.frame,plan.index,true,plan.progress??1);
   else {resizeCanvas(this.scratch,w,h);draw(this.scratch,plan.previous,plan.previousIndex,true,1);draw(target,plan.frame,plan.index,true,plan.progress??1);ctx.clearRect(0,0,left,h);ctx.drawImage(this.scratch,0,0,left,h,0,0,left,h);}
   if(!plan.split&&left>0&&left<w)stampStageSplit(ctx,w,h,left);
  }else if(mixed&&plan.transition==='fade'){
   resizeCanvas(this.scratch,w,h);draw(this.scratch,plan.previous,plan.previousIndex,true,1);draw(target,plan.frame,plan.index,true,plan.progress??1);
   const c=ctx2d(target);c.save();c.globalAlpha=1-plan.mix;c.drawImage(this.scratch,0,0);c.restore();
  }else draw(target,plan.frame,plan.index,false,plan.progress??1);
 }
 renderTimelineFrame(target,meshes,frame,index,opts,progress=1){
  let shown=opts.available.filter(m=>!!frame.mask[opts.frameRole(m)]);
  const saved=meshes.map(m=>[m,m.visible]),oldLine=this.lineStyle,oldMask=this.mask;
  const phase=frame.mode==='render'?4:frame.mode==='cad'?3:2;
  const moved=[];let camSaved=null;
  try{
   // Ghép đá từng viên: đá tấm (và đá chủ cuối cùng nếu assemble='stones')
   // lần lượt rơi vào ổ theo tiến độ frame; 15% cuối giữ nguyên để ngắm.
   if(frame.assemble&&progress<1){
    const roles=frame.assemble==='stones'?['accent','unknown','center']:frame.assemble==='center'?['center']:['accent','unknown'];
    const stones=shown.filter(m=>roles.includes(opts.frameRole(m)));
    if(stones.length){
     const box=new T.Box3();for(const m of shown){if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));}
     const center=box.isEmpty()?new T.Vector3():box.getCenter(new T.Vector3());
     const centerOf=m=>{if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();return m.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(m.matrixWorld);};
     const order=frame.assembleOrder||'around';
     const dims=box.getSize(new T.Vector3());
     const normalAxis=dims.x<=dims.y&&dims.x<=dims.z?'x':dims.y<=dims.z?'y':'z';
     const planeAxes=['x','y','z'].filter(a=>a!==normalAxis);
     const key=m=>{const c=centerOf(m);return order==='left-right'?c.x:order==='center-out'?c.distanceTo(center):order==='outside-in'?-c.distanceTo(center):Math.atan2(c[planeAxes[1]]-center[planeAxes[1]],c[planeAxes[0]]-center[planeAxes[0]]);};
     stones.sort((a,b)=>((opts.frameRole(a)==='center')-(opts.frameRole(b)==='center'))||key(a)-key(b));
     // Ver4: đá xếp hàng theo nhóm size, nhãn mm, rồi lắp lần lượt theo nhóm.
     let rowPos=null;
     if(frame.assembleLayout==='rows'){
      const sizeOf=m=>Math.round((m.userData.stageExtent?.value||0)*10)/10;
      const groups=new Map();for(const m of stones){const k=sizeOf(m);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m);}
      const sorted=[...groups.entries()].sort((a,b)=>b[0]-a[0]);
      stones.length=0;for(const [,g] of sorted)stones.push(...g);
      const camDir=this.camera.position.clone().sub(center).normalize();
      const right=new T.Vector3().crossVectors(this.camera.up,camDir).normalize();
      const up=new T.Vector3().crossVectors(camDir,right).normalize();
      const R=Math.max(dims.x,dims.y,dims.z)/2;rowPos=new Map();this._gemLabels=[];
      let rowIndex=0;
      sorted.forEach(([size,g])=>{
       const perRow=12,spacing=R*.105,lines=Math.ceil(g.length/perRow);
       g.forEach((m,i)=>{const line=Math.floor(i/perRow),col=i%perRow,inLine=Math.min(perRow,g.length-line*perRow);
        const xOff=(col-(inLine-1)/2)*spacing,yOff=R*1.62-(rowIndex+line)*R*.20;
        rowPos.set(m,center.clone().addScaledVector(right,xOff).addScaledVector(up,yOff).addScaledVector(camDir,R*.35));});
       this._gemLabels.push({text:g.length+' viên · '+size.toFixed(1)+' mm',
        pos:center.clone().addScaledVector(up,R*1.62-rowIndex*R*.20+R*.16).addScaledVector(camDir,R*.35)});
       rowIndex+=lines;
      });
     }
     const hover=frame.assembleHover||0,hoverFrac=hover>0?Math.min(.8,hover/Math.max(frame.seconds,hover+.1)):0;
     const eff=progress<hoverFrac?0:Math.max(0,Math.min(1,(progress-hoverFrac)/((1-hoverFrac)*.85))),n=stones.length,hidden=new Set();
     const overlap=4; // viên sau xuất hiện khi viên trước đi 1/4 quãng đường (Thắng chốt 31/12/2026)
     stones.forEach((m,i)=>{
      let t=progress<hoverFrac?.001:(eff*(n+overlap-1)-i)/overlap;if(hover>0&&t<=0)t=.001; // đá chờ giữ lơ lửng, không biến mất
      if(t<=0){hidden.add(m);return;}
      if(t<1){
       const ease=t*t*(3-2*t); // smoothstep: viên trước đi ~16% khi viên sau xuất hiện
       if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
       const size=m.geometry.boundingBox.getSize(new T.Vector3()).length();
       const worldScale=new T.Vector3();m.getWorldScale(worldScale);
       const drop=(1-ease)*Math.min(Math.max(size*worldScale.length()/Math.sqrt(3)*3.4,.05),dims.length()*.16); // xuất hiện cách ổ cỡ 2 viên tấm
       const parentQuat=new T.Quaternion(),parentScale=new T.Vector3(1,1,1);
       if(m.parent){m.parent.getWorldQuaternion(parentQuat);m.parent.getWorldScale(parentScale);}
       // Đá tấm bay từ ngoài vòng vào theo hướng xuyên tâm trên mặt mẫu;
       // viên chủ rơi từ trên xuống theo trục đứng của mặt mẫu.
       const c=centerOf(m);let dropDir;
       if(opts.frameRole(m)==='center'){dropDir=new T.Vector3();dropDir[planeAxes[1]]=1;}
       else{dropDir=new T.Vector3();dropDir[planeAxes[0]]=c[planeAxes[0]]-center[planeAxes[0]];dropDir[planeAxes[1]]=c[planeAxes[1]]-center[planeAxes[1]];
        if(dropDir.lengthSq()<1e-8)dropDir[normalAxis]=1;else dropDir.normalize();}
       let local;
       if(rowPos?.has(m)){local=rowPos.get(m).clone().sub(centerOf(m)).multiplyScalar(1-ease).applyQuaternion(parentQuat.invert());}
       else local=dropDir.multiplyScalar(drop).applyQuaternion(parentQuat.invert());
       local.set(local.x/(parentScale.x||1),local.y/(parentScale.y||1),local.z/(parentScale.z||1));
       moved.push([m,m.position.clone(),m.scale.clone()]);
       m.position.add(local);m.scale.multiplyScalar(.7+.3*ease);
      }
     });
     shown=shown.filter(m=>!hidden.has(m));
     if(moved.length)this.scene.updateMatrixWorld(true);
     if(frame.assembleFollow&&order==='around'){
      // Camera quay quanh trục pháp tuyến của mẫu, bám viên đá đang ghép:
      // mặt đai đá luôn hướng về camera, nhẫn như tự xoay theo hướng ghép.
      const idx=Math.min(n-1,Math.max(0,Math.floor(eff*n)));
      const c=centerOf(stones[idx]);
      const theta=Math.atan2(c[planeAxes[1]]-center[planeAxes[1]],c[planeAxes[0]]-center[planeAxes[0]]);
      const camDir=this.camera.position.clone().sub(center);
      const phi=Math.atan2(camDir[planeAxes[1]],camDir[planeAxes[0]]);
      const axis=new T.Vector3(normalAxis==='x'?1:0,normalAxis==='y'?1:0,normalAxis==='z'?1:0);
      camSaved={pos:this.camera.position.clone(),quat:this.camera.quaternion.clone()};
      this.camera.position.copy(center).add(camDir.applyAxisAngle(axis,(normalAxis==='y'?-1:1)*(theta-phi)));
      this.camera.lookAt(center);this.camera.updateMatrixWorld(true);
     }
    }
   }
   const set=new Set(shown);
   // Explicit frame inclusion of auxiliary meshes is temporary; global CAD
   // visibility and original data are restored after every draw.
   for(const [m] of saved)m.visible=set.has(m);
   this.lineStyle=frame.mode==='wire'?'wire':'sketch';
   this.mask={metal:frame.mask.metal,prong:frame.mask.prong,stone:frame.mask.center||frame.mask.accent||frame.mask.unknown};
   this.renderPhase(target,meshes,phase,{...opts,shown,frameName:frame.name,frameIndex:index,sketchSlot:index%2,cadGrid:!!frame.cadGrid,gemLabels:frame.assembleLayout==='rows'?this._gemLabels:null,dimensions:!!frame.dimensions,modelBox:frame.dimensions?(()=>{const b=new T.Box3();for(const m of shown){if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();b.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));}return b;})():null});
  }finally{this.mask=oldMask;this.lineStyle=oldLine;for(const [m,v] of saved)m.visible=v;for(const [m,pos,scale] of moved){m.position.copy(pos);m.scale.copy(scale);}if(moved.length)this.scene.updateMatrixWorld(true);if(camSaved){this.camera.position.copy(camSaved.pos);this.camera.quaternion.copy(camSaved.quat);this.camera.updateMatrixWorld(true);}}
 }
 renderPhase(target,meshes,phase,opts){
  const ctx=ctx2d(target),w=target.width,h=target.height;
  ctx.clearRect(0,0,w,h);
  const shown=opts.shown||opts.available.filter(m=>belongs(m,phase,this.mask)),shownSet=new Set(shown);
  let sampled=false;
  if(phase<3){if(this.lineStyle==='sketch'){(opts.sketchSlot===0||phase===1?this.sketchMetal:this.sketch).render(target,meshes,shown,roleOf,opts);}else{grid(ctx,w,h);sampled=this.drawWire(ctx,shown,w,h,opts);}}
  else{
   const saved=meshes.map(m=>[m,m.visible]),originalColors={};
   try{
    for(const [m,wasVisible] of saved)m.visible=wasVisible&&shownSet.has(m);
    if(phase===3){for(const r of roles){originalColors[r]=this.compare.materials[r].color.clone();this.compare.materials[r].color.setHex(stageColors[r]);}
     if(opts.cadGrid){const bg=this.scene.background;this.scene.background=null;this.compare.render(meshes,1,null,0,roleOf);this.scene.background=bg;grid(ctx,w,h);}
     else this.compare.render(meshes,1,null,0,roleOf);}
    else this.renderer.render(this.scene,this.camera);
    ctx.drawImage(this.renderer.domElement,0,0,w,h);
   }finally{for(const [m,v] of saved)m.visible=v;for(const r of Object.keys(originalColors))this.compare.materials[r].color.copy(originalColors[r]);}
  }
  if(opts.gemLabels?.length){ctx.save();ctx.font='700 '+Math.max(20,Math.min(w,h)/26)+'px system-ui,sans-serif';ctx.textAlign='center';
   for(const l of opts.gemLabels){const v=l.pos.clone().project(this.camera);if(v.z>1)continue;
    const x=(v.x*.5+.5)*w,y=(-v.y*.5+.5)*h;ctx.fillStyle='rgba(255,255,255,.92)';const tw=ctx.measureText(l.text).width;
    ctx.fillRect(x-tw/2-10,y-24,tw+20,36);ctx.fillStyle='#c40000';ctx.fillText(l.text,x,y+4);}ctx.restore();}
  if(opts.dimensions&&opts.modelBox&&!opts.modelBox.isEmpty()){const d=opts.modelBox.getSize(new T.Vector3());
   const ref=shown.find(m=>m.userData.stageExtent?.value>0);let mmPerUnit=1;
   if(ref){if(!ref.geometry.boundingBox)ref.geometry.computeBoundingBox();
    const rw=ref.geometry.boundingBox.clone().applyMatrix4(ref.matrixWorld).getSize(new T.Vector3());
    mmPerUnit=ref.userData.stageExtent.value/Math.max(rw.x,rw.y,rw.z);}
   const W=Math.max(d.x,d.z)*mmPerUnit,H=d.y*mmPerUnit,D=Math.min(d.x,d.z)*mmPerUnit;
   const txt='Rộng '+W.toFixed(1)+' mm · Cao '+H.toFixed(1)+' mm · Dày '+D.toFixed(1)+' mm';
   // Đường kích thước đỏ kiểu bản CAD quanh sản phẩm
   ctx.save();ctx.strokeStyle='#c40000';ctx.fillStyle='#c40000';ctx.lineWidth=2;
   const mx=w*.16,my=h*.14,mx2=w*.84,my2=h*.86;
   ctx.beginPath();ctx.moveTo(mx,my-26);ctx.lineTo(mx2,my-26);ctx.moveTo(mx,my-36);ctx.lineTo(mx,my-16);ctx.moveTo(mx2,my-36);ctx.lineTo(mx2,my-16);ctx.stroke();
   ctx.beginPath();ctx.moveTo(mx2+26,my);ctx.lineTo(mx2+26,my2);ctx.moveTo(mx2+16,my);ctx.lineTo(mx2+36,my);ctx.moveTo(mx2+16,my2);ctx.lineTo(mx2+36,my2);ctx.stroke();
   ctx.font='700 '+Math.max(20,Math.min(w,h)/24)+'px system-ui,sans-serif';ctx.textAlign='center';
   ctx.fillText(W.toFixed(1),(mx+mx2)/2,my-38);
   ctx.save();ctx.translate(mx2+52,(my+my2)/2);ctx.rotate(-Math.PI/2);ctx.fillText(H.toFixed(1),0,0);ctx.restore();
   ctx.restore();
   ctx.save();ctx.font='700 '+Math.max(20,Math.min(w,h)/26)+'px system-ui,sans-serif';ctx.textAlign='center';
   const tw=ctx.measureText(txt).width;ctx.fillStyle='rgba(255,255,255,.92)';ctx.fillRect(w/2-tw/2-14,h-64,tw+28,42);
   ctx.fillStyle='#c40000';ctx.fillText(txt,w/2,h-34);ctx.restore();}
  if(this.hud&&!opts.split){if(phase<3&&this.lineStyle==='sketch'){const size=Math.max(12,Math.round(Math.min(w,h)/44));ctx.save();ctx.fillStyle='#4e4c49';ctx.font='500 '+size+'px Georgia,serif';ctx.fillText((opts.frameName?String(opts.frameIndex+1).padStart(2,'0')+' · '+opts.frameName:'0'+phase+' · '+(phase===1?'METAL SKETCH':'JEWELRY SKETCH')).slice(0,48),size*1.3,h-size*(opts.live?4.7:1.6));ctx.restore();if(this.gizmo){const anchor=this.gizmoAnchor(shown,opts,phase);if(anchor)this.drawGizmo(ctx,anchor,w,h,Math.max(1,Math.min(w,h)/700));}}else this.drawHud(ctx,phase,w,h,shown,opts,sampled);}
 }
 drawWire(ctx,shown,w,h,opts){
  const mvp=new T.Matrix4(),pv=new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
  const groups=[];let total=0,sampled=false;
  for(const m of shown){const g=opts.geometryFor?.(m)||m.geometry;let e=this.edgeCache.get(g);if(!e){e=wireEdges(g);this.edgeCache.set(g,e);}groups.push({m,g,e});total+=e.pairs.length/2;sampled||=e.sampled;}
  const budget=Math.min(w,h)<=450?16000:42000,ratio=Math.max(1,total/budget);sampled||=ratio>1;const lineWidth=Math.max(.65,Math.min(w,h)/850);
  for(const {m,g,e} of groups){
   const stride=Math.max(1,Math.ceil(ratio)),p=g.attributes.position,arr=e.pairs,role=roleOf(m);mvp.multiplyMatrices(pv,m.matrixWorld);const v=mvp.elements;
   const count=p.count,px=new Float32Array(count*3);px.fill(NaN);
   function point(i){const k=i*3;if(!Number.isNaN(px[k]))return k;const x=p.getX(i),y=p.getY(i),z=p.getZ(i),q=v[3]*x+v[7]*y+v[11]*z+v[15];if(q<=0){px[k]=Infinity;return k;}px[k]=(.5+.5*(v[0]*x+v[4]*y+v[8]*z+v[12])/q)*w;px[k+1]=(.5-.5*(v[1]*x+v[5]*y+v[9]*z+v[13])/q)*h;px[k+2]=(v[2]*x+v[6]*y+v[10]*z+v[14])/q;return k;}
   if(!g.boundingBox)g.computeBoundingBox();const middle=g.boundingBox.getCenter(new T.Vector3()).applyMatrix4(m.matrixWorld).project(this.camera).z;
   for(let back=0;back<2;back++){
    ctx.beginPath();for(let i=0;i<arr.length;i+=2*stride){const a=point(arr[i]),b=point(arr[i+1]);if(!Number.isFinite(px[a]+px[b])||Math.abs(px[a+2])>1.01||Math.abs(px[b+2])>1.01)continue;if(((px[a+2]+px[b+2])*.5>middle)!==!!back)continue;ctx.moveTo(px[a],px[a+1]);ctx.lineTo(px[b],px[b+1]);}
    ctx.lineWidth=lineWidth*(role==='prong'?1.35:1);ctx.strokeStyle=back?(role==='metal'?'#a56a45':role==='stone'?'#9aabb5':role==='prong'?'#aa9449':'#68727b'):(colors[role]||'#9da7af');ctx.globalAlpha=back?.42:.9;ctx.stroke();
   }
  }
  ctx.globalAlpha=1;return sampled;
 }
 gizmoAnchor(shown,opts,phase){
  if(!shown.length)return null;
  if(phase===1||!shown.some(m=>roleOf(m)==='stone')){const selected=shown.filter(m=>opts.selected?.has(m)),box=new T.Box3();for(const m of selected.length?selected:shown){if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));}return box.isEmpty()?null:box.getCenter(new T.Vector3());}
  const stones=shown.filter(m=>roleOf(m)==='stone'),target=stones.find(m=>opts.selected?.has(m))||stones.reduce((max,m)=>!max||(m.userData.stageExtent?.value||0)>(max.userData.stageExtent?.value||0)?m:max,null);
  if(!target)return null;if(!target.geometry.boundingBox)target.geometry.computeBoundingBox();return target.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(target.matrixWorld);
 }
 drawHud(ctx,phase,w,h,shown,opts,sampled){
  const scale=opts.live?Math.max(.75,Math.min(w,h)/850):Math.max(1,Math.min(w,h)/520),pad=20*scale,font=Math.round(16*scale),line=font*1.65,wire=phase<3;
  ctx.save();ctx.font='600 '+font+'px system-ui,sans-serif';ctx.textBaseline='middle';ctx.fillStyle=wire?'#e6eef8':'#34463d';
  const title=opts.frameName?String(opts.frameIndex+1).padStart(2,'0')+' / '+opts.frameName.toUpperCase().slice(0,40):'0'+phase+' / '+names[phase].toUpperCase(),titleY=pad+font/2;
  const darkRender=phase===4&&this.scene.background?.isColor&&(this.scene.background.r+this.scene.background.g+this.scene.background.b)/3<.25;if(darkRender)ctx.fillStyle='#f1f4f7';ctx.fillText('Perspective',pad,titleY);{ctx.font='500 '+Math.round(13*scale)+'px system-ui,sans-serif';ctx.fillText(title+(sampled?' · Lưới rút gọn':''),pad,titleY+line);}
  if(phase<4){
   if(!opts.live){const lw=164*scale,lh=line*4+pad*.75,x=w-pad-lw,y=pad;
    roundRect(ctx,x,y,lw,lh,10*scale,wire?'#101d2ddd':'#ffffffeb',wire?'#334960':'#c9d2cd');ctx.font='700 '+font+'px system-ui,sans-serif';ctx.fillStyle=wire?'#f6f7fa':'#263831';ctx.fillText('Layers',x+12*scale,y+line*.7);
    for(const [i,r] of roles.entries()){const enabled=this.mask[r]&&(phase!==1||r==='metal'),yy=y+line*(i+1.7);ctx.fillStyle=phase===3?'#'+stageColors[r].toString(16).padStart(6,'0'):colors[r];ctx.globalAlpha=enabled?1:.3;ctx.fillRect(x+12*scale,yy-5*scale,11*scale,11*scale);ctx.fillStyle=wire?'#e7edf6':'#23342d';ctx.fillText({metal:'Metal',stone:'Stones',prong:'Prongs'}[r],x+31*scale,yy);ctx.globalAlpha=1;}
   }
  }
  {
   const selected=shown.filter(m=>roleOf(m)==='stone');const target=selected.find(m=>opts.selected?.has(m))||selected.reduce((max,m)=>!max||(m.userData.stageExtent?.value||0)>(max.userData.stageExtent?.value||0)?m:max,null);
   if(this.gizmo){const origin=this.gizmoAnchor(shown,opts,phase);if(origin)this.drawGizmo(ctx,origin,w,h,scale);}
   const cmd=phase===1?'Metal wireframe':commandText(target),y=h-pad-line*(opts.live?3.5:1.6);
   ctx.font='500 '+font+'px system-ui,sans-serif';let msg='Command: '+cmd;while(ctx.measureText(msg).width>w-3*pad&&msg.length>22)msg=msg.slice(0,-4)+'…';
   roundRect(ctx,pad,y,Math.min(w-2*pad,ctx.measureText(msg).width+pad*1.3),line*1.65,9*scale,wire?'#101d2df0':'#ffffffeb',wire?'#334960':'#c9d2cd');ctx.fillStyle=wire?'#9ed4ff':'#294139';ctx.fillText(msg,pad*1.6,y+line*.82);
  }
  ctx.restore();
 }
 drawGizmo(ctx,origin,w,h,scale){
  const projected=origin.clone().project(this.camera);if(projected.z<-1||projected.z>1||Math.abs(projected.x)>1.05||Math.abs(projected.y)>1.05)return;
  const x=(projected.x*.5+.5)*w,y=(.5-projected.y*.5)*h,worldLen=Math.max(.15,origin.distanceTo(this.camera.position)*.12),axes=[[1,0,0,'#ff6264','X'],[0,1,0,'#63aaff','Y'],[0,0,1,'#61e6a0','Z']];
  for(const [ax,ay,az,color,name] of axes){const p=origin.clone().add(new T.Vector3(ax,ay,az).multiplyScalar(worldLen)).project(this.camera);let ex=(p.x*.5+.5)*w,ey=(.5-p.y*.5)*h;const dx=ex-x,dy=ey-y,d=Math.hypot(dx,dy);if(d<6*scale)continue;const len=Math.min(d,110*scale);ex=x+dx/d*len;ey=y+dy/d*len;const ux=dx/d,uy=dy/d,sz=9*scale;ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3*scale;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke();ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex-ux*sz-uy*sz*.55,ey-uy*sz+ux*sz*.55);ctx.lineTo(ex-ux*sz+uy*sz*.55,ey-uy*sz-ux*sz*.55);ctx.closePath();ctx.fill();ctx.font='700 '+Math.round(13*scale)+'px system-ui,sans-serif';ctx.fillText(name,ex+ux*10*scale,ey+uy*10*scale);}
 }
}
