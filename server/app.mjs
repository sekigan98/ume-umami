import seed from '../src/seed.json' with { type:'json' };
import { HttpError, validateContent, publicContent } from './schema.mjs';
import {configFromEnv,requireConfig,login,session,sameOrigin,sessionCookie} from './auth.mjs';
import {randomUUID} from 'node:crypto';
import {startVideo,putVideoPart,finishVideo,cancelVideo,serveVideo,assertVideosReady} from './video.mjs';
export const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
async function readJson(req,limit=500000) {
  if (!(req.headers.get('content-type')||'').includes('application/json')) throw new HttpError(415,'Se esperaba JSON.');
  if (Number(req.headers.get('content-length'))>limit) throw new HttpError(413,'El contenido es demasiado grande.');
  const body=await req.text();
  if (Buffer.byteLength(body)>limit) throw new HttpError(413,'El contenido es demasiado grande.');
  try { return JSON.parse(body); } catch { throw new HttpError(400,'JSON inválido.'); }
}
export function createApp({getStore,config=configFromEnv()}={}) {
  return async (req)=>{
    try {
      const path=new URL(req.url).pathname;
      if (path==='/api/login' && req.method==='POST') {
        sameOrigin(req); const body=await readJson(req,4096);
        return json({ok:true},200,{'Set-Cookie':sessionCookie(login(body.username,body.password,config),config)});
      }
      if (path==='/api/logout' && req.method==='POST') {
        sameOrigin(req);return json({ok:true},200,{'Set-Cookie':sessionCookie('',config)});
      }
      if (path==='/api/session' && req.method==='GET') {
        requireConfig(config);session(req,config);return json({ok:true});
      }
      if (path==='/api/content' && req.method==='GET') {
        const record=await getStore().getWithMetadata('content',{type:'json'});
        return json(publicContent(record?.data||seed));
      }
      if (path==='/api/admin/content') {
        session(req,config);const store=getStore();
        if (req.method==='GET') {
          const record=await store.getWithMetadata('content',{type:'json'});
          return json({content:record?.data||seed,etag:record?.etag||null});
        }
        if (req.method==='PUT') {
          sameOrigin(req);const body=await readJson(req);
          if (body.etag!==null && (typeof body.etag!=='string'||body.etag.length>200)) throw new HttpError(400,'Versión inválida.');
          const content=validateContent(body.content);
          await assertVideosReady(store,content);
          const saved=await store.setJSON('content',content,body.etag?{onlyIfMatch:body.etag}:{onlyIfNew:true});
          if (!saved.modified) throw new HttpError(409,'El contenido cambió en otra pestaña. Exportá tus cambios y recargá antes de guardar.');
          return json({ok:true,etag:saved.etag});
        }
      }
      if (path==='/api/upload' && req.method==='POST') {
        session(req,config);sameOrigin(req);
        if (Number(req.headers.get('content-length'))>2200000) throw new HttpError(413,'La imagen supera los 2 MB.');
        const form=await req.formData();const file=form.get('file');
        if (!(file instanceof Blob) || file.size>2097152 || file.size<12) throw new HttpError(400,'Seleccioná una imagen de hasta 2 MB.');
        const bytes=Buffer.from(await file.arrayBuffer());
        const mime=bytes[0]===255 && bytes[1]===216 && bytes[2]===255 ? 'image/jpeg' : bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png' : bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP' ? 'image/webp' : '';
        if (!mime) throw new HttpError(415,'Solo se admiten imágenes JPG, PNG o WebP.');
        const id=randomUUID();await getStore().set('media/'+id,bytes,{metadata:{mime}});
        return json({url:'/api/media/'+id});
      }
      if(path==='/api/video-upload'&&req.method==='POST'){
        session(req,config);sameOrigin(req);
        return json(await startVideo(getStore(),await readJson(req,4096)));
      }
      const videoUpload=/^\/api\/video-upload\/([a-f0-9-]{36})(?:\/(\d+|finish))?$/.exec(path);
      if(videoUpload&&['PUT','POST','DELETE'].includes(req.method)){
        session(req,config);sameOrigin(req);const [,id,action]=videoUpload;
        if(req.method==='PUT'&&/^\d+$/.test(action||''))return json(await putVideoPart(getStore(),id,Number(action),req));
        if(req.method==='POST'&&action==='finish')return json(await finishVideo(getStore(),id));
        if(req.method==='DELETE'&&!action)return json(await cancelVideo(getStore(),id));
      }
      const video=/^\/api\/video\/([a-f0-9-]{36})$/.exec(path);
      if(video&&['GET','HEAD'].includes(req.method))return await serveVideo(getStore(),video[1],req);
      if (/^\/api\/media\/[a-f0-9-]{36}$/.test(path) && req.method==='GET') {
        const file=await getStore().getWithMetadata('media/'+path.split('/').pop(),{type:'arrayBuffer'});
        if (!file) throw new HttpError(404,'Imagen no encontrada.');
        return new Response(file.data,{headers:{'Content-Type':file.metadata.mime||'application/octet-stream','Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff'}});
      }
      throw new HttpError(404,'Ruta no encontrada.');
    } catch (e) {
      if (!(e instanceof HttpError)) console.error('UME API:',e.name,e.message);
      return json({error:e instanceof HttpError?e.message:'No se pudo acceder al guardado. Revisá la configuración de Netlify o intentá nuevamente.'},e.status||500);
    }
  };
}
