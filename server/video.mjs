import {randomUUID,createHash} from 'node:crypto';
import {HttpError} from './schema.mjs';
import {MAX_VIDEO_BYTES,MAX_VIDEO_SECONDS,VIDEO_CHUNK_BYTES,VIDEO_MIMES} from '../src/media-config.js';
const idPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const key=id=>'videos/'+id+'/manifest';
const partKey=(id,index)=>'videos/'+id+'/part-'+index;
const url=id=>'/api/video/'+id;
const expiry=2*3600000;
function checkId(id){if(!idPattern.test(id))throw new HttpError(404,'Video no encontrado.');}
async function manifest(store,id){checkId(id);const row=await store.getWithMetadata(key(id),{type:'json'});if(!row)throw new HttpError(404,'Video no encontrado.');return row;}
function pending(row){
  if(row.status==='cancelled')throw new HttpError(410,'Esta carga fue cancelada. Volvé a seleccionar el video.');
  if(row.status!=='uploading')throw new HttpError(409,'Esta carga ya terminó.');
  if(Date.now()-row.createdAt>expiry)throw new HttpError(410,'La carga venció. Volvé a seleccionar el video.');
}
export async function startVideo(store,input){
  const {size,mime,duration,width,height}=input||{};
  if(!Number.isSafeInteger(size)||size<16||size>MAX_VIDEO_BYTES)throw new HttpError(413,'El video debe pesar hasta 16 MB.');
  if(!VIDEO_MIMES.includes(mime))throw new HttpError(415,'Usá un video MP4, WebM o MOV compatible.');
  if(!Number.isFinite(duration)||duration<=0||duration>MAX_VIDEO_SECONDS)throw new HttpError(400,'El video puede durar hasta 2 minutos.');
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>16384||height>16384)throw new HttpError(400,'No se pudieron validar las dimensiones del video.');
  const id=randomUUID(),chunkCount=Math.ceil(size/VIDEO_CHUNK_BYTES);
  await store.setJSON(key(id),{id,size,mime,duration,width,height,chunkSize:VIDEO_CHUNK_BYTES,chunkCount,status:'uploading',createdAt:Date.now()},{onlyIfNew:true});
  return {id,chunkSize:VIDEO_CHUNK_BYTES,chunkCount};
}
function checkContainer(bytes,mime){
  if(mime==='video/webm'){
    if(!bytes.subarray(0,4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]))||!bytes.subarray(0,4096).includes(Buffer.from('webm')))throw new HttpError(415,'El archivo no contiene un video WebM válido.');
  }else{
    const firstType=bytes.toString('ascii',4,8),firstSize=bytes.readUInt32BE(0);
    if(firstType!=='ftyp'||firstSize<16||firstSize>bytes.length)throw new HttpError(415,'El archivo no contiene un video MP4 o MOV válido.');
    const brands=bytes.subarray(8,firstSize);
    if(['avif','avis','heic','heix','mif1','msf1'].some(type=>brands.includes(Buffer.from(type))))throw new HttpError(415,'Ese archivo es una imagen, no un video.');
    if(!['isom','iso2','iso4','iso5','iso6','mp41','mp42','avc1','qt  ','M4V ','dash','MSNV'].some(type=>brands.includes(Buffer.from(type))))throw new HttpError(415,'El contenedor de video no es compatible. Exportalo como MP4.');
  }
}
export async function putVideoPart(store,id,index,req){
  const {data:m}=await manifest(store,id);pending(m);
  if(!Number.isInteger(index)||index<0||index>=m.chunkCount)throw new HttpError(400,'Parte de video inválida.');
  const expected=Math.min(m.chunkSize,m.size-index*m.chunkSize);
  if(Number(req.headers.get('content-length'))>m.chunkSize)throw new HttpError(413,'La parte del video supera el límite.');
  const bytes=Buffer.from(await req.arrayBuffer());
  if(bytes.length!==expected)throw new HttpError(400,'La parte del video llegó incompleta. Volvé a intentarlo.');
  if(index===0)checkContainer(bytes,m.mime);
  const digest=createHash('sha256').update(bytes).digest('hex');
  const saved=await store.set(partKey(id,index),bytes,{onlyIfNew:true,metadata:{size:bytes.length,digest}});
  if(!saved.modified){
    const old=await store.getMetadata(partKey(id,index));
    if(old?.metadata.digest!==digest)throw new HttpError(409,'Esta parte ya fue cargada con otro contenido.');
  }
  const latest=await manifest(store,id);
  if(latest.data.status==='cancelled'){
    await store.delete(partKey(id,index));
    throw new HttpError(410,'La carga fue cancelada.');
  }
  return {ok:true,index};
}
export async function finishVideo(store,id){
  const record=await manifest(store,id),m=record.data;
  if(m.status==='ready')return {url:url(id),mime:m.mime,width:m.width,height:m.height,duration:m.duration};
  pending(m);
  for(let offset=0;offset<m.chunkCount;offset+=8){
    const count=Math.min(8,m.chunkCount-offset);
    const parts=await Promise.all(Array.from({length:count},(_,j)=>store.getMetadata(partKey(id,offset+j))));
    for(let j=0;j<count;j++)if(parts[j]?.metadata.size!==Math.min(m.chunkSize,m.size-(offset+j)*m.chunkSize))throw new HttpError(409,'Faltan partes del video. Reintentá la carga.');
  }
  const saved=await store.setJSON(key(id),{...m,status:'ready'},{onlyIfMatch:record.etag});
  if(!saved.modified){const latest=await manifest(store,id);if(latest.data.status!=='ready')throw new HttpError(409,'La carga cambió antes de terminar.');}
  return {url:url(id),mime:m.mime,width:m.width,height:m.height,duration:m.duration};
}
export async function cancelVideo(store,id){
  const record=await manifest(store,id),m=record.data;
  if(m.status==='ready')throw new HttpError(409,'El video ya está completo. No se elimina un archivo que puede estar publicado.');
  if(m.status!=='cancelled'){
    const changed=await store.setJSON(key(id),{...m,status:'cancelled'},{onlyIfMatch:record.etag});
    if(!changed.modified)throw new HttpError(409,'La carga cambió. Actualizá el panel.');
  }
  for(let offset=0;offset<m.chunkCount;offset+=8)await Promise.all(Array.from({length:Math.min(8,m.chunkCount-offset)},(_,j)=>store.delete(partKey(id,offset+j))));
  return {ok:true};
}
export async function assertVideosReady(store,content){
  const videos=content.gallery.filter(item=>item.mediaType==='video');
  for(let offset=0;offset<videos.length;offset+=8){
    const batch=videos.slice(offset,offset+8);
    const rows=await Promise.all(batch.map(item=>store.getWithMetadata(key(item.video.split('/').pop()),{type:'json'})));
    for(let index=0;index<batch.length;index++)if(rows[index]?.data.status!=='ready')throw new HttpError(400,'El video «'+batch[index].title+'» no está disponible. Volvé a cargarlo desde la galería.');
  }
}
export async function serveVideo(store,id,req){
  const {data:m}=await manifest(store,id);
  if(m.status!=='ready')throw new HttpError(404,'El video todavía no está disponible.');
  const etag='"ume-video-'+id+'"';
  const headers={'Content-Type':m.mime,'Accept-Ranges':'bytes','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','ETag':etag,'Vary':'Range'};
  let start=0,end=m.size-1,status=200;
  const range=req.headers.get('range');
  if(range&&(!req.headers.has('if-range')||req.headers.get('if-range')===etag)){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range);
    const invalid=()=>new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+m.size}});
    if(!match||(!match[1]&&!match[2]))return invalid();
    if(match[1]){start=Number(match[1]);end=match[2]?Number(match[2]):m.size-1;}
    else {const tail=Number(match[2]);if(tail<=0)return invalid();start=Math.max(0,m.size-tail);}
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=m.size||start<0||end<start)return invalid();
    // Las lecturas parciales nunca sobrepasan 2 MB por respuesta.
    end=Math.min(end,m.size-1,start+2*VIDEO_CHUNK_BYTES-1);status=206;
    headers['Content-Range']=`bytes ${start}-${end}/${m.size}`;
  }else if(req.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers});
  headers['Content-Length']=String(end-start+1);
  if(req.method==='HEAD')return new Response(null,{status,headers});
  let cursor=start,cancelled=false;
  const stream=new ReadableStream({
    async pull(controller){
      try{
        if(cursor>end){controller.close();return;}
        const index=Math.floor(cursor/m.chunkSize),part=await store.getWithMetadata(partKey(id,index),{type:'arrayBuffer'});
        if(cancelled)return;
        if(!part)throw new Error('Falta una parte del video almacenado.');
        const bytes=new Uint8Array(part.data),from=cursor-index*m.chunkSize,to=Math.min(bytes.length,end-index*m.chunkSize+1);
        if(to<=from)throw new Error('Parte de video inválida.');
        controller.enqueue(bytes.subarray(from,to));cursor+=to-from;
        if(cursor>end)controller.close();
      }catch(error){if(!cancelled)controller.error(error);}
    },
    cancel(){cancelled=true;}
  });
  return new Response(stream,{status,headers});
}
