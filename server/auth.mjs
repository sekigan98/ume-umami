import { createHmac, createHash, timingSafeEqual, randomBytes } from 'node:crypto';
import { HttpError } from './schema.mjs';
const cookieName = 'ume_session';
export function configFromEnv(env = process.env) {
  return {username:env.ADMIN_USERNAME||'admin',password:env.ADMIN_PASSWORD||'',secret:env.ADMIN_SESSION_SECRET||'',secure:env.UME_LOCAL!=='1'};
}
export function requireConfig(c) {
  if (c.password.length<12 || c.secret.length<32) throw new HttpError(503, 'Falta configurar ADMIN_PASSWORD (12 caracteres o más) y ADMIN_SESSION_SECRET (32 o más) en Netlify.');
}
const equal = (a,b)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const sign = (data,c)=>createHmac('sha256',c.secret+'|'+c.password).update(data).digest('base64url');
export function login(username,password,c) {
  requireConfig(c);
  const u=equal(String(username??''),c.username),p=equal(String(password??''),c.password);
  if (!u || !p) throw new HttpError(401,'Usuario o contraseña incorrectos.');
  const payload=Buffer.from(JSON.stringify({exp:Date.now()+8*3600000,nonce:randomBytes(24).toString('hex')})).toString('base64url');
  return payload+'.'+sign(payload,c);
}
export function session(req,c) {
  requireConfig(c);
  const value=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if (!value || value.length>1500) throw new HttpError(401,'Iniciá sesión para continuar.');
  const [payload,sig,...rest]=value.split('.');
  if (rest.length || !payload || !sig || !equal(sig,sign(payload,c))) throw new HttpError(401,'Tu sesión venció. Volvé a ingresar.');
  let parsed;
  try { parsed=JSON.parse(Buffer.from(payload,'base64url').toString()); } catch { throw new HttpError(401,'Sesión inválida.'); }
  if (!Number.isFinite(parsed.exp) || parsed.exp<Date.now()) throw new HttpError(401,'Tu sesión venció. Volvé a ingresar.');
  return true;
}
export function sameOrigin(req) {
  const origin=req.headers.get('origin');
  if (!origin || origin!==new URL(req.url).origin) throw new HttpError(403,'Solicitud de origen no permitido.');
}
export const sessionCookie=(token,c)=>`${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${token?28800:0}${c.secure?'; Secure':''}`;
