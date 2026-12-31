// Shared camera evaluator for selection, seek, playback, PNG and MP4.
// Resolve from the current ordered list; never mutate or overwrite saved angles.
import * as T from './vendor/three/build/three.module.js';
import {linkedStart} from './timeline.mjs?v=13';
const UP=new T.Vector3(0,1,0);
export const ORBIT_SPEED=Math.PI/8/1.6; // 22.5° per 1.6s, constant angular speed
export function fitPoseDistance(box,target,dir,aspect,fov){
 const halfV=T.MathUtils.degToRad(fov/2),halfH=Math.atan(Math.tan(halfV)*aspect),right=new T.Vector3().crossVectors(UP,dir).normalize();
 if(right.lengthSq()<1e-8)right.set(1,0,0);const up=new T.Vector3().crossVectors(dir,right).normalize(),p=new T.Vector3();let distance=0;
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){p.set(x,y,z).sub(target);distance=Math.max(distance,p.dot(dir)+Math.max(Math.abs(p.dot(right))/(Math.tan(halfH)*.84),Math.abs(p.dot(up))/(Math.tan(halfV)*.84)));}
 return Math.max(distance,box.getBoundingSphere(new T.Sphere()).radius*.6,.00001)*1.025;
}
function ownStart(frame,box,aspect,fov){
 const target=box.getCenter(new T.Vector3()),rad=Math.max(box.getBoundingSphere(new T.Sphere()).radius,.0001);
 const preset={front:[0,0,1],'front-right':[.45,.18,1],'front-left':[-.45,.18,1],band:[1,.22,.5],side:[1,0,0],top:[0,1,.0001],iso:[.76,.6,1.55],'iso-high':[.68,1.0,1.25]},pose=frame.angle==='current'?frame.pose:null;
 const dir=new T.Vector3(...(pose?.dir||preset[frame.angle]||preset.iso)).normalize();if(pose)target.add(new T.Vector3(...pose.offset).multiplyScalar(rad));
 return {dir,target,dist:fitPoseDistance(box,target,dir,aspect,fov)*(pose?.zoom||1),rad};
}
function travel(start,frame,elapsed,box,aspect,fov){
 const p={...start,dir:start.dir.clone(),target:start.target.clone()};
 // At progress=0 return the exact preceding endpoint, without a refit or rounding.
 if(!frame.orbit||elapsed<=0)return p;
 p.dir.applyAxisAngle(UP,T.MathUtils.clamp(elapsed,0,frame.seconds)*ORBIT_SPEED).normalize();
 // Preserve framing relative to the starting zoom as the direction rotates.
 p.dist=start.dist*fitPoseDistance(box,p.target,p.dir,aspect,fov)/fitPoseDistance(box,start.target,start.dir,aspect,fov);
 return p;
}
export function resolveFramePose(frames,index,box,aspect,fov,progress=0){
 let start;
 for(let i=0;i<=index;i++){
  const frame=frames[i];
  if(!linkedStart(frames,i))start=ownStart(frame,box,aspect,fov);
  if(i===index)return travel(start,frame,T.MathUtils.clamp(progress,0,1)*frame.seconds,box,aspect,fov);
  start=travel(start,frame,frame.seconds,box,aspect,fov);
 }
}
export function resolvePlanPose(frames,plan,box,aspect,fov){
 const b=resolveFramePose(frames,plan.index,box,aspect,fov,plan.split?0:plan.progress||0);
 // Linked scenes share a single camera moving from the previous exact endpoint,
 // including during a wipe/fade. No secondary camera interpolation.
 if(plan.split||linkedStart(frames,plan.index)||plan.index===plan.previousIndex||plan.mix>=1||plan.transition==='cut')return b;
 const a=resolveFramePose(frames,plan.previousIndex,box,aspect,fov,1),q=new T.Quaternion().setFromUnitVectors(a.dir,b.dir),r=new T.Quaternion().slerp(q,plan.mix);
 const dir=a.dir.clone().applyQuaternion(r).normalize(),target=a.target.clone().lerp(b.target,plan.mix);
 const fitA=fitPoseDistance(box,a.target,a.dir,aspect,fov),fitB=fitPoseDistance(box,b.target,b.dir,aspect,fov),zoom=T.MathUtils.lerp(a.dist/fitA,b.dist/fitB,plan.mix);
 return {dir,target,dist:fitPoseDistance(box,target,dir,aspect,fov)*zoom,rad:b.rad};
}
