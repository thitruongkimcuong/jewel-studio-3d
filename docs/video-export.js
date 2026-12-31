// Local-only canvas video export. WebCodecs gives one exact timestamp per frame, even on slow GPUs.
const tick=(ms=0)=>new Promise(resolve=>setTimeout(resolve,ms));
const WAIT_MS=12000;
const abort=()=>new DOMException('Đã hủy render video.','AbortError');
export function videoSize(aspect,quality){const short=quality==='720'?720:1080;const long=Math.round(short*16/9/2)*2;return aspect==='portrait'?[short,long]:aspect==='landscape'?[long,short]:[short,short];}
const bitRate=(w,h,fps)=>Math.round(Math.max(6e6,w*h*fps*.25));
function candidates(format,width,height,fps,alpha=false){
 const base={width,height,framerate:fps,bitrate:bitRate(width,height,fps),latencyMode:'realtime'};
 const out=[];
 // Prefer a software encoder for canvas exports: GPU drivers can accept
 // a configuration but stall on the first queue flush. Preserve MP4 priority.
 const profiles=['avc1.42002a','avc1.4d002a','avc1.64002a'];
 if(format!=='webm')for(const hardwareAcceleration of ['prefer-software','no-preference'])for(const codec of profiles)out.push({format:'mp4',muxCodec:'avc',config:{...base,codec,hardwareAcceleration,avc:{format:'avc'}}});
 if(format!=='mp4')for(const [codec,muxCodec] of (alpha?[['vp09.00.41.08','V_VP9']]:[['vp8','V_VP8'],['vp09.00.41.08','V_VP9']]))out.push({format:'webm',muxCodec,config:{...base,codec,hardwareAcceleration:'prefer-software',...(alpha?{alpha:'keep'}:{})}});
 return out;
}
// The browser may never settle a codec promise (hardware/driver failure).
// Poll cancellation independently of the promise. Always clean up timers.
export async function boundedWait(promise,check,label,timeout=WAIT_MS){
 let done=false,value,error;Promise.resolve(promise).then(v=>{value=v;done=true;},e=>{error=e;done=true;});
 const start=Date.now();
 while(!done){check();if(Date.now()-start>=timeout){const e=new Error(label+' quá thời gian chờ');e.name='CodecTimeout';throw e;}await tick(50);}
 check();if(error)throw error;return value;
}
async function waitQueue(encoder,check,onProgress,label,fraction){
 const start=Date.now();let last=encoder.encodeQueueSize,changed=start,reported=false;
 while(encoder.encodeQueueSize>4){
  check();const now=Date.now(),n=encoder.encodeQueueSize;if(n<last){last=n;changed=now;}
  if(now-changed>=WAIT_MS){const e=new Error('Bộ mã hóa không tiếp nhận thêm khung hình');e.name='CodecTimeout';throw e;}
  if(!reported&&now-start>=500){onProgress(fraction,label+' · đang chờ bộ mã hóa…');reported=true;}
  await tick(25);
 }
}
async function webCodecs(o,choice){
 const {canvas,width,height,fps,seconds,renderFrame,onProgress,isCanceled,alpha}=o;const {format,muxCodec,config}=choice;
 const mod=format==='mp4'?await import('./vendor/mp4-muxer/build/mp4-muxer.mjs'):await import('./vendor/webm-muxer/build/webm-muxer.mjs');
 const target=new mod.ArrayBufferTarget(),muxer=new mod.Muxer({target,video:{codec:muxCodec,width,height,frameRate:fps,...(alpha?{alpha:true}:{})},...(format==='mp4'?{fastStart:'in-memory'}:{})});
 let failure=null,chunks=0;
 const encoder=new VideoEncoder({output:(chunk,meta)=>{try{muxer.addVideoChunk(chunk,meta);chunks++;}catch(e){failure=e;}},error:e=>{failure=e;}});
 function check(){if(isCanceled())throw abort();if(failure)throw failure;}
 try{
  encoder.configure(config);const frames=Math.round(seconds*fps);
  for(let i=0;i<frames;i++){
   check();renderFrame(i/frames);const timestamp=Math.round(i*1e6/fps),duration=Math.round((i+1)*1e6/fps)-timestamp;
   const frame=new VideoFrame(canvas,{timestamp,duration,alpha:alpha?'keep':'discard'});
   try{encoder.encode(frame,{keyFrame:i%(fps*2)===0});}finally{frame.close();}
   if(encoder.encodeQueueSize>8)await waitQueue(encoder,check,onProgress,'Khung '+(i+1)+'/'+frames,(i+1)/frames*.96);
   if((i%2)===0||i===frames-1){onProgress((i+1)/frames*.96,'Đang render từng khung hình ('+(i+1)+'/'+frames+') · '+format.toUpperCase());await tick();}
  }
  check();onProgress(.98,'Đang đóng gói '+format.toUpperCase()+'…');await boundedWait(encoder.flush(),check,'Đóng gói '+format.toUpperCase());check();if(chunks!==frames)throw Error('Bộ mã hóa trả '+chunks+'/'+frames+' khung hình. Thử bộ mã hóa khác.');muxer.finalize();
  if(!target.buffer?.byteLength)throw Error('Không tạo được dữ liệu video.');
  return {blob:new Blob([target.buffer],{type:'video/'+format}),format,method:'WebCodecs',frames};
 }finally{if(encoder.state!=='closed'){try{encoder.close();}catch{}}}
}
async function recorder(o){
 const {canvas,width,height,fps,seconds,renderFrame,onProgress,isCanceled,format}=o;
 if(!window.MediaRecorder||!canvas.captureStream)throw Error('Trình duyệt chưa có bộ mã hóa video.');
 const all=[['video/mp4;codecs=avc1.42002A','mp4'],['video/mp4','mp4'],['video/webm;codecs=vp9','webm'],['video/webm;codecs=vp8','webm'],['video/webm','webm']];
 const selected=all.find(([mime,f])=>(format==='auto'||format===f)&&MediaRecorder.isTypeSupported(mime));
 if(!selected)throw Error(format==='mp4'?'Máy này chưa hỗ trợ xuất MP4. Chọn Auto hoặc WebM.':'Máy này chưa hỗ trợ định dạng video đã chọn.');
 const [mime,ext]=selected;renderFrame(0);const stream=canvas.captureStream(0),chunks=[];const track=stream.getVideoTracks()[0];
 let rec;try{rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bitRate(width,height,fps)});}catch(e){stream.getTracks().forEach(t=>t.stop());throw e;}
 let error;const stopped=new Promise(resolve=>{rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};rec.onerror=e=>{error=e.error||Error('Lỗi MediaRecorder.');if(rec.state!=='inactive')rec.stop();};rec.onstop=resolve;});
 try{
  if(isCanceled())throw abort();rec.start();const start=performance.now(),ms=seconds*1000,frameMs=1000/fps;
  let frame=0;while(performance.now()-start<ms){if(isCanceled())throw abort();if(error)throw error;
    const elapsed=performance.now()-start;renderFrame(Math.min(elapsed/ms,1-1/(seconds*fps)));track.requestFrame?.();frame++;onProgress(Math.min(.96,elapsed/ms*.96),'Đang ghi trực tiếp · '+ext.toUpperCase());await tick(Math.max(0,Math.min(frameMs,frameMs-(performance.now()-start-elapsed))));}
  renderFrame(1-1/(seconds*fps));track.requestFrame?.();await tick(400);rec.stop();await boundedWait(stopped,()=>{if(isCanceled())throw abort();if(error)throw error;},'Đóng gói video ghi trực tiếp');if(error)throw error;if(isCanceled())throw abort();const blob=new Blob(chunks,{type:rec.mimeType||mime});if(!blob.size)throw Error('Video rỗng.');return {blob,format:ext,method:'MediaRecorder',frames:null};
 }finally{if(rec.state!=='inactive'){try{rec.stop();}catch{}}stream.getTracks().forEach(t=>t.stop());}
}
export async function encodeTurntable(o){
 if(o.isCanceled())throw abort();
 // Codec support depends on device/OS, not on the hosting server.
 let lastError;const check=()=>{if(o.isCanceled())throw abort();};
 // After a timeout skip other profiles of the same encoder family: trying
 // each H.264 profile against a hung driver can waste minutes.
 const timedOut=new Set();
 if(typeof VideoEncoder!=='undefined'&&typeof VideoFrame!=='undefined'){
  for(const choice of candidates(o.format,o.width,o.height,o.fps,o.alpha)){
   check();const family=choice.format+':'+choice.config.hardwareAcceleration;
   if(timedOut.has(family))continue;
   try{
    const s=await boundedWait(VideoEncoder.isConfigSupported(choice.config),check,'Kiểm tra bộ mã hóa',3500);
    if(!s.supported)continue;
    o.onProgress(0,(lastError?'Đổi bộ mã hóa dự phòng · ':'Chuẩn bị bộ mã hóa · ')+choice.format.toUpperCase()+(choice.config.hardwareAcceleration==='prefer-software'?' (phần mềm)':''));
    return await webCodecs(o,{...choice,config:s.config});
   }catch(e){if(e.name==='AbortError')throw e;lastError=e;if(e.name==='CodecTimeout')timedOut.add(family);console.warn('VideoEncoder fallback:',choice.config.codec,e.message);}
  }
 }
 check();o.onProgress(0,'Chuyển sang ghi trực tiếp dự phòng…');
 try{return await recorder(o);}catch(e){if(e.name==='AbortError')throw e;throw Error(e.message||lastError?.message||'Không mã hóa được video.');}
}
