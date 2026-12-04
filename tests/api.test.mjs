import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import seed from '../src/seed.json' with {type:'json'};
import {createApp} from '../server/app.mjs';
import {validateContent} from '../server/schema.mjs';
import {login,session} from '../server/auth.mjs';
import {readFile} from 'node:fs/promises';
import {MAX_VIDEO_BYTES,VIDEO_CHUNK_BYTES} from '../src/media-config.js';
const origin='https://ume.example';
const config={username:'admin',password:'A-long-test-password!',secret:'test-secret-that-is-longer-than-32-characters',secure:true};
function store(){
 const rows=new Map();return{
 async getWithMetadata(key,{type}={}){const row=rows.get(key);return row?{data:type==='json'?JSON.parse(row.bytes.toString()):row.bytes.buffer.slice(row.bytes.byteOffset,row.bytes.byteOffset+row.bytes.byteLength),etag:row.etag,metadata:row.metadata}:null;},
 async set(key,value,options={}){const old=rows.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return{modified:false};const bytes=Buffer.from(value),etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';rows.set(key,{bytes,etag,metadata:options.metadata||{}});return{modified:true,etag};},
 async setJSON(key,value,opts){return this.set(key,JSON.stringify(value),opts);},
 async getMetadata(key){const row=rows.get(key);return row?{metadata:row.metadata,etag:row.etag}:null;},
 async delete(key){rows.delete(key);}
 };}
function fixture(){const db=store();const app=createApp({getStore:()=>db,config});const token=login('admin',config.password,config);const headers={origin,cookie:'ume_session='+token,'content-type':'application/json'};return{db,app,headers,req:(path,method='GET',body,custom={})=>app(new Request(origin+path,{method,headers:{...headers,...custom},...(body===undefined?{}:{body:JSON.stringify(body)})}))};}
test('initial public content works without admin configuration and excludes drafts',async()=>{
 const db=store();const content=structuredClone(seed);content.events.push({id:'hidden',title:'Secret draft',status:'draft'});await db.setJSON('content',content);
 const app=createApp({getStore:()=>db,config:{}});const response=await app(new Request(origin+'/api/content'));assert.equal(response.status,200);assert.equal((await response.json()).events.length,0);
});
test('admin content and image uploads require a valid session',async()=>{
 const {app}=fixture();for(const [path,method]of[['/api/admin/content','GET'],['/api/admin/content','PUT'],['/api/upload','POST']])assert.equal((await app(new Request(origin+path,{method}))).status,401);
});
test('login produces a secure HttpOnly cookie and rejects wrong passwords',async()=>{
 const {req}=fixture();const good=await req('/api/login','POST',{username:'admin',password:config.password});assert.equal(good.status,200);const cookie=good.headers.get('set-cookie');for(const flag of ['HttpOnly','Secure','SameSite=Strict','Max-Age=28800'])assert.ok(cookie.includes(flag));
 assert.equal((await req('/api/login','POST',{username:'admin',password:'incorrect'})).status,401);
});
test('cross-origin writes and requests without Origin are rejected',async()=>{
 const {req,app,headers}=fixture();assert.equal((await req('/api/admin/content','PUT',{content:seed,etag:null},{origin:'https://attacker.example'})).status,403);
 assert.equal((await app(new Request(origin+'/api/logout',{method:'POST',headers:{cookie:headers.cookie}}))).status,403);
});
test('login is unavailable until required secrets are configured',async()=>{
 const app=createApp({config:{username:'admin',password:'short',secret:''}});const response=await app(new Request(origin+'/api/login',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({username:'admin',password:'short'})}));assert.equal(response.status,503);
});
test('sessions reject signature tampering and password changes revoke old sessions',()=>{
 const token=login('admin',config.password,config);const request=t=>new Request(origin,{headers:{cookie:'ume_session='+t}});
 assert.equal(session(request(token),config),true);
 assert.throws(()=>session(request(token+'x'),config));assert.throws(()=>session(request(token),{...config,password:'a-new-long-password'}));
});
test('content edits persist to the shared store and stale writes fail atomically',async()=>{
 const {req}=fixture();const initial=await(await req('/api/admin/content')).json();assert.equal(initial.etag,null);
 const next=structuredClone(initial.content);next.settings.heroTitle='Una mesa para encontrarnos.';
 const saved=await req('/api/admin/content','PUT',{content:next,etag:null});assert.equal(saved.status,200);const revision=(await saved.json()).etag;
 const pub=await(await req('/api/content')).json();assert.equal(pub.settings.heroTitle,next.settings.heroTitle);
 assert.equal((await req('/api/admin/content','PUT',{content:seed,etag:null})).status,409);
 next.settings.heroTitle='Nuevo título';assert.equal((await req('/api/admin/content','PUT',{content:next,etag:revision})).status,200);
 assert.equal((await req('/api/admin/content','PUT',{content:seed,etag:revision})).status,409);
});
test('simultaneous editors cannot silently overwrite each other',async()=>{
 const {req}=fixture();const one=structuredClone(seed),two=structuredClone(seed);two.settings.brand='otra versión';const results=await Promise.all([req('/api/admin/content','PUT',{content:one,etag:null}),req('/api/admin/content','PUT',{content:two,etag:null})]);assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
});
test('server validation rejects active image URLs, invalid phones and duplicate IDs',()=>{
 for(const mutate of [c=>c.settings.heroImage='javascript:alert(1)',c=>c.settings.heroImage='data:image/svg+xml,<svg>',c=>c.settings.whatsapp='123',c=>c.gallery.push(c.gallery[0]),c=>c.gallery[0].status='unknown']){const c=structuredClone(seed);mutate(c);assert.throws(()=>validateContent(c));}
 assert.doesNotThrow(()=>validateContent(seed));
});
test('events reject impossible dates, invalid hours and unsupported availability',()=>{
 for(const props of [{date:'2026-02-31'},{time:'28:70'},{availability:'whatever'}]){const c=structuredClone(seed);c.events.push({id:'event',title:'Evento',status:'published',availability:'open',...props});assert.throws(()=>validateContent(c));}
});
test('private drafts remain in the admin document but never appear in public content',async()=>{
 const {req}=fixture();const c=structuredClone(seed);c.news.push({id:'new',title:'Próxima novedad',status:'draft'});assert.equal((await req('/api/admin/content','PUT',{content:c,etag:null})).status,200);
 assert.equal((await(await req('/api/content')).json()).news.length,0);assert.equal((await(await req('/api/admin/content')).json()).content.news.length,1);
});
test('uploads validate image signatures, persist bytes and serve immutable media',async()=>{
 const {app,headers}=fixture();const upload=async(blob)=>{const form=new FormData();form.set('file',blob,'image.png');return app(new Request(origin+'/api/upload',{method:'POST',headers:{origin,cookie:headers.cookie},body:form}));};
 assert.equal((await upload(new Blob(['<svg onload="alert(1)"></svg>'],{type:'image/png'}))).status,415);
 const bytes=Buffer.from('89504e470d0a1a0a0000000049454e44ae426082','hex');const result=await upload(new Blob([bytes],{type:'image/png'}));assert.equal(result.status,200);const {url}=await result.json();
 const media=await app(new Request(origin+url));assert.equal(media.status,200);assert.equal(media.headers.get('content-type'),'image/png');assert.ok(media.headers.get('cache-control').includes('immutable'));assert.deepEqual(Buffer.from(await media.arrayBuffer()),bytes);
});
test('malformed and oversized JSON fail without replacing saved content',async()=>{
 const {app,headers,req}=fixture();assert.equal((await app(new Request(origin+'/api/admin/content',{method:'PUT',headers,body:'{invalid'}))).status,400);
 assert.equal((await app(new Request(origin+'/api/admin/content',{method:'PUT',headers,body:JSON.stringify({value:'x'.repeat(500001)})}))).status,413);
 assert.equal((await(await req('/api/admin/content')).json()).etag,null);
});
test('logout clears the cookie',async()=>{const {req}=fixture();const response=await req('/api/logout','POST');assert.equal(response.status,200);assert.ok(response.headers.get('set-cookie').includes('Max-Age=0'));});

