import * as T from 'three';
// Software fallback: perspective-correct interpolated vertex normals + per-pixel lighting/depth.
// It is NOT a full gemstone ray tracer, but metal no longer uses one flat color per triangle.
const clamp=x=>Math.max(0,Math.min(1,x));
const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export class CPUView{
 constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d',{alpha:true});this.capabilities={maxTextureSize:3072};this.dpr=1;this.toneMappingExposure=1;this.last=0;this.isCPU=true;this._image=null;this._depth=null;}
 setPixelRatio(n){this.dpr=n;}getPixelRatio(){return this.dpr;}
 setSize(w,h){const ww=Math.max(1,Math.round(w*this.dpr)),hh=Math.max(1,Math.round(h*this.dpr));if(this.domElement.width!==ww||this.domElement.height!==hh){this.domElement.width=ww;this.domElement.height=hh;this._image=null;this._depth=null;}}
 setAnimationLoop(f){const frame=()=>{requestAnimationFrame(frame);if(performance.now()-this.last>70){this.last=performance.now();f();}};requestAnimationFrame(frame);}
 render(scene,camera,region=null,sketch=null){
  const ctx=this.ctx,w=this.domElement.width,h=this.domElement.height;if(w<2||h<2)return;
  if(!this._image||this._image.width!==w||this._image.height!==h){this._image=ctx.createImageData(w,h);this._depth=new Float32Array(w*h);}
  const img=this._image,px=img.data,packed=new Uint32Array(px.buffer),depth=this._depth;
  const regionStart=region?.x0??0,regionEnd=region?.x1??w;
  if(sketch){if(!this.sketchNormals||this.sketchNormals.length!==w*h){this.sketchNormals=new Uint32Array(w*h);this.sketchParts=new Uint32Array(w*h);this.sketchDepth=new Float32Array(w*h);}this.sketchNormals.fill(0);this.sketchParts.fill(0);this.sketchDepth.fill(Infinity);}
  let background=0;if(scene.background?.isColor){const bg=scene.background.getHex();background=(0xff000000|((bg&255)<<16)|(bg&0xff00)|((bg>>16)&255))>>>0;}
  if(regionStart===0&&regionEnd===w){depth.fill(Infinity);packed.fill(background);}else for(let y=0;y<h;y++){depth.fill(Infinity,y*w+regionStart,y*w+regionEnd);packed.fill(background,y*w+regionStart,y*w+regionEnd);}
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  let total=0;const list=[];scene.traverseVisible(m=>{if(m.isMesh&&m.layers.test(camera.layers)&&m.geometry?.attributes.position){list.push(m);total+=(m.geometry.index?.count||m.geometry.attributes.position.count)/3;}});
  if(total>(sketch?1000000:250000)){ctx.putImageData(img,0,0);ctx.fillStyle='#8b221d';ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText('Mô hình quá nặng cho CPU preview. Hãy dùng WebGL 2.',w/2,h/2);return;}
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),mx=new T.Matrix4(),normalMat=new T.Matrix3(),p=new T.Vector3(),n=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),face=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3(),clip=new T.Vector4();
  const cx=camera.position.x,cy=camera.position.y,cz=camera.position.z;
  const exposure=this.toneMappingExposure*(scene.environmentIntensity||1)/1.12,lightMode=scene.userData.lightMode||0;
  let partId=0;const viewMatrix=camera.matrixWorldInverse.elements;
  for(const mesh of list){
   partId++;const sketchStone=sketch&&sketch.role(mesh)==='stone';
   const g=mesh.geometry,positions=g.attributes.position,normals=g.attributes.normal,index=g.index,material=Array.isArray(mesh.material)?mesh.material[0]:mesh.material;if(!material||material.visible===false)continue;
   const base=(material.color||new T.Color(0xd0d0d0)).clone();T.ColorManagement.workingToColorSpace(base,T.SRGBColorSpace);
   const cad=material.userData?.cadPreview===true,flat=material.flatShading===true;
   const br=base.r,bg=base.g,bb=base.b,metal=(material.metalness||0)>.5,gem=(material.transmission||0)>.5,rough=material.roughness??.18;
   const double=!!sketch||material.side===T.DoubleSide,flip=mesh.matrixWorld.determinant()<0;
   const N=positions.count; // screen x,y,z, invW; world position xyz; transformed normal xyz
   const vert=new Float32Array(N*10);
   mx.multiplyMatrices(vp,mesh.matrixWorld);normalMat.getNormalMatrix(mesh.matrixWorld);
   for(let i=0;i<N;i++){
    const z=i*10;p.fromBufferAttribute(positions,i);clip.set(p.x,p.y,p.z,1).applyMatrix4(mx);const q=1/clip.w;
    vert[z]=(clip.x*q*.5+.5)*w;vert[z+1]=(.5-clip.y*q*.5)*h;vert[z+2]=clip.z*q;vert[z+3]=q;
    p.applyMatrix4(mesh.matrixWorld);vert[z+4]=p.x;vert[z+5]=p.y;vert[z+6]=p.z;if(normals){n.fromBufferAttribute(normals,i).applyMatrix3(normalMat).normalize();vert[z+7]=n.x;vert[z+8]=n.y;vert[z+9]=n.z;}
   }
   const count=index?index.count:N;
   for(let i=0;i<count;i+=3){
    const i0=(index?index.getX(i):i)*10,i1=(index?index.getX(i+1):i+1)*10,i2=(index?index.getX(i+2):i+2)*10;
    const x0=vert[i0],y0=vert[i0+1],z0=vert[i0+2],q0=vert[i0+3],x1=vert[i1],y1=vert[i1+1],z1=vert[i1+2],q1=vert[i1+3],x2=vert[i2],y2=vert[i2+1],z2=vert[i2+2],q2=vert[i2+3];
    if(q0<=0||q1<=0||q2<=0||z0< -1||z1< -1||z2< -1||z0>1&&z1>1&&z2>1)continue;
    const area=(x1-x0)*(y2-y0)-(y1-y0)*(x2-x0);if(!Number.isFinite(area)||Math.abs(area)<1e-7)continue;
    const back=flip?area<0:area>0;if(back&&!double)continue;
    if(gem||flat||!normals||sketchStone){a.fromArray(vert,i0+4);b.fromArray(vert,i1+4);c.fromArray(vert,i2+4);face.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a)).normalize();if(flip)face.negate();if(back)face.negate();}
    const minx=Math.max(regionStart,Math.ceil(Math.min(x0,x1,x2)-.5)),maxx=Math.min(regionEnd-1,Math.floor(Math.max(x0,x1,x2)-.5)),miny=Math.max(0,Math.ceil(Math.min(y0,y1,y2)-.5)),maxy=Math.min(h-1,Math.floor(Math.max(y0,y1,y2)-.5));if(maxx<minx||maxy<miny)continue;
    const invA=1/area,dx0=(y1-y2)*invA,dx1=(y2-y0)*invA,dy0=(x2-x1)*invA,dy1=(x0-x2)*invA;
    const start0=((x1-(minx+.5))*(y2-(miny+.5))-(y1-(miny+.5))*(x2-(minx+.5)))*invA;
    const start1=((x2-(minx+.5))*(y0-(miny+.5))-(y2-(miny+.5))*(x0-(minx+.5)))*invA;
    for(let y=miny;y<=maxy;y++){
     let l0=start0+dy0*(y-miny),l1=start1+dy1*(y-miny);
     for(let x=minx;x<=maxx;x++,l0+=dx0,l1+=dx1){
      const l2=1-l0-l1;if(l0< -1e-6||l1< -1e-6||l2< -1e-6)continue;const k=y*w+x,z=l0*z0+l1*z1+l2*z2;if(z>=depth[k]||z>1)continue;depth[k]=z;
      const wsum=l0*q0+l1*q1+l2*q2;if(Math.abs(wsum)<1e-14)continue;const iw=1/wsum,u=l0*q0*iw,v=l1*q1*iw,t=l2*q2*iw;
      let nx,ny,nz;if(gem||flat||!normals||sketchStone){nx=face.x;ny=face.y;nz=face.z;}else{nx=vert[i0+7]*u+vert[i1+7]*v+vert[i2+7]*t;ny=vert[i0+8]*u+vert[i1+8]*v+vert[i2+8]*t;nz=vert[i0+9]*u+vert[i1+9]*v+vert[i2+9]*t;const nn=(back?-1:1)/Math.max(1e-10,Math.hypot(nx,ny,nz));nx*=nn;ny*=nn;nz*=nn;}
      if(sketch){
       const sx=nx*viewMatrix[0]+ny*viewMatrix[4]+nz*viewMatrix[8],sy=nx*viewMatrix[1]+ny*viewMatrix[5]+nz*viewMatrix[9],sz=nx*viewMatrix[2]+ny*viewMatrix[6]+nz*viewMatrix[10];
       const light=Math.max(0,Math.min(1,sx*-.42+sy*.56+sz*.71)),rim=1-Math.min(1,Math.abs(sz));
       // Smooth graphite tonal shading for metal, flat polygon tones for real stone facets.
       const shade=sketchStone?Math.max(.03,Math.min(.84,.10+.78*(1-light)+rim*.13)):.04+.46*(1-light)+rim*.18;
       this.sketchNormals[k]=(Math.round((sx+1)*127.5)&255)|((Math.round((sy+1)*127.5)&255)<<8)|((Math.round((sz+1)*127.5)&255)<<16);
       this.sketchParts[k]=partId|(sketchStone?0x80000000:0);this.sketchDepth[k]=iw;
       const j=k*4;px[j]=Math.round(255*shade);px[j+1]=px[j];px[j+2]=px[j];px[j+3]=255;continue;
      }
      let vx=cx-(vert[i0+4]*u+vert[i1+4]*v+vert[i2+4]*t),vy=cy-(vert[i0+5]*u+vert[i1+5]*v+vert[i2+5]*t),vz=cz-(vert[i0+6]*u+vert[i1+6]*v+vert[i2+6]*t);const vi=1/Math.max(1e-10,Math.hypot(vx,vy,vz));vx*=vi;vy*=vi;vz*=vi;
      const d=2*(nx*vx+ny*vy+nz*vz),rx=d*nx-vx,ry=d*ny-vy,rz=d*nz-vz;
      const s1=Math.max(0,rx*.254+ry*.762+rz*.596),s2=Math.max(0,-rx*.681+ry*.419+rz*.599),s3=Math.max(0,rx*.78+ry*.36-rz*.51);
      const sharp=Math.max(5,43-rough*69),spec=Math.pow(s1,sharp),soft=Math.pow(s2,5),strip=Math.pow(s3,Math.max(4,sharp*.55));
      const ambient=.19+.42*Math.pow(Math.abs(ry),1.45)+.20*Math.max(0,rz),diffuse=.25+.44*Math.max(0,nx*.254+ny*.762+nz*.596)+.20*Math.max(0,-nx*.681+ny*.419+nz*.599);
      let shade=metal?.18+.83*ambient+.48*spec+.33*soft+.22*strip:gem?.18+.72*Math.pow(Math.abs(ry),2)+.55*spec+.25*soft:diffuse;shade*=cad?1:exposure*(lightMode===1?.92:lightMode===2?1.12:1);
      let white=metal?.12*spec+.045*soft:gem?.07+.55*spec:spec*.20;const noise=(bayer[(y&3)*4+(x&3)]-7.5)/16;
      let j=k*4;px[j]=Math.round(clamp(br*shade+white)*255+noise);px[j+1]=Math.round(clamp(bg*shade+white)*255+noise);px[j+2]=Math.round(clamp(bb*shade+white)*255+noise);px[j+3]=255;
     }
    }
   }
  }
  if(!sketch)ctx.putImageData(img,0,0);
 }
}
