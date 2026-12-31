import * as T from 'three';
import {meshClosure} from './topology.js';
import {MeshBVH, MeshBVHUniformStruct, SAH, shaderStructs, shaderIntersectFunction} from './vendor/bvh/build/index.module.js';
const cache=new Map();
function getBVH(geometry){
 let item=cache.get(geometry);if(item)return item;
 const n=(geometry.index?.count||geometry.attributes.position.count)/3;if(n<4||n>180000)throw new Error('Mesh quá lớn hoặc quá ít facet.');
 // Independent index and no material groups = a single BVH, original CAD untouched.
 const closure=meshClosure(geometry);if(!closure.closed)throw new Error(closure.reason+'; dùng vật liệu Nhanh để giữ màu.');
 const copy=new T.BufferGeometry(),p=geometry.attributes.position,packed=new Float32Array(p.count*3);
 geometry.computeBoundingBox();const center=geometry.boundingBox.getCenter(new T.Vector3()),scale=Math.max(geometry.boundingBox.getSize(new T.Vector3()).length(),1e-12),invScale=1/scale;
 // GLB can use interleaved or normalized attributes. BVH shader receives a packed float buffer,
 // not the original accessor representation. No modification of the source geometry.
 for(let i=0;i<p.count;i++){packed[i*3]=(p.getX(i)-center.x)*invScale;packed[i*3+1]=(p.getY(i)-center.y)*invScale;packed[i*3+2]=(p.getZ(i)-center.z)*invScale;}
 copy.setAttribute('position',new T.BufferAttribute(packed,3));if(geometry.index){const index=new Uint32Array(geometry.index.count);for(let i=0;i<index.length;i++)index[i]=geometry.index.getX(i);copy.setIndex(new T.BufferAttribute(index,1));}copy.computeBoundingBox();
 const bvh=new MeshBVH(copy,{strategy:SAH,maxLeafTris:4,maxDepth:40});const data=new MeshBVHUniformStruct();data.updateFrom(bvh);
 const eps=Math.max(copy.boundingBox.getSize(new T.Vector3()).length()*0.000025,1e-7);
 item={data,copy,eps,center,invScale,inverted:closure.inverted,lengthScale:1/Math.max(copy.boundingBox.getSize(new T.Vector3()).length(),1e-7)};cache.set(geometry,item);return item;
}
export function clearGemCache(){for(const {data,copy} of cache.values()){data.dispose();copy.dispose();}cache.clear();}
export const gemVertex=`
varying vec3 vLocal;
varying vec3 vCameraLocal;
uniform vec3 uLocalCenter;
uniform float uLocalInvScale;
void main(){
 vLocal=(position-uLocalCenter)*uLocalInvScale;
 vCameraLocal=((inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz-uLocalCenter)*uLocalInvScale;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
export const gemFragment=`
precision highp float;
precision highp int;
precision highp usampler2D;
precision highp isampler2D;
precision highp sampler2D;
${shaderStructs}
${shaderIntersectFunction}
uniform BVH uBVH;
uniform float uEps;
uniform mat3 uWorld;
uniform float uMode;
uniform float uIntensity;
uniform float uRoughness;
uniform float uDispersion;
uniform float uIor;
uniform vec3 uAbsorption;
uniform float uLengthScale;
uniform float uColorDensity;
uniform float uWhiteBounce;
uniform vec3 uObserverDir;
uniform float uFacetContrast;
uniform float uGemBrightness;
uniform vec3 uBodyTint;
uniform float uSourceTintGuard;
varying vec3 vLocal;
varying vec3 vCameraLocal;
layout(location=0) out vec4 gemColor;
#define gl_FragColor gemColor

