import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import seed from '../src/seed.json' with {type:'json'};
import {createApp} from '../server/app.mjs';
import {validateContent} from '../server/schema.mjs';
import {login,session} from '../server/auth.mjs';
const origin='https://ume.example';
const config={username:'admin',password:'A-long-test-password!',secret:'test-secret-that-is-longer-than-32-characters',secure:true};
function store(){
 const rows=new Map();return{
 async getWithMetadata(key,{type}={}){const row=rows.get(key);return row?{data:type==='json'?JSON.parse(row.bytes.toString()):row.bytes.buffer.slice(row.bytes.byteOffset,row.bytes.byteOffset+row.bytes.byteLength),etag:row.etag,metadata:row.metadata}:null;},
 async set(key,value,options={}){const old=rows.get(key);if(options.onlyIfNew&&old||options.onlyIfMatch&&old?.etag!==options.onlyIfMatch)return{modified:false};const bytes=Buffer.from(value),etag='"'+createHash('sha256').update(bytes).digest('hex')+'"';rows.set(key,{bytes,etag,metadata:options.metadata||{}});return{modified:true,etag};},
 async setJSON(key,value,opts){return this.set(key,JSON.stringify(value),opts);}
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
