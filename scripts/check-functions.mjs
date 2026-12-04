import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=await mkdtemp(join(tmpdir(),'ume-functions-'));
try{
  await build({entryPoints:['netlify/functions/api.mjs','netlify/functions/login.mjs'],outdir:dir,platform:'node',target:'node22',bundle:true,format:'esm',outExtension:{'.js':'.mjs'},logLevel:'warning',banner:{js:"import { createRequire as __umeCreateRequire } from 'node:module';const require=__umeCreateRequire(import.meta.url);"}});
  const api=await import(join(dir,'api.mjs'));const login=await import(join(dir,'login.mjs'));
  if(!['/api/content','/api/video-upload','/api/video-upload/*','/api/video/*'].every(path=>api.config.path.includes(path))||login.config.path!=='/api/login')throw new Error('Falta una ruta de API.');
  const response=await login.default(new Request('https://test.example/api/login',{method:'POST',headers:{origin:'https://test.example','content-type':'application/json'},body:'{}'}));
  if(response.status!==503)throw new Error('El bundle debe exigir configuración administrativa.');
  console.log('Functions compiladas para Node 22; imports y configuración correctos.');
}finally{await rm(dir,{recursive:true,force:true});}
