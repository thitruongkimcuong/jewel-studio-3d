import * as T from 'three';
// Vertex IDs only; no position is moved. Check neighboring hash cells to avoid seam splits.
export function weldIds(p,tolerance){
 const ids=new Int32Array(p.count),reps=[],cells=new Map(),exact=new Map();const tol2=tolerance*tolerance;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),raw=x+','+y+','+z;
  let id=exact.get(raw);if(id!==undefined){ids[i]=id;continue;}
  const a=Math.floor(x/tolerance),b=Math.floor(y/tolerance),c=Math.floor(z/tolerance);id=-1;
  search:for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
   const bucket=cells.get((a+dx)+','+(b+dy)+','+(c+dz));if(!bucket)continue;for(const candidate of bucket){const r=reps[candidate];if((x-r[0])**2+(y-r[1])**2+(z-r[2])**2<=tol2){id=candidate;break search;}}
  }
  if(id<0){id=reps.length;reps.push([x,y,z]);const key=a+','+b+','+c;let bucket=cells.get(key);if(!bucket){bucket=[];cells.set(key,bucket);}bucket.push(id);}
  exact.set(raw,id);ids[i]=id;
 }
 return {ids,vertexCount:reps.length};
}
export function geometryScale(g){if(!g.boundingBox)g.computeBoundingBox();return Math.max(g.boundingBox.getSize(new T.Vector3()).length(),1e-9);}
export function meshClosure(g){
 const p=g.attributes.position,idx=g.index,scale=geometryScale(g),n=(idx?.count||p.count)/3;
 if(n<4||n>180000)return {closed:false,reason:'Mesh quá lớn hoặc quá ít facet'};
 const {ids}=weldIds(p,Math.max(scale*1e-6,1e-9)),edges=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),v=new T.Vector3(),center=g.boundingBox.getCenter(new T.Vector3());let volume=0;
 for(let i=0;i<n*3;i+=3){
  const ia=idx?idx.getX(i):i,ib=idx?idx.getX(i+1):i+1,ic=idx?idx.getX(i+2):i+2,aa=ids[ia],bb=ids[ib],cc=ids[ic];
  if(aa===bb||aa===cc||bb===cc)continue;
  for(const [x,y] of [[aa,bb],[bb,cc],[cc,aa]]){const key=x<y?x+':'+y:y+':'+x;const e=edges.get(key)||[0,0];e[0]++;e[1]+=x<y?1:-1;edges.set(key,e);}
  a.fromBufferAttribute(p,ia).sub(center);b.fromBufferAttribute(p,ib).sub(center);c.fromBufferAttribute(p,ic).sub(center);volume+=a.dot(v.crossVectors(b,c))/6;
 }
 let bad=0;for(const e of edges.values())if(e[0]!==2||e[1]!==0)bad++;
 const closed=edges.size>0&&!bad&&Math.abs(volume)>scale**3*1e-10;
 return {closed,reason:closed?'Mesh kín':bad?'Mesh hở / winding không đồng nhất ('+bad+' cạnh)':'Mesh không có thể tích',inverted:volume<0,bad,volume};
}
export function splitConnectedComponents(geometry){
 const n=(geometry.index?.count||geometry.attributes.position.count)/3;if(n>600000)return {components:[geometry],skipped:'Mesh > 600k tam giác, chưa tự tách để tránh quá tải'};
 const src=geometry.index?geometry.toNonIndexed():geometry,p=src.attributes.position;const {ids}=weldIds(p,Math.max(geometryScale(src)*1e-6,1e-9));
 const parent=new Int32Array(n),rank=new Uint8Array(n);for(let i=0;i<n;i++)parent[i]=i;
 function find(a){while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a];}return a;}
 function union(a,b){a=find(a);b=find(b);if(a===b)return;if(rank[a]<rank[b])parent[a]=b;else{parent[b]=a;if(rank[a]===rank[b])rank[a]++;}}
 const edges=new Map();for(let tri=0;tri<n;tri++){
  const a=ids[tri*3],b=ids[tri*3+1],c=ids[tri*3+2];for(const [x,y] of [[a,b],[b,c],[c,a]]){if(x===y)continue;const key=x<y?x+':'+y:y+':'+x;const previous=edges.get(key);if(previous!==undefined)union(tri,previous);else edges.set(key,tri);}
 }
 const groups=new Map();for(let i=0;i<n;i++){const key=find(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}
 if(groups.size<=1||groups.size>1500){if(src!==geometry)src.dispose();return {components:[geometry],skipped:groups.size>1500?'Quá 1.500 mesh rời; giữ file gộp để tránh quá tải':null};}
 const components=[];for(const faces of groups.values()){
  const g=new T.BufferGeometry();for(const [name,attribute] of Object.entries(src.attributes)){const out=new attribute.array.constructor(faces.length*3*attribute.itemSize);let pos=0;for(const face of faces){const start=face*3*attribute.itemSize;out.set(attribute.array.subarray(start,start+3*attribute.itemSize),pos);pos+=3*attribute.itemSize;}g.setAttribute(name,new T.BufferAttribute(out,attribute.itemSize,attribute.normalized));}
  g.computeBoundingBox();components.push(g);
 }
 if(src!==geometry)src.dispose();return {components,skipped:null};
}
