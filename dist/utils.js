export const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const e=escapeHTML;
export const imageURL=value=>/^\/images\/[\w.-]+$/.test(value||'')||/^\/api\/media\/[a-f0-9-]+$/.test(value||'')?value:/^https:\/\//.test(value||'')?value:'/images/hero.webp';
export const waLink=(phone,message)=>`https://wa.me/${String(phone).replace(/\D/g,'')}?text=${encodeURIComponent(message)}`;
export const todayAR=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Argentina/Buenos_Aires',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const dateLabel=(value,options={day:'numeric',month:'long'})=>value?new Intl.DateTimeFormat('es-AR',{...options,timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'Fecha a confirmar';
export const icon=(name,size=20)=>{
  const paths={calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',chat:'<path d="M21 11.5a8.5 8.5 0 0 1-12.8 7.3L3 21l1.6-5.2A8.5 8.5 0 1 1 21 11.5Z"/><path d="M8 8c1 4 2 5 6 6l2-2M8 8l2-1 1 2-1 1"/>',instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',plus:'<path d="M12 5v14M5 12h14"/>',check:'<path d="m5 12 4 4L19 6"/>',save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8V3"/>',logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',photo:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m21 15-5-5L5 21"/>',edit:'<path d="m16 3 5 5L8 21H3v-5Z"/>'};
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.plus}</svg>`;
};
export async function api(path,options={}) {
  const response=await fetch('/api/'+path,{credentials:'same-origin',...options,headers:{...(options.body && !(options.body instanceof FormData)?{'Content-Type':'application/json'}:{}),...options.headers}});
  let data;try {data=await response.json();}catch {throw Object.assign(new Error('No se encontró el servidor. Iniciá el proyecto con npm run dev o revisá el despliegue de las Functions en Netlify.'),{status:response.status});}
  if (!response.ok) throw Object.assign(new Error(data.error||'No se pudo completar la operación.'),{status:response.status});
  return data;
}