const videoInput=(size,extra={})=>({size,mime:'video/mp4',duration:2,width:640,height:360,...extra});
function videoBytes(size=VIDEO_CHUNK_BYTES*2+131){const bytes=Buffer.alloc(size,73);bytes.writeUInt32BE(24,0);bytes.write('ftyp',4);bytes.write('isom',8);bytes.writeUInt32BE(0,12);bytes.write('isommp42',16);return bytes;}
async function beginVideo(f,bytes,extra={}){const response=await f.req('/api/video-upload','POST',videoInput(bytes.length,extra));assert.equal(response.status,200,await response.clone().text());return response.json();}
const putPart=(f,id,index,bytes,headers={})=>f.app(new Request(origin+'/api/video-upload/'+id+'/'+index,{method:'PUT',headers:{...f.headers,'content-type':'application/octet-stream',...headers},body:bytes}));
async function uploadVideoFixture(f,bytes,extra={}){const started=await beginVideo(f,bytes,extra);for(let index=0;index<started.chunkCount;index++){const response=await putPart(f,started.id,index,bytes.subarray(index*started.chunkSize,Math.min(bytes.length,(index+1)*started.chunkSize)));assert.equal(response.status,200,await response.clone().text());}const finished=await f.req('/api/video-upload/'+started.id+'/finish','POST');assert.equal(finished.status,200,await finished.clone().text());return{...started,...await finished.json()};}

