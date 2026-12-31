// Grouping is logical only: positions, geometry, and CAD identity stay untouched.
export function baseName(s){const name=String(s||'').normalize('NFC').trim().replace(/\s+/g,' ');return name.replace(/(?:[ _-]+\d+|\.\d{3}|\s*\(\d+\)|(?<=\p{L})\d{2,})$/u,'').trim()||name;}
export function groupParts(parts,mode='auto',deleted=new Set()){
 const groups=new Map();
 function add(key,label,part,kind,layerKey){let row=groups.get(key);if(!row){row={key,label,kind,parts:[],layerKey};groups.set(key,row);}if(!row.parts.includes(part))row.parts.push(part);}
 parts.forEach((part,i)=>{
  if(deleted.has(part))return;
  const m=part.userData.studio||{},name=m.originalName||'',label=name||part.name||'Đối tượng '+(i+1),base=baseName(name);
  const layer=m.layer||'',layerId=m.layerId??layer;
  if(mode==='individual'){add('object:'+i,label,part,'Đối tượng');return;}
  if(mode==='layer'){const layers=m.layerKeys?.length?m.layerKeys:[{id:layerId,name:layer||'Không có layer'}];for(const l of layers)add('layer:'+l.id,l.name||'Không có tên',part,'Layer',l.id);return;}
  if(mode==='auto'&&m.groups?.length){for(const g of m.groups)add('group:'+g.id,g.name||'Group '+g.id,part,'Group Rhino');return;}
  if(base){add('name:'+base.toLocaleLowerCase('vi'),base,part,'Tên');return;}
  if(layer){add('unnamed-layer:'+layerId,layer,part,'Layer (không tên)');return;}
  add('object:'+i,label,part,'Đối tượng');
 });
 return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,'vi',{numeric:true}));
}
