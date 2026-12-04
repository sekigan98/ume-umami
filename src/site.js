import {e,imageURL,waLink,todayAR,dateLabel,icon,api} from './utils.js';
import {initPageMotion} from './motion.js';
let content,galleryIndex=0,currentFilter='Todas',offline=false;
try {content=await api('content');}catch {offline=true;content=await (await fetch('/initial-content.json')).json();content=Object.fromEntries(Object.entries(content).map(([k,v])=>[k,Array.isArray(v)?v.filter(x=>x.status==='published'):v]));}
const s=content.settings;
const wa=(message='¡Hola! Quisiera conocer más sobre las experiencias de Ume Umami.')=>waLink(s.whatsapp,message);
const outbound='target="_blank" rel="noopener noreferrer"';
const photo=(src,alt,classes='',lazy=true)=>`<img src="${e(imageURL(src))}" alt="${e(alt)}" class="${classes}" ${lazy?'loading="lazy"':'fetchpriority="high"'} decoding="async">`;
const paragraphs=text=>text.split('\n').filter(Boolean).map(p=>`<p>${e(p)}</p>`).join('');
const flower='<img src="/images/logo.webp" alt="" class="flower">';
const brand=`<a class="brand" href="/" aria-label="${e(s.brand)} · Inicio">${flower}<span>${e(s.brand)}<small>${e(s.tagline)}</small></span></a>`;
const categories=[...new Set(content.events.map(x=>x.category).filter(Boolean))];
function eventCards(){
  const today=todayAR();
  const upcoming=content.events.filter(x=>!x.date||x.date>=today).filter(x=>currentFilter==='Todas'||x.category===currentFilter).sort((a,b)=>Number(b.featured)-Number(a.featured)||(a.date||'9999').localeCompare(b.date||'9999'));
  if (!upcoming.length) return `<div class="agenda-empty"><span class="empty-calendar">${icon('calendar',30)}</span><div><h3>${content.events.length&&currentFilter!=='Todas'?'Todavía no hay encuentros en esta categoría.':'Algo rico se está preparando.'}</h3><p>${e(s.emptyAgenda)}</p></div><a class="button secondary" href="${wa('¡Hola! Me gustaría recibir información sobre los próximos encuentros de Ume Umami.')}" ${outbound}>Avisame de los próximos</a></div>`;
  return upcoming.map(x=>`<article class="event-card">${photo(x.image,x.title)}<div class="event-info"><div class="event-top"><span class="eyebrow">${e(x.category||'Encuentro')}</span><span class="availability ${e(x.availability)}">${{open:'Consultas abiertas',full:'Completo',cancelled:'Cancelado'}[x.availability]||'Consultas abiertas'}</span></div><h3>${e(x.title)}</h3><p>${e(x.description.slice(0,150))}${x.description.length>150?'…':''}</p><div class="event-meta"><span>${icon('calendar',16)}${e(dateLabel(x.date))}${x.time?' · '+e(x.time)+' h':''}</span><span>${icon('pin',16)}${e(x.city||s.location)}</span></div><button class="text-link" data-event="${e(x.id)}">Ver encuentro</button></div></article>`).join('');
}
const heroWords=s.heroTitle.split(' ');const last=heroWords.pop();
document.querySelector('#app').innerHTML=`
<header class="site-header"><div class="nav-wrap">${brand}<nav id="site-nav" aria-label="Navegación principal"><a href="#experiencias">Experiencias</a><a href="#agenda">Agenda</a><a href="#historia">Nuestra historia</a><a href="#contacto">Contacto</a></nav><a class="header-contact" href="${wa()}" ${outbound}>${icon('chat',17)}Hablemos</a><button class="menu-toggle" aria-label="Abrir menú" aria-controls="site-nav" aria-expanded="false">${icon('menu')}</button></div></header>
<main id="contenido">${offline?'<p class="offline-notice" role="status">La agenda no pudo actualizarse. Confirmá las fechas y la disponibilidad por WhatsApp.</p>':''}
<section class="hero"><div class="hero-copy"><div class="eyebrow hero-eyebrow"><span></span>Encuentros con esencia japonesa</div><h1>${e(heroWords.join(' '))} <em>${e(last)}</em></h1><p>${e(s.heroText)}</p><div class="hero-actions"><a class="button primary" href="#experiencias">Descubrí las experiencias</a><a class="text-link" href="#agenda">Ver próximos encuentros</a></div><div class="hero-location">${icon('pin',16)}${e(s.location)}</div></div><div class="hero-visual">${photo(s.heroImage,'Preparación de sushi: cocina japonesa en cada detalle','hero-photo',false)}<div class="photo-note"><span>La cocina es el comienzo.</span><em>El encuentro, lo que queda.</em></div><div class="hero-seal">${flower}<span>De Japón<br>a nuestra mesa</span></div></div><div class="hero-bottom"><span>Estacional. Cercana. Compartida.</span><span>Una propuesta de Mariana & Elizabeth</span></div></section>
<section id="experiencias" class="experiences section-wrap"><div class="section-heading"><div><span class="eyebrow">Lo que nos reúne</span><h2>Hay muchas formas<br>de descubrir el <em>umami.</em></h2></div><p>Cocinar, aprender, hacer una pausa.<br>Elegí cómo querés vivirlo.</p></div><div class="experience-grid">${content.experiences.map(x=>`<article class="experience-card"><a class="experience-image" href="${wa('¡Hola! Quisiera consultar por '+x.title+'.')}" ${outbound}>${photo(x.image,x.title)}<span class="image-label">${e(x.category)}</span></a><h3>${e(x.title)}</h3><p>${e(x.description)}</p><a class="text-link" href="${wa('¡Hola! Quisiera consultar por '+x.title+'.')}" ${outbound}>Conocer la propuesta</a></article>`).join('')}</div></section>
<section id="agenda" class="agenda"><div class="section-wrap"><div class="section-heading"><div><span class="eyebrow">Guardate un lugar en la mesa</span><h2>Nuestros próximos<br><em>encuentros.</em></h2></div><p>${e(s.agendaText)}</p></div>${categories.length>1?`<div class="filter-tabs" aria-label="Filtrar encuentros">${['Todas',...categories].map(c=>`<button data-filter="${e(c)}" aria-pressed="${c==='Todas'}">${e(c)}</button>`).join('')}</div>`:''}<div id="event-list" class="event-list">${eventCards()}</div>${content.events.some(x=>x.date&&x.date<todayAR())?'<button id="past-events" class="text-link past-toggle">Ver encuentros anteriores</button><div id="past-list" class="past-list" hidden></div>':''}</div></section>
<section id="historia" class="story section-wrap"><div class="story-art">${photo(s.storyImage,'Flor de ume, símbolo que inspira Ume Umami')}<span class="story-image-label">Ume · La flor del ciruelo japonés</span>${flower}</div><div class="story-copy"><span class="eyebrow">Nuestra esencia</span><h2>${e(s.storyTitle)}</h2>${paragraphs(s.storyText)}<div class="values"><span>Ingredientes de estación</span><span>Identidad japonesa</span><span>Conexión local</span></div></div></section>
${content.team.length?`<section class="team section-wrap"><div class="section-heading"><div><span class="eyebrow">Las manos detrás de cada encuentro</span><h2>Dos historias.<br>Una misma <em>mesa.</em></h2></div><p>La cocina como una forma<br>de acercarnos y compartir.</p></div><div class="team-grid">${content.team.map(x=>`<article class="team-card">${photo(x.image,x.name)}<div><span class="eyebrow">${e(x.role)}</span><h3>${e(x.name)}</h3><p>${e(x.bio)}</p></div></article>`).join('')}</div></section>`:''}
${content.news.length?`<section class="news section-wrap"><div class="section-heading"><div><span class="eyebrow">Desde nuestra cocina</span><h2>Historias y <em>novedades.</em></h2></div></div><div class="news-grid">${[...content.news].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(x=>`<article class="news-card">${photo(x.image,x.title)}<span class="eyebrow">${e(x.category||'Novedades')}${x.date?' · '+e(dateLabel(x.date)):''}</span><h3>${e(x.title)}</h3><p>${e(x.description.slice(0,130))}…</p><button class="text-link" data-news="${e(x.id)}">Leer historia</button></article>`).join('')}</div></section>`:''}
${content.gallery.length?`<section id="galeria" class="gallery-section"><div class="section-wrap"><div class="section-heading"><div><span class="eyebrow">Momentos que se saborean</span><h2>Un poquito de<br>nuestro <em>mundo.</em></h2></div><a class="text-link" href="https://www.instagram.com/${e(s.instagram)}/" ${outbound}>${icon('instagram',18)}Seguinos en Instagram</a></div><div class="gallery-grid">${content.gallery.map((x,i)=>`<button class="gallery-item" data-gallery="${i}" aria-label="${x.mediaType==='video'?'Reproducir video':'Ampliar foto'}: ${e(x.title)}">${photo(x.image,x.title)}${x.mediaType==='video'?'<svg class="gallery-play" width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="21" fill="#251b20bb" stroke="#fff8"/><path d="m18 13 13 9-13 9Z" fill="white"/></svg><span class="media-badge">Video</span>':''}<span class="gallery-caption">${e(x.title)}<small>${e(x.category)}</small></span></button>`).join('')}</div></div></section>`:''}
<section id="contacto" class="contact section-wrap"><div class="contact-ornament">${flower}</div><span class="eyebrow">Nos encontramos del otro lado</span><h2>${e(s.contactTitle)}</h2><p>${e(s.contactText)}</p><div class="contact-actions"><a class="button primary" href="${wa()}" ${outbound}>${icon('chat')}Escribinos por WhatsApp</a><a class="button secondary" href="https://www.instagram.com/${e(s.instagram)}/" ${outbound}>${icon('instagram')}@${e(s.instagram)}</a></div>${s.email?`<a class="email-link" href="mailto:${e(s.email)}">${e(s.email)}</a>`:''}<span class="contact-location">${e(s.location)}</span></section>
</main><footer class="site-footer"><div class="footer-main">${brand}<p>Una flor, un sabor<br>y el placer de compartir.</p><a href="#agenda">Próximos encuentros</a><a href="#contacto">Contacto</a></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} ${e(s.brand)}. Todos los derechos reservados.</span><span class="footer-credit">Diseño y desarrollo por <a href="https://www.linkedin.com/in/tomasromeo/" ${outbound}>Tomás Romeo</a></span><a class="footer-admin" href="/admin">Administración</a></div></footer><a class="floating-chat" href="${wa()}" ${outbound} aria-label="Contactar por WhatsApp">${icon('chat',25)}</a>`;
document.title=`${s.brand} · ${s.tagline}`;
const menu=document.querySelector('.menu-toggle');
menu.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Cerrar menú':'Abrir menú');document.querySelector('#site-nav').classList.toggle('open',open);menu.innerHTML=icon(open?'close':'menu');});
document.querySelectorAll('#site-nav a').forEach(a=>a.addEventListener('click',()=>{menu.setAttribute('aria-expanded','false');document.querySelector('#site-nav').classList.remove('open');menu.innerHTML=icon('menu');}));
const detail=document.querySelector('#detail-dialog');
function openDetail(item,isEvent){
  document.querySelector('#detail-content').innerHTML=`${photo(item.image,item.title,'detail-photo')}<div class="detail-copy"><span class="eyebrow">${e(item.category)}</span><h2>${e(item.title)}</h2>${isEvent?`<div class="detail-meta"><p>${icon('calendar')} ${e(dateLabel(item.date,{day:'numeric',month:'long',year:'numeric'}))}${item.time?' · '+e(item.time)+' h':''}</p><p>${icon('pin')} ${e(item.city||s.location)}${item.venue?' · '+e(item.venue):''}</p>${item.price?'<p>Valor: '+e(item.price)+'</p>':''}</div>`:''}${paragraphs(item.description)}${isEvent?`<a class="button primary" href="${wa('¡Hola! Quisiera '+(item.availability==='full'?'consultar por la lista de espera de ': 'información sobre ')+item.title+(item.date?' del '+dateLabel(item.date):'')+'.')}" ${outbound}>${item.availability==='cancelled'?'Consultar otras propuestas':item.availability==='full'?'Consultar lista de espera':'Consultar y reservar'}</a><p class="reservation-note">${item.availability==='cancelled'?'Este encuentro fue cancelado. Escribinos para conocer otras propuestas.':'La disponibilidad y la reserva se confirman por WhatsApp.'}</p>`:''}</div>`;
  detail.showModal();
}
document.addEventListener('click',event=>{
  const target=event.target.closest('[data-event],[data-news],[data-gallery],[data-filter]');if(!target)return;
  if(target.dataset.event)openDetail(content.events.find(x=>x.id===target.dataset.event),true);
  if(target.dataset.news)openDetail(content.news.find(x=>x.id===target.dataset.news),false);
  if(target.dataset.gallery!==undefined){galleryIndex=Number(target.dataset.gallery);showGallery();document.querySelector('#gallery-dialog').showModal();}
  if(target.dataset.filter){currentFilter=target.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===target)));document.querySelector('#event-list').innerHTML=eventCards();}
});
function clearGalleryMedia(){
 const container=document.querySelector('#gallery-media');
 container.querySelectorAll('video').forEach(video=>{video.pause();video.removeAttribute('src');video.load();});
 container.replaceChildren();
}
function showGallery(){
 clearGalleryMedia();const item=content.gallery[galleryIndex],container=document.querySelector('#gallery-media'),error=document.querySelector('#gallery-error');
 error.hidden=true;error.replaceChildren();
 const isVideo=item.mediaType==='video'&&/^\/api\/video\/[a-f0-9-]{36}$/.test(item.video||'');
 const media=document.createElement(isVideo?'video':'img');
 if(isVideo){
   media.controls=true;media.playsInline=true;media.preload='metadata';media.poster=imageURL(item.image);media.src=item.video;
   media.setAttribute('aria-label',item.title);
   media.addEventListener('error',()=>{error.textContent='Este navegador no pudo reproducir el video. Podés intentar con otro navegador o descargar el archivo. ';const link=document.createElement('a');link.href=item.video;link.textContent='Descargar video';link.setAttribute('download','video');error.append(link);error.hidden=false;},{once:true});
 }else{media.src=imageURL(item.image);media.alt=item.title;}
 container.append(media);
 document.querySelector('#gallery-dialog').setAttribute('aria-label',(isVideo?'Video: ':'Foto: ')+item.title);
 document.querySelector('#gallery-caption').textContent=item.title;
 document.querySelector('#gallery-count').textContent=`${galleryIndex+1} / ${content.gallery.length}`;
}
document.querySelector('#gallery-dialog').addEventListener('close',clearGalleryMedia);
document.querySelector('#gallery-prev').addEventListener('click',()=>{galleryIndex=(galleryIndex-1+content.gallery.length)%content.gallery.length;showGallery();});
document.querySelector('#gallery-next').addEventListener('click',()=>{galleryIndex=(galleryIndex+1)%content.gallery.length;showGallery();});
document.querySelectorAll('dialog').forEach(dialog=>{dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});});
document.querySelector('#past-events')?.addEventListener('click',event=>{
  const list=document.querySelector('#past-list');list.hidden=!list.hidden;event.target.textContent=list.hidden?'Ver encuentros anteriores':'Ocultar encuentros anteriores';
  list.innerHTML=content.events.filter(x=>x.date&&x.date<todayAR()).sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<button data-event="${e(x.id)}"><span>${e(dateLabel(x.date,{day:'numeric',month:'long',year:'numeric'}))}</span><strong>${e(x.title)}</strong><span>${e(x.city)}</span></button>`).join('');
});
initPageMotion();