// Analytic HDR softboxes. Each patch has angular extent and soft edges; dark gaps give facet contrast.
float rectLight(vec3 d,vec3 axis,vec3 up,vec2 halfExtent,float edge){
 axis=normalize(axis);vec3 right=normalize(cross(up,axis));up=normalize(cross(axis,right));
 float z=dot(d,axis);if(z<=0.0)return 0.0;
 vec2 p=abs(vec2(dot(d,right),dot(d,up))/z);
 vec2 f=1.0-smoothstep(halfExtent-vec2(edge),halfExtent+vec2(edge),p);return f.x*f.y;
}
vec3 studio(vec3 localDir){
 vec3 d=normalize(uWorld*localDir);float softness=0.025+uRoughness*.28;
 vec3 c=vec3(.20+.16*max(d.y,0.0)+.14*max(-d.y,0.0)+uWhiteBounce*(.05+.11*max(-d.y,0.0))); // sàn sáng: đá hướng xuống không đen
 float k=rectLight(d,vec3(.2,.72,.68),vec3(0,1,0),vec2(.43,.62),softness);
 float l=rectLight(d,vec3(-.87,.4,.28),vec3(0,1,0),vec2(.27,.76),softness);
 float r=rectLight(d,vec3(.91,.27,-.33),vec3(0,1,0),vec2(.17,.65),softness);
 // Split the old overhead white blanket into two narrower strips,
 // separated by a dark central reflection card.
 float t=rectLight(d,vec3(-.35,.91,-.16),vec3(0,0,1),vec2(.17,.43),softness);
 float t2=rectLight(d,vec3(.41,.90,.10),vec3(0,0,1),vec2(.14,.35),softness);
 float streak=rectLight(d,vec3(.07,.99,-.03),vec3(0,0,1),vec2(.075,.23),softness);
 float b=rectLight(d,vec3(.05,-.8,.58),vec3(0,0,1),vec2(.82,.42),softness);
 float p=pow(max(dot(d,normalize(vec3(-.35,.86,-.26))),0.0),240.0);
 float p2=pow(max(dot(d,normalize(vec3(.62,.30,.72))),0.0),360.0);
 c+=vec3(1.0,.985,.965)*k*3.25;
 c+=vec3(.95,.98,1.0)*l*2.35;
 c+=vec3(1.0)*r*3.8+vec3(1.0)*t*2.25+vec3(.985,.99,1.)*t2*1.55+vec3(.97,.985,1.)*streak*1.65+vec3(.97,.985,1.)*b*(.80+uWhiteBounce*.25);
 c+=vec3(1.0)*p*7.+vec3(1.0)*p2*6.;
 if(uMode>1.5)c=c*1.10+vec3(.095);
 else if(uMode>.5)c=max(c-vec3(.07),vec3(.025))*1.18;
 // The camera/black studio card obscures a small cone of reflected
 // directions (especially straight through a round brilliant table).
 // This is angular environment lighting, not a screen-space drawing.
 float lens=smoothstep(.82,.985,dot(d,normalize(uObserverDir)));
 float card=mix(1.0,1.0-lens*.79,clamp(uFacetContrast,0.0,1.0));
 return c*uIntensity*card;
}
float fresnel(float cosI,float cosT,float n1,float n2){
 cosI=clamp(cosI,0.,1.);cosT=clamp(cosT,0.,1.);
 float rs=(n1*cosI-n2*cosT)/max(n1*cosI+n2*cosT,.000001);
 float rp=(n2*cosI-n1*cosT)/max(n2*cosI+n1*cosT,.000001);
 return clamp(.5*(rs*rs+rp*rp),0.,1.);
}
vec3 traceInside(float ior,vec3 incident,vec3 normal){
 vec3 inside=refract(incident,normal,1.0/ior);
 if(dot(inside,inside)<.001)return studio(reflect(incident,normal));
 inside=normalize(inside);
 float f=fresnel(-dot(incident,normal),-dot(inside,normal),1.0,ior);
 vec3 radiance=studio(reflect(incident,normal))*f;
 vec3 weight=vec3(1.0-f);
 vec3 ray=inside,origin=vLocal+inside*uEps*3.0;
 for(int j=0;j<10;j++){
  uvec4 face=uvec4(0u);vec3 n=vec3(0.0),bary=vec3(0.0);float side=0.,dist=0.;
  bool hit=bvhIntersectFirstHit(uBVH,origin,ray,face,n,bary,side,dist);
  if(!hit){radiance+=studio(ray)*weight*.55;break;}
  if(dist<uEps*.2){origin+=ray*uEps*5.0;continue;}
  // Beer-Lambert: longer paths through a colored gem lose more of the
  // wavelengths the material absorbs. Surface Fresnel remains neutral.
  weight *= exp(-uAbsorption * max(dist,0.0) * uLengthScale * uColorDensity);
  vec3 hp=origin+ray*dist;
  n=normalize(n);if(dot(n,ray)>0.0)n=-n;
  vec3 exitDir=refract(ray,n,ior);
  if(dot(exitDir,exitDir)>.00001){
    exitDir=normalize(exitDir);
    float fr=fresnel(-dot(ray,n),-dot(exitDir,n),ior,1.0);
    radiance+=studio(exitDir)*weight*(1.0-fr);weight*=fr;
    if(max(weight.r,max(weight.g,weight.b))<.01)break;
  }
  ray=normalize(reflect(ray,n));origin=hp+ray*uEps*3.0;
  if(j==9)radiance+=studio(ray)*weight*.08;
 }
 return radiance;
}
void main(){
 vec3 incident=normalize(vLocal-vCameraLocal);
 vec3 normal=normalize(cross(dFdx(vLocal),dFdy(vLocal)));
 if(dot(normal,incident)>0.0)normal=-normal;
 vec3 c0=traceInside(uIor,incident,normal);
 // Real diamond dispersion: red bends a little less, blue a little more than green.
 vec3 cr=traceInside(uIor-uDispersion*.45,incident,normal);
 vec3 cb=traceInside(uIor+uDispersion*.55,incident,normal);
 vec3 color=vec3(cr.r,c0.g,cb.b);
 // Retain natural white brilliance, soften exaggerated spectral color very slightly.
 color=mix(color,c0,.26);
 // glTF is often authored in metres and can use stylized low-albedo PBR.
 // Keep a small tinted studio-fill floor on the body, without flattening
 // white Fresnel flashes or changing the geometry. This is a display guard,
 // not a claim of physically exact material measurements.
 float facing=clamp(-dot(incident,normal),0.0,1.0);
 vec3 fill=uBodyTint*(.075+.115*facing)*uIntensity;
 color=mix(color,max(color,fill),uSourceTintGuard);
 // Keep the authored color recognizable when neutral reflections dominate.
 float low=max(max(color.r,color.g),color.b);
 vec3 tinted=mix(color,color*uBodyTint,.32*facing*(1.0-smoothstep(.65,1.8,low)));
 color=mix(color,tinted,uSourceTintGuard);
 // Gentle highlight shoulder before the common renderer tone mapper.
 // Preserve RGB ratios so spectral fire remains visible rather than clipping.
 color=max(color,vec3(.16+.10*facing));color*=uGemBrightness; // sàn độ sáng đá tấm/baguette
 float peak=max(color.r,max(color.g,color.b));
 color/=1.0+.21*max(peak-.85,0.0);
 gl_FragColor=vec4(max(color,vec3(0.0)),1.0);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}
