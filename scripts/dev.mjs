// Servidor local de desarrollo. En Netlify se utiliza exclusivamente el adaptador de Blobs.
import http from 'node:http';
import {readFile,writeFile,mkdir,stat,rm} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
try{process.loadEnvFile();}catch{}
process.env.UME_LOCAL='1';
const {createApp}=await import('../server/app.mjs');
const {configFromEnv}=await import('../server/auth.mjs');
const dir=resolve('.local-data');await mkdir(dir,{recursive:true});
let queue=Promise.resolve();
const fileStore={
 async getWithMetadata(key,{type}={}){try{const file=await readFile(resolve(dir,encodeURIComponent(key)));const etag='"'+createHash('sha256').update(file).digest('hex')+'"';let metadata={};try{metadata=JSON.parse(await readFile(resolve(dir,encodeURIComponent(key)+'.meta'),'utf8'));}catch{}return{data:type==='json'?JSON.parse(file.toString()):file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),etag,metadata};}catch(e){if(e.code==='ENOENT')return null;throw e;}},
 set(key,value,opts={}){const task=queue.then(async()=>{const old=await this.getWithMetadata(key);if(opts.onlyIfNew&&old||opts.onlyIfMatch&&old?.etag!==opts.onlyIfMatch)return{modified:false};const data=typeof value==='string'?Buffer.from(value):Buffer.from(value);await writeFile(resolve(dir,encodeURIComponent(key)),data);if(opts.metadata)await writeFile(resolve(dir,encodeURIComponent(key)+'.meta'),JSON.stringify(opts.metadata));return{modified:true,etag:'"'+createHash('sha256').update(data).digest('hex')+'"'};});queue=task.catch(()=>{});return task;},
 setJSON(key,data,opts){return this.set(key,JSON.stringify(data),opts);},
 async getMetadata(key){try{const info=await stat(resolve(dir,encodeURIComponent(key)));let metadata={};try{metadata=JSON.parse(await readFile(resolve(dir,encodeURIComponent(key)+'.meta'),'utf8'));}catch{}return{metadata,etag:'"'+info.size+'-'+info.mtimeMs+'"'};}catch(e){if(e.code==='ENOENT')return null;throw e;}},
 async delete(key){await rm(resolve(dir,encodeURIComponent(key)),{force:true});await rm(resolve(dir,encodeURIComponent(key)+'.meta'),{force:true});}
};
const app=createApp({getStore:()=>fileStore,config:configFromEnv()});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.ttf':'font/ttf','.txt':'text/plain'};
const attempts=new Map();
const server=http.createServer(async(req,res)=>{
 try{
   const url=new URL(req.url,'http://'+req.headers.host);
   if(url.pathname.startsWith('/api/')){
     const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>2300000){res.writeHead(413);res.end();return;}chunks.push(chunk);}
     if(url.pathname==='/api/login'){const ip=req.socket.remoteAddress;const old=attempts.get(ip);const now=Date.now();const next=old&&old.until>now?{count:old.count+1,until:old.until}:{count:1,until:now+60000};attempts.set(ip,next);if(next.count>8){res.writeHead(429,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Demasiados intentos. Esperá un minuto.'}));return;}}
     const body=['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks);const request=new Request(url,{method:req.method,headers:req.headers,body});
     const response=await app(request);res.writeHead(response.status,Object.fromEntries(response.headers));if(response.body)await pipeline(Readable.fromWeb(response.body),res);else res.end();return;
   }
   let path=decodeURIComponent(url.pathname);if(path==='/admin'||path.startsWith('/admin/'))path='/admin/index.html';if(path==='/')path='/index.html';
   const file=resolve('dist','.'+path);if(!file.startsWith(resolve('dist')+'/')){res.writeHead(403);res.end();return;}
   const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch(error){if(res.headersSent){res.destroy();return;}res.writeHead(error.code==='ENOENT'?404:500);res.end('No encontrado');}
});
const portArg=process.argv.indexOf('--port');
const hostArg=process.argv.indexOf('--host');
const port=Number(portArg>=0?process.argv[portArg+1]:process.env.PORT||3000);
const host=hostArg>=0?process.argv[hostArg+1]:'0.0.0.0';
server.listen(port,host,()=>console.log('Ume Umami local en puerto '+port+'. Configurá .env para ingresar al panel.'));
