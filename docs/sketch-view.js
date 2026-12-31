import {CPUView} from './cpu-view.js';
// Technical pencil preview derived ONLY from the uploaded geometry. Front
// surfaces win a depth test; contours from IDs, discontinuities and real normals.
// No projected rear edges, wire triangles, image generation, or geometry changes.
const hash=(x,y)=>{let v=Math.imul(x+1,374761393)^Math.imul(y+1,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const normalDelta=(a,b)=>{const x=(a&255)-(b&255),y=((a>>>8)&255)-((b>>>8)&255),z=((a>>>16)&255)-((b>>>16)&255);return x*x+y*y+z*z;};
export class SketchView{
 constructor(scene,camera){this.scene=scene;this.camera=camera;this.raster=new CPUView();this.raster.setPixelRatio(1);this.paper=document.createElement('canvas');this.paperCtx=this.paper.getContext('2d',{alpha:false});this.output=null;this.cacheKey=null;}
 clear(){this.cacheKey=null;}
 render(target,meshes,shown,role,opts={}){
  const total=shown.reduce((a,m)=>a+(m.geometry.index?.count||m.geometry.attributes.position.count)/3,0);if(total>1000000){const c=target.getContext('2d');c.fillStyle='#f8f7f4';c.fillRect(0,0,target.width,target.height);c.fillStyle='#555';c.font='16px sans-serif';c.textAlign='center';c.fillText('Mesh quá nặng để phác thảo. Chọn Lưới CAD màu.',target.width/2,target.height/2);c.textAlign='left';return;}
  const w=target.width,h=target.height,s=Math.min(1,900/Math.max(w,h)),rw=Math.max(2,Math.round(w*s)),rh=Math.max(2,Math.round(h*s));
  // Avoid rerasterizing an unmoving viewport. Cache requires identical camera,
  // root transforms, visible parts, and geometry; export advances new angles.
  let key=rw+'x'+rh+'|'+this.camera.projectionMatrix.elements.join(',')+'|'+this.camera.matrixWorld.elements.join(',')+'|'+shown.map(m=>m.id+':'+m.geometry.id+':'+role(m)+':'+m.matrixWorld.elements.join(',')).join(';');
  if(this.cacheKey!==key){
   this.raster.setSize(rw,rh);this.paper.width=rw;this.paper.height=rh;
   const shownSet=new Set(shown),saved=meshes.map(m=>[m,m.visible]),mask=this.camera.layers.mask,bg=this.scene.background;
   try{
    for(const [m,v] of saved)m.visible=v&&shownSet.has(m);
    this.camera.layers.set(0);this.scene.background=null;
    this.raster.render(this.scene,this.camera,null,{role});
   }finally{for(const [m,v] of saved)m.visible=v;this.camera.layers.mask=mask;this.scene.background=bg;}
   this.buildPaper(rw,rh);this.cacheKey=key;
  }
  const ctx=target.getContext('2d');ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(this.paper,0,0,w,h);ctx.restore();
 }
 buildPaper(w,h){
  const rr=this.raster,p=rr.sketchParts,n=rr.sketchNormals,z=rr.sketchDepth,src=rr._image.data;
  if(!this.output||this.output.width!==w||this.output.height!==h)this.output=this.paperCtx.createImageData(w,h);
  const dst=this.output.data;
  let minX=w,minY=h,maxX=0,maxY=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const k=y*w+x;if(p[k]){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}}
  const centerX=w*.5,centerY=h*.5;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=y*w+x,j=k*4,id=p[k],grain=hash(x,y),grain2=hash(Math.floor(x/2),Math.floor(y/2));
   let tone=248+(grain-.5)*4+(grain2-.5)*2;
   if(id){
    const shade=src[j]/255,stone=!!(id&0x80000000);
    // Graphite grain and hatching, darkest at real shaded surfaces.
    const stripe1=((x+y*1.6+grain2*1.35)%5.4+5.4)%5.4<.91;
    const stripe2=((x*1.35-y+grain*.8)%7.5+7.5)%7.5<.68;
    tone=248-shade*(stone?79:65)-(stripe1?shade*38:0)-(stripe2?Math.max(0,shade-.30)*34:0)-(grain-.45)*shade*14;
    let edge=0;
    for(const neighbor of [x>0?k-1:-1,x<w-1?k+1:-1,y>0?k-w:-1,y<h-1?k+w:-1]){
     if(neighbor<0||!p[neighbor]){edge=Math.max(edge,.82);continue;}
     const dz=Math.abs(z[k]-z[neighbor])/Math.max(.0001,Math.min(z[k],z[neighbor]));
     const nd=normalDelta(n[k],n[neighbor]);
     // Only real depth discontinuities, boundaries between parts, and sharp
     // surface normals; smooth adjacent mesh triangles are not outlined.
     if(dz>.014)edge=Math.max(edge,.70);
     else if(p[neighbor]!==id&&dz>.0015)edge=Math.max(edge,.44);
     else if(stone&&nd>1250)edge=Math.max(edge,.47);
     else if(!stone&&nd>6500)edge=Math.max(edge,.40);
    }
    tone-=edge*(106+grain*34);
   }else if(minX<=maxX){
    // Faint drafting construction lines on paper, never through the model.
    const guideX=Math.abs(x-centerX)<.52&&y>minY-h*.09&&y<maxY+h*.09;
    const guideY=Math.abs(y-centerY)<.52&&x>minX-w*.10&&x<maxX+w*.10;
    if(guideX||guideY)tone-=18+(grain-.5)*5;
   }
   tone=clamp(tone,47,255);
   dst[j]=Math.round(tone);dst[j+1]=Math.round(tone-.7);dst[j+2]=Math.round(tone-1.8);dst[j+3]=255;
  }
  this.paperCtx.putImageData(this.output,0,0);
 }
}
