import * as T from 'three';

// Shared geometry and one camera, one renderer. CAD meshes live on layer 1;
// original render materials, geometry, scene UI and ray tracing remain on 0.
export const CAD_COLORS={metal:0xc9a227,stone:0xa9dcff,prong:0x8b3fd9,aux:0x9da7af};
export const splitColumn=(width,fraction)=>Math.max(0,Math.min(width,Math.round(width*Math.max(0,Math.min(1,fraction)))));
export const localColumn=(width,offset,fullWidth,fraction)=>Math.max(0,Math.min(width,splitColumn(fullWidth,fraction)-offset));
export function cadRole(mesh){
 const d=mesh.userData||{},s=d.studio||{},name=[s.originalName,mesh.name,s.layer,...(s.layerKeys||[]).map(l=>l.name)].filter(Boolean).join(' ');
 if(s.aux||d.materialClass==='aux')return 'aux';
 if(/prong|claw|chấu|chau|móng|mong|bead|pav[eé][ _-]*grain/i.test(name))return 'prong';
 if(['diamond','ruby','emerald','sapphire'].includes(d.autoType))return 'stone';
 if(['white','gold','rose'].includes(d.autoType))return 'metal';
 if(d.materialClass==='gem')return 'stone';
 if(d.materialClass==='metal')return 'metal';
 if(/diamond|gem|stone|ruby|emerald|sapphire|kim cương/i.test(name))return 'stone';
 return 'metal';
}
export class CompareView{
 constructor(renderer,scene,camera){
  this.renderer=renderer;this.scene=scene;this.camera=camera;this.clones=new Map();
  this.background=new T.Color(0xeef1f5);
  this.materials={
   metal:new T.MeshLambertMaterial({color:CAD_COLORS.metal,toneMapped:false,side:T.DoubleSide}),
   prong:new T.MeshLambertMaterial({color:CAD_COLORS.prong,toneMapped:false,side:T.DoubleSide}),
   stone:new T.MeshPhongMaterial({color:CAD_COLORS.stone,flatShading:true,shininess:32,specular:0x303840,toneMapped:false,side:T.DoubleSide}),
   aux:new T.MeshLambertMaterial({color:CAD_COLORS.aux,toneMapped:false,side:T.DoubleSide})
  };
  for(const m of Object.values(this.materials))m.userData.cadPreview=true;
  // Fixed CAD lighting: independent of the render exposure and studio presets.
  const ambient=new T.AmbientLight(0xffffff,.65),key=new T.DirectionalLight(0xffffff,1.7),fill=new T.DirectionalLight(0xffffff,.6);
  key.position.set(4,7,6);fill.position.set(-5,2,-3);
  for(const light of [ambient,key,fill]){light.layers.set(1);scene.add(light);}
 }
 sync(meshes,roleResolver=cadRole){
  for(const m of meshes){
   if(!m.geometry?.attributes?.position)continue;
   let clone=this.clones.get(m);
   // Do not allocate auxiliaries or heavy geometry until explicitly shown.
   if(!clone&&!m.visible)continue;
   const role=roleResolver(m);
   if(!clone){
    clone=new T.Mesh(m.geometry,this.materials[role]);clone.layers.set(1);clone.name='CAD preview';clone.userData.compareOnly=true;
    clone.matrixAutoUpdate=false;clone.matrix.identity();m.add(clone);this.clones.set(m,clone);
   }
   clone.geometry=m.geometry;clone.material=this.materials[role];
  }
 }
 clear(){for(const clone of this.clones.values())clone.removeFromParent();this.clones.clear();}
 render(meshes,fraction,fullWidth=null,offset=0,roleResolver=cadRole){
  const {renderer:r,scene,camera}=this,w=r.domElement.width,h=r.domElement.height;
  if(!w||!h)return;
  this.sync(meshes,roleResolver);
  const col=localColumn(w,offset,fullWidth??w,fraction),mask=camera.layers.mask,bg=scene.background;
  const oldAuto=r.autoClear,oldTest=r.isCPU?false:r.getScissorTest(),oldScissor=r.isCPU?null:r.getScissor(new T.Vector4());
  const oldViewport=r.isCPU?null:r.getViewport(new T.Vector4());
  // Three's public scissor takes logical pixels and rounds after pixelRatio.
  // A subpixel epsilon prevents floating-point roundoff at fractional DPR.
  const dpr=r.getPixelRatio();
  try{
   if(!r.isCPU){r.autoClear=true;r.setScissorTest(true);}
   const pass=(x0,x1,cad)=>{
    if(x1<=x0)return;
    camera.layers.set(cad?1:0);scene.background=cad?(bg?this.background:null):bg;
    if(r.isCPU)r.render(scene,camera,{x0,x1});
    else {r.setScissor((x0+.1)/dpr,0,(x1-x0+.1)/dpr,(h+.1)/dpr);r.render(scene,camera);}
   };
   pass(0,col,true);pass(col,w,false);
  }finally{
   camera.layers.mask=mask;scene.background=bg;
   if(!r.isCPU){r.autoClear=oldAuto;r.setScissor(oldScissor);r.setViewport(oldViewport);r.setScissorTest(oldTest);}
  }
 }
}
// PNG carries the same split/labels with no extra panel or screenshot scaling.
export function stampComparison(ctx,width,height,fraction){
 const x=splitColumn(width,fraction),scale=Math.max(1,width/1080),pad=Math.round(18*scale),font=Math.round(16*scale),bh=Math.round(32*scale);
 if(x>0&&x<width){ctx.fillStyle='#ffffff';const lw=Math.max(2,Math.round(2*scale));ctx.fillRect(Math.max(0,x-Math.floor(lw/2)),0,lw,height);}
 ctx.font='700 '+font+'px system-ui,sans-serif';ctx.textBaseline='middle';
 const label=(txt,left,space,bg,fg)=>{const bw=Math.ceil(ctx.measureText(txt).width+24*scale);if(space<bw+pad*2)return;const x0=left?pad:width-pad-bw;ctx.fillStyle=bg;ctx.fillRect(x0,pad,bw,bh);ctx.fillStyle=fg;ctx.fillText(txt,x0+12*scale,pad+bh/2);};
 label('CAD',true,x,'#354047','#ffffff');label('RENDER',false,width-x,'#ffffff','#182422');
}
