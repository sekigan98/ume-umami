import {api} from './utils.js';
import {MAX_VIDEO_BYTES,MAX_VIDEO_SECONDS,VIDEO_MIMES} from './media-config.js';
function aborted(signal){if(signal?.aborted)throw new DOMException('Carga cancelada','AbortError');}
export async function optimizePhoto(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Elegí una foto JPG, PNG o WebP.');
 if(file.size>15*1024*1024)throw new Error('La foto original no puede superar los 15 MB.');
 const bitmap=await createImageBitmap(file);
 if(bitmap.width*bitmap.height>60000000){bitmap.close();throw new Error('La imagen tiene demasiados píxeles. Reducila antes de subir.');}
 const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 let blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
 if(!blob)throw new Error('No se pudo procesar la imagen.');
 if(blob.size>1400000)blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.65));
 if(!blob||blob.size>2097152)throw new Error('La imagen sigue siendo muy pesada. Usá otra de menor tamaño.');
 return blob;
}
export async function uploadPhoto(file,signal){
 aborted(signal);const blob=await optimizePhoto(file);aborted(signal);
 const form=new FormData();form.set('file',blob,'foto.webp');
 return api('upload',{method:'POST',body:form,signal});
}
function videoMime(file){
 if(VIDEO_MIMES.includes(file.type))return file.type;
 const extension=file.name?.split('.').pop()?.toLowerCase();
 return {mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',mov:'video/quicktime'}[extension]||'';
}
export function isVideoFile(file){return Boolean(videoMime(file))||file.type.startsWith('video/');}
function waitForVideo(video,event,signal,trigger){
 return new Promise((resolve,reject)=>{
   const clean=()=>{clearTimeout(timer);video.removeEventListener(event,done);video.removeEventListener('error',failed);signal?.removeEventListener('abort',cancelled);};
   const done=()=>{clean();resolve();};
   const failed=()=>{clean();reject(new Error('El navegador no pudo leer el video. Exportalo como MP4 compatible (H.264) y volvé a subirlo.'));};
   const cancelled=()=>{clean();reject(new DOMException('Carga cancelada','AbortError'));};
   const timer=setTimeout(()=>{clean();reject(new Error('No se pudo obtener una vista previa. Probá exportar el video como MP4 compatible.'));},25000);
   video.addEventListener(event,done,{once:true});video.addEventListener('error',failed,{once:true});signal?.addEventListener('abort',cancelled,{once:true});
   if(signal?.aborted){cancelled();return;}
   try{trigger?.();}catch(error){clean();reject(error);}
 });
}
async function inspectVideo(file,signal){
 const mime=videoMime(file);
 if(!mime)throw new Error('Usá un video MP4, WebM o MOV compatible.');
 if(file.size>MAX_VIDEO_BYTES)throw new Error('El video supera los 16 MB. Exportalo en menor tamaño o recortalo antes de subir.');
 if(file.size<16)throw new Error('El archivo de video está vacío o incompleto.');
 const localURL=URL.createObjectURL(file),video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.preload='auto';
 try{
   await waitForVideo(video,'loadedmetadata',signal,()=>{video.src=localURL;video.load();});
   const {videoWidth:width,videoHeight:height,duration}=video;
   if(!width||!height||!Number.isFinite(duration)||duration<=0)throw new Error('No se pudieron leer las dimensiones o la duración del video. Exportalo como MP4 compatible.');
   if(duration>MAX_VIDEO_SECONDS)throw new Error('El video puede durar hasta 2 minutos. Recortalo antes de subir.');
   if(video.readyState<2)await waitForVideo(video,'loadeddata',signal);
   const time=Math.min(.2,duration/3);
   if(time>.01)await waitForVideo(video,'seeked',signal,()=>{video.currentTime=time;});
   aborted(signal);
   const scale=Math.min(1,1280/Math.max(width,height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
   canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
   const poster=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.84));
   if(!poster)throw new Error('No se pudo generar la portada del video.');
   return {mime,duration,width,height,poster};
 }finally{video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(localURL);}
}
async function retry(action,signal){
 for(let attempt=0;;attempt++){
   aborted(signal);
   try{return await action();}catch(error){
     if(signal?.aborted||error.name==='AbortError'||attempt>=2||(error.status&&error.status<500&&error.status!==429))throw error;
     await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
   }
 }
}
export async function uploadVideo(file,{signal,onProgress=()=>{}}={}){
 let uploadId;
 try{
   onProgress(0,'Leyendo el video y preparando la portada…');
   const info=await inspectVideo(file,signal);aborted(signal);
   const poster=await uploadPhoto(info.poster,signal);
   const started=await api('video-upload',{method:'POST',body:JSON.stringify({size:file.size,mime:info.mime,duration:info.duration,width:info.width,height:info.height}),signal});
   uploadId=started.id;
   for(let index=0;index<started.chunkCount;index++){
     aborted(signal);
     const chunk=file.slice(index*started.chunkSize,Math.min(file.size,(index+1)*started.chunkSize));
     await retry(()=>api('video-upload/'+uploadId+'/'+index,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:chunk,signal}),signal);
     const percent=Math.round((index+1)/started.chunkCount*95);
     onProgress(percent,'Subiendo video: '+percent+'%');
   }
   onProgress(97,'Verificando el video completo…');
   const result=await retry(()=>api('video-upload/'+uploadId+'/finish',{method:'POST',signal}),signal);
   uploadId=undefined;onProgress(100,'Video cargado. Aplicá al borrador y guardá los cambios.');
   return {image:poster.url,video:result.url,mediaType:'video'};
 }catch(error){
   if(uploadId){const cleanup=new AbortController();const timer=setTimeout(()=>cleanup.abort(),8000);try{await api('video-upload/'+uploadId,{method:'DELETE',signal:cleanup.signal});}catch{}finally{clearTimeout(timer);}}
   throw error;
 }
}
