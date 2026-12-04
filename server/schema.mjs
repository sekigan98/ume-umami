export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const text = (value, max = 3000) => {
  if (typeof value !== 'string' || value.length > max) throw new HttpError(400, 'Hay un texto inválido o demasiado largo.');
  return value.trim();
};
export function safeImage(value) {
  const url = text(value, 2000);
  if (!url || /^\/images\/[\w.-]+$/.test(url) || /^\/api\/media\/[a-f0-9-]+$/.test(url)) return url;
  try { if (new URL(url).protocol === 'https:') return url; } catch {}
  throw new HttpError(400, 'La imagen debe ser una dirección HTTPS o una imagen subida desde el panel.');
}
export function safeVideo(value){
  const url=text(value,200);
  if(!url||/^\/api\/video\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(url))return url;
  throw new HttpError(400,'Elegí un video cargado desde el panel.');
}
export const fields = {
  experiences: ['title','category','description','image','status'],
  events: ['title','category','description','image','status','date','time','city','venue','price','availability','featured'],
  news: ['title','category','description','image','status','date'],
  team: ['name','role','bio','image','status'],
  gallery: ['title','category','image','status','mediaType','video']
};
const settingNames = ['brand','tagline','heroTitle','heroText','heroImage','location','whatsapp','instagram','email','storyTitle','storyText','storyImage','contactTitle','contactText','agendaText','emptyAgenda'];
function validDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v; }
export function validateContent(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !input.settings) throw new HttpError(400, 'Formato de contenido inválido.');
  const output = {settings:{}};
  for (const name of settingNames) {
    output.settings[name] = name.endsWith('Image') ? safeImage(input.settings[name]) : text(input.settings[name], name==='storyText' ? 6000 : 1500);
  }
  if (!output.settings.brand || !output.settings.heroTitle) throw new HttpError(400, 'Completá el nombre y el título principal.');
  if (!/^\d{8,16}$/.test(output.settings.whatsapp)) throw new HttpError(400, 'WhatsApp: ingresá el número internacional, sin espacios ni signos.');
  output.settings.instagram = output.settings.instagram.replace(/^@/, '');
  if (!/^[\w.]{1,60}$/.test(output.settings.instagram)) throw new HttpError(400, 'El usuario de Instagram no es válido.');
  if (output.settings.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(output.settings.email)) throw new HttpError(400, 'El correo no es válido.');
  for (const [collection, names] of Object.entries(fields)) {
    if (!Array.isArray(input[collection]) || input[collection].length > 250) throw new HttpError(400, 'Cada sección admite hasta 250 elementos.');
    const ids = new Set();
    output[collection] = input[collection].map(item => {
      if (!item || typeof item !== 'object') throw new HttpError(400,'Elemento inválido.');
      const row = {id:text(item.id,80)};
      if (!/^[\w-]+$/.test(row.id) || ids.has(row.id)) throw new HttpError(400, 'Identificador inválido o duplicado.');
      ids.add(row.id);
      for (const key of names) row[key] = key==='image' ? safeImage(item[key] ?? '') : key==='featured' ? item[key]===true : text(item[key] ?? '', key==='description' ? 12000 : 3000);
      if(collection==='gallery'){
        row.mediaType=row.mediaType||'image';
        if(!['image','video'].includes(row.mediaType))throw new HttpError(400,'Tipo de archivo de galería inválido.');
        row.video=row.mediaType==='video'?safeVideo(row.video):'';
        if(row.mediaType==='video'&&!row.video)throw new HttpError(400,'Terminá de cargar el video antes de aplicar.');
        if(!row.image)throw new HttpError(400,'Elegí una foto o una portada para la galería.');
      }
      if (!(row.title || row.name)) throw new HttpError(400, 'Todos los elementos deben tener un título o nombre.');
      if (!['draft','published'].includes(row.status)) throw new HttpError(400, 'Estado de publicación inválido.');
      if (names.includes('date') && row.date && !validDate(row.date)) throw new HttpError(400, 'La fecha no es válida.');
      if (collection==='events') {
        if (row.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)) throw new HttpError(400, 'La hora no es válida.');
        if (!['open','full','cancelled'].includes(row.availability)) throw new HttpError(400,'Disponibilidad inválida.');
      }
      return row;
    });
  }
  return output;
}
export function publicContent(content) {
  const result = {settings:content.settings};
  for (const name of Object.keys(fields)) result[name] = content[name].filter(x=>x.status==='published');
  return result;
}