`;
const gems={
 diamond:{label:'Diamond',color:0xffffff,ior:2.417,dispersion:.024,absorption:[0,0,0],roughness:.012},
 ruby:{label:'Ruby',color:0xad0631,ior:1.765,dispersion:.018,absorption:[.32,5.6,3.75],roughness:.014},
 emerald:{label:'Emerald',color:0x0a8151,ior:1.58,dispersion:.014,absorption:[4.7,.55,2.15],roughness:.018},
 sapphire:{label:'Sapphire',color:0x154c9f,ior:1.765,dispersion:.018,absorption:[6.0,2.9,.35],roughness:.014},
};
export function createGemMaterial(mesh,type='diamond',authoredColor=null,options={}){
 const preset=gems[type];if(!preset)throw Error('Không hỗ trợ loại đá.');
 if(mesh.isSkinnedMesh||mesh.morphTargetInfluences?.some(v=>v!==0))throw Error('Đá glTF có skin / morph, dùng Nhanh để giữ hình học.');
 const {data,eps,lengthScale,inverted,center,invScale}=getBVH(mesh.geometry);
 let absorption=new T.Vector3(...preset.absorption),displayColor=new T.Color(preset.color);
 if(authoredColor?.isColor&&type!=='diamond'){
  // Use source tint only when it matches the chosen stone family; constrain density,
  // so nearly zero RGB input cannot extinguish the entire gem.
  const c=authoredColor;const match=type==='ruby'?c.r>c.g*1.4&&c.r>c.b*1.2:type==='emerald'?c.g>c.r*1.4&&c.g>c.b*.9:c.b>c.r*1.4&&c.b>c.g*1.15;
  if(match){let max=Math.max(c.r,c.g,c.b,.015);const a=new T.Vector3(c.r,c.g,c.b).multiplyScalar(1/max);a.set(-Math.log(Math.max(a.x,.035))*1.7,-Math.log(Math.max(a.y,.035))*1.7,-Math.log(Math.max(a.z,.035))*1.7);absorption.lerp(a,.27);displayColor.copy(c);}
 }
 const bodyTint=displayColor.clone();bodyTint.multiplyScalar(1/Math.max(bodyTint.r,bodyTint.g,bodyTint.b,0.000001));bodyTint.r=Math.max(bodyTint.r,.035);bodyTint.g=Math.max(bodyTint.g,.035);bodyTint.b=Math.max(bodyTint.b,.035);
 const mat=new T.ShaderMaterial({name:preset.label+' · BVH ray traced facets',glslVersion:T.GLSL3,side:inverted?T.BackSide:T.FrontSide,vertexShader:gemVertex,fragmentShader:gemFragment,
 uniforms:{uBVH:{value:data},uEps:{value:eps},uLocalCenter:{value:center},uLocalInvScale:{value:invScale},uBodyTint:{value:bodyTint},uSourceTintGuard:{value:options.gltf?1:0},uWorld:{value:new T.Matrix3()},uMode:{value:0},uIntensity:{value:1},uRoughness:{value:preset.roughness},uDispersion:{value:preset.dispersion},uIor:{value:preset.ior},uAbsorption:{value:absorption},uLengthScale:{value:lengthScale},uColorDensity:{value:1},uWhiteBounce:{value:0},uObserverDir:{value:new T.Vector3(0,0,1)},uFacetContrast:{value:.65},uGemBrightness:{value:.92}},toneMapped:true,transparent:false});
 mat.color=displayColor;Object.defineProperty(mat,'roughness',{get:()=>mat.uniforms.uRoughness.value,set:v=>{mat.uniforms.uRoughness.value=v;}});
 mat.userData.raytracedGem=true;mat.userData.gemType=type;
 const observer=new T.Vector3(),worldCenter=new T.Vector3();
 mat.onBeforeRender=(renderer,scene,camera,geometry,object)=>{
  mat.uniforms.uWorld.value.setFromMatrix4(object.matrixWorld);worldCenter.copy(center).applyMatrix4(object.matrixWorld);observer.setFromMatrixPosition(camera.matrixWorld).sub(worldCenter).normalize();mat.uniforms.uObserverDir.value.copy(observer);mat.uniforms.uFacetContrast.value=scene.userData.facetContrast??.65;mat.uniforms.uGemBrightness.value=scene.userData.gemBrightness??.92;mat.uniforms.uIntensity.value=scene.environmentIntensity??1;mat.uniforms.uMode.value=scene.userData.lightMode??0;const c=scene.background;mat.uniforms.uWhiteBounce.value=c?.isColor?T.MathUtils.clamp((c.r+c.g+c.b)/3,0,1):0;mat.uniformsNeedUpdate=true;
 };
 return mat;
}

// Compatibility for the existing native shader test harness.
export const createDiamondMaterial=mesh=>createGemMaterial(mesh,'diamond');