test('old photo galleries migrate without losing existing photos',()=>{const migrated=validateContent(seed);assert.equal(migrated.gallery[0].mediaType,'image');assert.equal(migrated.gallery[0].video,'');assert.equal(migrated.gallery[0].image,seed.gallery[0].image);});
test('gallery validation rejects active URLs, missing videos and missing covers',()=>{for(const mutate of [c=>c.gallery[0].mediaType='audio',c=>{c.gallery[0].mediaType='video';c.gallery[0].video='javascript:alert(1)';},c=>{c.gallery[0].mediaType='video';},c=>c.gallery[0].image='']){const c=structuredClone(seed);mutate(c);assert.throws(()=>validateContent(c));}});
test('video uploads require authentication at every writing endpoint',async()=>{const {app}=fixture();const id='00000000-0000-4000-8000-000000000001';for(const [path,method]of[['/api/video-upload','POST'],['/api/video-upload/'+id+'/0','PUT'],['/api/video-upload/'+id+'/finish','POST'],['/api/video-upload/'+id,'DELETE']])assert.equal((await app(new Request(origin+path,{method,headers:{origin}}))).status,401);});
test('video metadata rejects excessive sizes, durations, dimensions and unsupported MIME',async()=>{const f=fixture();for(const extra of [{size:MAX_VIDEO_BYTES+1},{size:0},{size:12.5},{duration:121},{duration:0},{width:0},{height:20000},{mime:'text/html'}]){const response=await f.req('/api/video-upload','POST',videoInput(5000,extra));assert.ok([400,413,415].includes(response.status));}assert.equal((await f.req('/api/video-upload','POST',videoInput(MAX_VIDEO_BYTES,{duration:120}))).status,200);});
test('cross-origin requests cannot start, append, finish or cancel a video',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes);assert.equal((await f.req('/api/video-upload','POST',videoInput(bytes.length),{origin:'https://other.example'})).status,403);assert.equal((await putPart(f,started.id,0,bytes.subarray(0,started.chunkSize),{origin:'https://other.example'})).status,403);for(const [suffix,method]of[['/finish','POST'],['','DELETE']])assert.equal((await f.req('/api/video-upload/'+started.id+suffix,method,undefined,{origin:'https://other.example'})).status,403);});
test('videos stay private until all parts have been verified',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes);assert.equal((await f.req('/api/video/'+started.id)).status,404);assert.equal((await f.req('/api/video-upload/'+started.id+'/finish','POST')).status,409);assert.equal((await putPart(f,started.id,0,bytes.subarray(0,started.chunkSize))).status,200);assert.equal((await f.req('/api/video-upload/'+started.id+'/finish','POST')).status,409);});
test('multi-part video larger than the buffered function limit streams back byte-for-byte',async()=>{const f=fixture(),bytes=videoBytes(VIDEO_CHUNK_BYTES*7+333),video=await uploadVideoFixture(f,bytes);const response=await f.req(video.url);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'video/mp4');assert.equal(response.headers.get('content-length'),String(bytes.length));assert.ok(response.body instanceof ReadableStream);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);});
test('video ranges support initial bytes, crossing a part boundary, and suffixes',async()=>{const f=fixture(),bytes=videoBytes(),video=await uploadVideoFixture(f,bytes);for(const [range,start,end]of[['bytes=0-1',0,1],['bytes=1048570-1048590',1048570,1048590],['bytes=-10',bytes.length-10,bytes.length-1]]){const response=await f.req(video.url,'GET',undefined,{range});assert.equal(response.status,206);assert.equal(response.headers.get('content-range'),`bytes ${start}-${end}/${bytes.length}`);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes.subarray(start,end+1));}});
test('open video ranges are bounded to two MB per response',async()=>{const f=fixture(),bytes=videoBytes(VIDEO_CHUNK_BYTES*3),video=await uploadVideoFixture(f,bytes);const response=await f.req(video.url,'GET',undefined,{range:'bytes=0-'});assert.equal(response.status,206);assert.equal(response.headers.get('content-length'),String(VIDEO_CHUNK_BYTES*2));assert.equal((await response.arrayBuffer()).byteLength,VIDEO_CHUNK_BYTES*2);});
test('HEAD returns media metadata without a response body',async()=>{const f=fixture(),bytes=videoBytes(200),video=await uploadVideoFixture(f,bytes);const response=await f.req(video.url,'HEAD');assert.equal(response.status,200);assert.equal(response.headers.get('content-length'),'200');assert.equal(response.headers.get('accept-ranges'),'bytes');assert.equal((await response.arrayBuffer()).byteLength,0);});
test('invalid or multiple video ranges return HTTP 416',async()=>{const f=fixture(),bytes=videoBytes(200),video=await uploadVideoFixture(f,bytes);for(const range of ['bytes=200-','bytes=30-10','bytes=-0','bytes=0-1,4-5','invalid','bytes=-']){const response=await f.req(video.url,'GET',undefined,{range});assert.equal(response.status,416,range);assert.equal(response.headers.get('content-range'),'bytes */200');}});
test('part retries are idempotent but conflicting bytes cannot replace a stored part',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes),part=bytes.subarray(0,started.chunkSize);assert.equal((await putPart(f,started.id,0,part)).status,200);assert.equal((await putPart(f,started.id,0,part)).status,200);const changed=Buffer.from(part);changed[changed.length-1]^=255;assert.equal((await putPart(f,started.id,0,changed)).status,409);});
test('truncated, excessive or out-of-order-index parts fail safely',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes);assert.equal((await putPart(f,started.id,0,bytes.subarray(0,100))).status,400);assert.equal((await putPart(f,started.id,0,Buffer.alloc(VIDEO_CHUNK_BYTES+1),{'content-length':String(VIDEO_CHUNK_BYTES+1)})).status,413);assert.equal((await putPart(f,started.id,started.chunkCount,bytes.subarray(0,1))).status,400);});
test('renamed HTML and image containers are not accepted as videos',async()=>{const f=fixture(),bytes=Buffer.alloc(100,60),started=await beginVideo(f,bytes);assert.equal((await putPart(f,started.id,0,bytes)).status,415);const image=videoBytes(100);image.write('avif',8);assert.equal((await putPart(f,started.id,0,image)).status,415);});
test('cancel removes uploaded parts and prevents completing or publishing the upload',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes);await putPart(f,started.id,0,bytes.subarray(0,started.chunkSize));assert.equal((await f.req('/api/video-upload/'+started.id,'DELETE')).status,200);assert.equal(await f.db.getMetadata('videos/'+started.id+'/part-0'),null);assert.equal((await f.req('/api/video-upload/'+started.id+'/finish','POST')).status,410);assert.equal((await putPart(f,started.id,0,bytes.subarray(0,started.chunkSize))).status,410);assert.equal((await f.req('/api/video/'+started.id)).status,404);});
test('completed videos cannot be deleted through upload cancellation and finish is idempotent',async()=>{const f=fixture(),bytes=videoBytes(200),video=await uploadVideoFixture(f,bytes);assert.equal((await f.req('/api/video-upload/'+video.id,'DELETE')).status,409);const repeated=await f.req('/api/video-upload/'+video.id+'/finish','POST');assert.equal(repeated.status,200);assert.equal((await repeated.json()).url,video.url);});
test('expired upload sessions cannot accept more bytes',async()=>{const f=fixture(),bytes=videoBytes(),started=await beginVideo(f,bytes),key='videos/'+started.id+'/manifest',record=await f.db.getWithMetadata(key,{type:'json'});await f.db.setJSON(key,{...record.data,createdAt:Date.now()-3*3600000});assert.equal((await putPart(f,started.id,0,bytes.subarray(0,started.chunkSize))).status,410);});
test('content cannot reference an incomplete video, and ready videos survive publication',async()=>{const f=fixture(),bytes=videoBytes(200),started=await beginVideo(f,bytes),c=structuredClone(seed);Object.assign(c.gallery[0],{mediaType:'video',video:'/api/video/'+started.id});assert.equal((await f.req('/api/admin/content','PUT',{content:c,etag:null})).status,400);await putPart(f,started.id,0,bytes);await f.req('/api/video-upload/'+started.id+'/finish','POST');assert.equal((await f.req('/api/admin/content','PUT',{content:c,etag:null})).status,200);const pub=await(await f.req('/api/content')).json();assert.equal(pub.gallery[0].mediaType,'video');assert.equal(pub.gallery[0].video,'/api/video/'+started.id);});
test('conditional media requests honor ETags and If-Range',async()=>{const f=fixture(),bytes=videoBytes(200),video=await uploadVideoFixture(f,bytes),head=await f.req(video.url,'HEAD'),etag=head.headers.get('etag');assert.equal((await f.req(video.url,'GET',undefined,{'if-none-match':etag})).status,304);const fresh=await f.req(video.url,'GET',undefined,{range:'bytes=0-1','if-range':'"old"'});assert.equal(fresh.status,200);assert.equal((await fresh.arrayBuffer()).byteLength,bytes.length);});
test('the largest accepted video streams in bounded chunks below the hosting payload limit',async()=>{const f=fixture(),bytes=videoBytes(MAX_VIDEO_BYTES),video=await uploadVideoFixture(f,bytes);const response=await f.req(video.url);let size=0;for await(const chunk of response.body){assert.ok(chunk.byteLength<=VIDEO_CHUNK_BYTES);size+=chunk.byteLength;}assert.equal(size,MAX_VIDEO_BYTES);assert.ok(size<20000000);});
test('finishing and cancelling simultaneously never publishes a video with missing parts',async()=>{const f=fixture(),bytes=videoBytes(200),started=await beginVideo(f,bytes);await putPart(f,started.id,0,bytes);const results=await Promise.all([f.req('/api/video-upload/'+started.id+'/finish','POST'),f.req('/api/video-upload/'+started.id,'DELETE')]);assert.ok(results.some(x=>x.status===200));const row=await f.db.getWithMetadata('videos/'+started.id+'/manifest',{type:'json'});const response=await f.req('/api/video/'+started.id);if(row.data.status==='ready'){assert.equal(response.status,200);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);}else{assert.equal(row.data.status,'cancelled');assert.equal(response.status,404);}});
for(const [filename,mime,width,height]of[['portrait.mp4','video/mp4',180,320],['landscape.mp4','video/mp4',320,180],['landscape.webm','video/webm',240,144],['portrait.mov','video/quicktime',180,320]])test('real '+filename+' keeps its bytes and original dimensions',async()=>{const f=fixture(),bytes=await readFile(new URL('./fixtures/'+filename,import.meta.url)),video=await uploadVideoFixture(f,bytes,{mime,width,height,duration:1});assert.equal(video.width,width);assert.equal(video.height,height);const response=await f.req(video.url);assert.equal(response.headers.get('content-type'),mime);assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);});
