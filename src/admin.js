import {e,imageURL,icon,api,dateLabel,todayAR} from './utils.js';
import {validateContent} from './validation.js';
import {uploadPhoto,uploadVideo,isVideoFile} from './uploads.js';
import {VIDEO_ACCEPT} from './media-config.js';
const uploads=new Set();
let content,etag=null,dirty=false,active='overview',editing=null,saving=false;
const root=document.querySelector('#admin-root');
const collections={events:{title:'Eventos',singular:'evento',subtitle:'Organizá los próximos encuentros y conservá los anteriores.',icon:'calendar'},news:{title:'Novedades',singular:'novedad',subtitle:'Publicá historias, noticias y nuevos proyectos.',icon:'edit'},experiences:{title:'Experiencias',singular:'experiencia',subtitle:'Mostrá las propuestas que ofrece Ume Umami.',icon:'chat'},gallery:{title:'Galería',singular:'archivo',subtitle:'Fotos y videos con sus proporciones originales, sin desarmar la galería.',icon:'photo'},team:{title:'Equipo',singular:'integrante',subtitle:'Las personas detrás de Ume Umami.',icon:'photo'}};
const labels={title:'Título',category:'Categoría',description:'Descripción',image:'Imagen',status:'Publicación',date:'Fecha',time:'Hora (Argentina)',city:'Ciudad',venue:'Lugar o dirección',price:'Valor (opcional)',availability:'Disponibilidad',featured:'Destacar este evento',name:'Nombre',role:'Rol',bio:'Presentación'};
const itemFields={events:['title','category','date','time','city','venue','price','availability','featured','description','image','status'],news:['title','category','date','description','image','status'],experiences:['title','category','description','image','status'],gallery:['title','category','image','status'],team:['name','role','bio','image','status']};
const settingsGroups=[
  {title:'Identidad y contacto',fields:[['brand','Nombre de la marca'],['tagline','Bajada del logo'],['location','Ciudades o zona'],['whatsapp','WhatsApp internacional','text','Ejemplo: 5491134083465. Cambia todos los enlaces de WhatsApp.'],['instagram','Usuario de Instagram','text','Sin @ ni enlace completo.'],['email','Correo electrónico','email','Opcional. No se muestra si está vacío.']]},
  {title:'Presentación principal',fields:[['heroTitle','Título principal'],['heroText','Texto de presentación','textarea'],['heroImage','Foto principal','image']]},
  {title:'Historia',fields:[['storyTitle','Título de nuestra historia'],['storyText','Nuestra historia','textarea'],['storyImage','Foto de nuestra historia','image']]},
  {title:'Agenda y contacto',fields:[['agendaText','Introducción de la agenda','textarea'],['emptyAgenda','Mensaje cuando no hay próximos eventos','textarea'],['contactTitle','Título de contacto'],['contactText','Texto de contacto','textarea']]}
];
function toast(message,error=false){const t=document.querySelector('#toast');t.textContent=message;t.className=error?'show error':'show';clearTimeout(toast.timer);toast.timer=setTimeout(()=>t.className='',5500);}
function markDirty(){dirty=true;updateSave();}
function updateSave(){const button=document.querySelector('#save-all');if(button){button.disabled=saving||!dirty||uploads.size>0;button.innerHTML=icon('save',18)+(saving?'Guardando…':'Guardar cambios');document.querySelector('#save-state').textContent=uploads.size?'Hay un archivo subiendo…':dirty?'Tenés cambios sin guardar':'Todos los cambios guardados';document.querySelector('#save-state').classList.toggle('is-dirty',dirty);}}
function confirmAction(title,message){return new Promise(resolve=>{const dialog=document.querySelector('#confirm-dialog');document.querySelector('#confirm-title').textContent=title;document.querySelector('#confirm-text').textContent=message;const finish=value=>{dialog.close();resolve(value);};document.querySelector('#confirm-yes').onclick=()=>finish(true);document.querySelector('#confirm-no').onclick=()=>finish(false);dialog.oncancel=()=>resolve(false);dialog.showModal();});}
function loginScreen(message=''){
root.innerHTML=`<main class="login-layout"><div class="login-art"><img src="/images/ume.webp" alt="Flor de ume"><div><img src="/images/logo.webp" class="flower" alt=""><h1>Las buenas experiencias<br>empiezan acá.</h1><p>El espacio para cuidar cada detalle de Ume Umami.</p></div></div><div class="login-side"><a href="/" class="brand"><img src="/images/logo.webp" class="flower" alt=""><span>ume umami<small>Cocina y cultura japonesa</small></span></a><form id="login-form"><span class="eyebrow">Administración</span><h2>Hola de nuevo.</h2><p>Ingresá para actualizar tu sitio.</p>${message?`<div class="form-notice">${e(message)}</div>`:''}<label>Usuario<input name="username" autocomplete="username" required maxlength="100" value="admin"></label><label>Contraseña<input type="password" name="password" autocomplete="current-password" required maxlength="500"></label><p id="login-error" class="form-error" role="alert"></p><button class="button primary" type="submit">Ingresar al panel</button><a href="/" class="return-site">Volver al sitio</a></form><p class="login-foot">Ume Umami · Panel de contenido</p></div></main>`;
document.querySelector('#login-form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button');button.disabled=true;button.textContent='Ingresando…';try{await api('login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});await load();}catch(error){document.querySelector('#login-error').textContent=error.status===429?'Demasiados intentos. Esperá un minuto y volvé a probar.':error.message;button.disabled=false;button.textContent='Ingresar al panel';}});
}
async function load(){const result=await api('admin/content');content=result.content;etag=result.etag;dirty=false;renderShell();}
function renderShell(){
root.innerHTML=`<div class="admin-shell"><aside class="admin-sidebar"><a href="/" class="brand"><img src="/images/logo.webp" class="flower" alt=""><span>ume umami<small>Panel de administración</small></span></a><span class="sidebar-label">Tu espacio</span><nav aria-label="Panel de administración"><button data-tab="overview">${icon('calendar')}Resumen</button>${Object.entries(collections).map(([k,v])=>`<button data-tab="${k}">${icon(v.icon)}${v.title}<span>${content[k].length}</span></button>`).join('')}<button data-tab="settings">${icon('edit')}Textos y contacto</button><button data-tab="backup">${icon('save')}Respaldo</button></nav><div class="sidebar-bottom"><a href="/" target="_blank" rel="noopener">Ver sitio web</a><button id="logout">${icon('logout',18)}Cerrar sesión</button></div></aside><div class="admin-workspace"><header class="admin-topbar"><div><span class="eyebrow">Ume Umami</span><span id="save-state"></span></div><div><a class="preview-site" href="/" target="_blank" rel="noopener">Ver sitio</a><button class="button primary" id="save-all"></button></div></header><main id="admin-main" class="admin-main"></main><footer class="admin-footer">Los cambios se publican al presionar Guardar cambios.</footer></div></div>`;
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.tab;renderPage();}));
document.querySelector('#save-all').addEventListener('click',saveAll);
document.querySelector('#logout').addEventListener('click',async()=>{if(dirty&&!await confirmAction('Cerrar sesión','Hay cambios sin guardar. ¿Querés salir y descartarlos?'))return;try{await api('logout',{method:'POST'});dirty=false;loginScreen();}catch(error){toast(error.message,true);}});
renderPage();updateSave();
}
async function saveAll(){if(saving||!dirty||uploads.size)return;saving=true;updateSave();document.querySelector('#admin-main').inert=true;document.querySelector('.admin-sidebar').inert=true;try{const checked=validateContent(content);const result=await api('admin/content',{method:'PUT',body:JSON.stringify({content:checked,etag})});etag=result.etag;content=checked;dirty=false;toast('Cambios guardados. Ya están disponibles en el sitio.');}catch(error){toast(error.message,true);if(error.status===401)toast('La sesión venció. Exportá el borrador desde Respaldo antes de volver a ingresar.',true);}finally{saving=false;document.querySelector('#admin-main').inert=false;document.querySelector('.admin-sidebar').inert=false;updateSave();}}
function pageHeader(title,subtitle,action=''){return `<div class="admin-page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>${action}</div>`;}
function renderPage(){
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===active);if(collections[b.dataset.tab])b.querySelector('span').textContent=content[b.dataset.tab].length;});
 const main=document.querySelector('#admin-main');
 if(active==='overview'){
   const today=todayAR();const upcoming=content.events.filter(x=>x.status==='published'&&(!x.date||x.date>=today)).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'));
   main.innerHTML=pageHeader('Un lugar para crear.','Tu contenido, tus encuentros, tu comunidad.')+`<div class="overview-welcome"><div><span class="eyebrow">Cuidemos cada detalle</span><h2>¿Qué vamos a<br>compartir hoy?</h2><p>Cargá un nuevo encuentro, sumá fotos o contá una historia.</p><button class="button primary" id="quick-event">${icon('plus',18)}Crear un evento</button></div><img src="/images/ume.webp" alt="Flor de ume"></div><div class="stats-grid">${[['Próximos eventos',upcoming.length,'calendar'],['Experiencias',content.experiences.filter(x=>x.status==='published').length,'chat'],['Fotos y videos',content.gallery.filter(x=>x.status==='published').length,'photo'],['Borradores',Object.keys(collections).reduce((n,k)=>n+content[k].filter(x=>x.status==='draft').length,0),'edit']].map(([label,n,i])=>`<div class="stat-card">${icon(i,21)}<strong>${n}</strong><span>${label}</span></div>`).join('')}</div><section class="admin-panel"><div class="panel-heading"><h2>Lo próximo en la agenda</h2><button class="text-link" id="view-events">Ver eventos</button></div>${upcoming.length?upcoming.slice(0,4).map(x=>`<div class="overview-event"><span class="date-tile">${x.date?dateLabel(x.date,{day:'numeric'}):'—'}<small>${x.date?dateLabel(x.date,{month:'short'}):'Pronto'}</small></span><div><strong>${e(x.title)}</strong><p>${e(x.city||'Ciudad a confirmar')} · ${e(x.time||'Horario a confirmar')}</p></div><button class="small-button" data-edit="${e(x.id)}" data-collection="events">Editar</button></div>`).join(''):'<div class="admin-empty"><h3>La próxima mesa todavía está por armarse.</h3><p>Cuando cargues un evento publicado, lo vas a ver acá y en la agenda del sitio.</p></div>'}</section>`;
   document.querySelector('#quick-event').onclick=()=>openEditor('events');document.querySelector('#view-events').onclick=()=>{active='events';renderPage();};
 }else if(collections[active]){
   const c=collections[active];main.innerHTML=pageHeader(c.title,c.subtitle,`<button class="button primary" id="add-item">${icon('plus',18)}Agregar ${c.singular}</button>`)+`<div class="list-toolbar"><label class="search-label">Buscar<input type="search" id="search-content" placeholder="Buscar en ${c.title.toLowerCase()}…"></label><span>${content[active].length} ${content[active].length===1?'elemento':'elementos'}</span></div><div id="content-list"></div>`;
   renderList();document.querySelector('#add-item').onclick=()=>openEditor(active);document.querySelector('#search-content').oninput=()=>renderList();
 }else if(active==='settings'){
   main.innerHTML=pageHeader('Textos y contacto','Actualizá la identidad, las fotos principales y los datos de contacto.')+`<form id="settings-form">${settingsGroups.map(g=>`<section class="admin-panel settings-panel"><h2>${g.title}</h2><div class="settings-grid">${g.fields.map(([key,label,type,help])=>fieldHTML(key,label,type||'text',content.settings[key],help,'settings')).join('')}</div></section>`).join('')}</form>`;
   document.querySelector('#settings-form').addEventListener('input',event=>{const name=event.target.name;if(name){content.settings[name]=event.target.value;markDirty();}});bindUploads(main,(key,url)=>{content.settings[key]=url;markDirty();});
 }else if(active==='backup'){
   main.innerHTML=pageHeader('Respaldo de contenido','Una copia de tus textos y publicaciones para tener a mano.')+`<section class="admin-panel backup-panel"><h2>Exportar el contenido</h2><p>Descargá un archivo JSON con los textos, eventos, novedades, equipo y referencias a las imágenes. Incluye tus cambios sin guardar.</p><p class="form-help">Las fotos y videos subidos permanecen en el almacenamiento del mismo sitio de Netlify. El JSON conserva sus enlaces; no contiene los archivos multimedia.</p><button id="export-content" class="button secondary">Descargar respaldo JSON</button></section><section class="admin-panel backup-panel"><h2>Importar un respaldo</h2><p>Reemplaza el borrador del panel. Revisá el resultado y presioná Guardar cambios para publicarlo.</p><label class="file-select">Elegir archivo JSON<input type="file" id="import-content" accept="application/json,.json"></label></section>`;
   document.querySelector('#export-content').onclick=()=>{const blob=new Blob([JSON.stringify(content,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ume-umami-respaldo-'+todayAR()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
   document.querySelector('#import-content').onchange=async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>500000)throw new Error('El archivo supera el tamaño permitido.');const imported=validateContent(JSON.parse(await file.text()));if(await confirmAction('Importar respaldo','Se reemplazará el borrador actual. El sitio cambiará cuando guardes los cambios.')){content=imported;markDirty();toast('Respaldo cargado al borrador. Revisá el contenido antes de guardar.');renderPage();}}catch(error){toast('No se pudo importar: '+error.message,true);}};
 }
 bindListActions(main);
}
function renderList(){const query=(document.querySelector('#search-content')?.value||'').toLocaleLowerCase('es');const items=content[active].filter(x=>[x.title,x.name,x.category,x.city].filter(Boolean).join(' ').toLocaleLowerCase('es').includes(query));
 document.querySelector('#content-list').innerHTML=items.length?`<div class="content-list">${items.map(x=>`<article class="content-row"><img src="${e(imageURL(x.image))}" alt=""><div class="content-row-info"><div><span class="status-pill ${e(x.status)}">${x.status==='published'?'Publicado':'Borrador'}</span>${x.date?`<span class="row-date">${e(dateLabel(x.date,{day:'numeric',month:'short',year:'numeric'}))}</span>`:''}</div><h3>${e(x.title||x.name)}</h3><p>${e(x.category||x.role||x.city||'Sin categoría')}${x.mediaType==='video'?' · Video':''}${x.availability?' · '+({open:'Consultas abiertas',full:'Completo',cancelled:'Cancelado'}[x.availability]):''}</p></div><div class="row-actions"><button class="small-button" data-edit="${e(x.id)}" data-collection="${active}">${icon('edit',15)}Editar</button><button class="order-button" aria-label="Subir ${e(x.title||x.name)}" data-move="${e(x.id)}" data-direction="-1">Subir</button><button class="order-button" aria-label="Bajar ${e(x.title||x.name)}" data-move="${e(x.id)}" data-direction="1">Bajar</button><button class="delete-button" data-delete="${e(x.id)}">Eliminar</button></div></article>`).join('')}</div>`:`<div class="admin-empty standalone"><span>${icon(collections[active].icon,34)}</span><h2>${query?'No encontramos resultados.':'Todavía no hay '+collections[active].title.toLowerCase()+'.'}</h2><p>${query?'Probá con otra búsqueda.':'Usá el botón de agregar para crear el primer contenido.'}</p></div>`;
 bindListActions(document.querySelector('#content-list'));
}
function bindListActions(area){area.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openEditor(b.dataset.collection,b.dataset.edit));area.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{const item=content[active].find(x=>x.id===b.dataset.delete);if(await confirmAction('Eliminar del borrador','¿Querés quitar «'+(item.title||item.name)+'»? Se aplicará al guardar los cambios.')){content[active]=content[active].filter(x=>x.id!==item.id);markDirty();renderPage();}});area.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const rows=content[active],i=rows.findIndex(x=>x.id===b.dataset.move),j=i+Number(b.dataset.direction);if(j>=0&&j<rows.length){[rows[i],rows[j]]=[rows[j],rows[i]];markDirty();renderList();}});}
function fieldHTML(key,label,type,value,help='',scope='item'){
 const id=scope+'-'+key;
 if(type==='gallery-media')return `<div class="field image-field gallery-media-field" data-gallery-field><label for="${id}-file">Foto o video</label><div class="gallery-upload-frame"><img class="upload-preview" src="${e(imageURL(value.image))}" alt="Portada del archivo seleccionado"></div><span class="media-kind" data-media-kind>${value.mediaType==='video'?'Video con portada':'Fotografía'}</span><input type="hidden" name="image" value="${e(value.image||'')}"><input type="hidden" name="mediaType" value="${e(value.mediaType||'image')}"><input type="hidden" name="video" value="${e(value.video||'')}"><div class="gallery-upload-actions"><label class="upload-button">Elegir foto o video<input id="${id}-file" type="file" accept="${VIDEO_ACCEPT}" data-gallery-upload></label><label class="upload-button" data-poster-label ${value.mediaType==='video'?'':'hidden'}>Cambiar portada<input type="file" accept="image/jpeg,image/png,image/webp" data-gallery-poster></label></div><p class="form-help" role="status">Fotos JPG, PNG o WebP. Videos MP4, WebM o MOV compatibles, hasta 16 MB y 2 minutos. La proporción original se conserva.</p><progress class="upload-progress" max="100" value="0" aria-label="Progreso de carga" hidden></progress><button class="small-button cancel-upload" type="button" data-cancel-upload hidden>Cancelar carga</button></div>`;
 if(type==='image')return `<div class="field image-field"><label for="${id}">${e(label)}</label><img class="upload-preview" src="${e(imageURL(value))}" alt="Vista previa"><div class="image-input-row"><input id="${id}" name="${key}" type="text" value="${e(value)}" placeholder="URL HTTPS o imagen subida"><label class="upload-button">Subir foto<input type="file" accept="image/jpeg,image/png,image/webp" data-upload="${key}"></label></div><p class="form-help" role="status">JPG, PNG o WebP. La foto se optimiza antes de subirla.</p><button type="button" class="small-button cancel-upload" data-cancel-upload hidden>Cancelar carga</button></div>`;
 if(type==='checkbox')return `<label class="checkbox-field" for="${id}"><input type="checkbox" id="${id}" name="${key}" ${value?'checked':''}>${e(label)}</label>`;
 let control;
 if(type==='textarea')control=`<textarea id="${id}" name="${key}" rows="${key==='description'||key==='storyText'?6:4}" maxlength="${key==='description'?12000:6000}">${e(value)}</textarea>`;
 else if(type==='select') {const options=key==='status'?[['published','Publicado'],['draft','Borrador']]:[['open','Consultas abiertas'],['full','Completo'],['cancelled','Cancelado']];control=`<select id="${id}" name="${key}">${options.map(([v,l])=>`<option value="${v}" ${value===v?'selected':''}>${l}</option>`).join('')}</select>`;}
 else control=`<input id="${id}" name="${key}" type="${type}" value="${e(value)}" ${['title','name','brand','heroTitle','whatsapp','instagram'].includes(key)?'required':''} maxlength="1500">`;
 return `<div class="field ${type==='textarea'?'wide':''}"><label for="${id}">${e(label)}</label>${control}${help?`<p class="form-help">${e(help)}</p>`:''}</div>`;
}
function openEditor(collection,id){
 const item=id?structuredClone(content[collection].find(x=>x.id===id)):{id:crypto.randomUUID(),status:'draft',availability:'open',featured:false};editing={collection,id,item,changed:false};
 document.querySelector('#editor-title').textContent=(id?'Editar ':'Agregar ')+collections[collection].singular;
 document.querySelector('#editor-fields').innerHTML=itemFields[collection].map(key=>fieldHTML(key,labels[key],['description','bio'].includes(key)?'textarea':key==='image'?(collection==='gallery'?'gallery-media':'image'):['status','availability'].includes(key)?'select':key==='featured'?'checkbox':['date','time'].includes(key)?key:'text',key==='image'&&collection==='gallery'?item:item[key]??'')).join('');
 document.querySelector('#editor-form').oninput=()=>{editing.changed=true;};
 bindUploads(document.querySelector('#editor-fields'),(key,url,media)=>{item[key]=url;if(media)Object.assign(item,media);editing.changed=true;});document.querySelector('#editor').showModal();
}
async function closeEditor(){if(uploads.size){toast('Esperá a que termine la carga o pulsá Cancelar carga.',true);return;}if(editing?.changed&&!await confirmAction('Cerrar editor','Hay cambios sin aplicar. ¿Querés descartarlos?'))return;document.querySelector('#editor').close();editing=null;}
document.querySelector('#close-editor').onclick=closeEditor;
document.querySelector('#editor').addEventListener('cancel',event=>{event.preventDefault();closeEditor();});
document.querySelector('#editor-form').addEventListener('submit',event=>{event.preventDefault();if(uploads.size)return;const form=event.currentTarget;if(!form.reportValidity())return;const {collection,id,item}=editing;for(const key of itemFields[collection])item[key]=key==='featured'?form.elements.namedItem(key).checked:String(form.elements.namedItem(key).value).trim();if(collection==='gallery'){item.mediaType=form.elements.namedItem('mediaType').value;item.video=form.elements.namedItem('video').value;}try{const trial=structuredClone(content);const index=trial[collection].findIndex(x=>x.id===id);if(index<0)trial[collection].push(item);else trial[collection][index]=item;content=validateContent(trial);markDirty();editing=null;document.querySelector('#editor').close();renderPage();toast('Aplicado al borrador. Presioná Guardar cambios para publicarlo.');}catch(error){toast(error.message,true);}});
function setUploadBusy(controller,busy){
 if(busy)uploads.add(controller);else uploads.delete(controller);
 const blocked=uploads.size>0;
 document.querySelectorAll('input[type=file],.admin-sidebar nav button,#logout').forEach(el=>el.disabled=blocked);
 const submit=document.querySelector('#editor-form button[type=submit]');if(submit)submit.disabled=blocked;
 updateSave();
}
function bindUploads(area,onUploaded){
 area.querySelectorAll('[data-upload],[data-gallery-upload],[data-gallery-poster]').forEach(input=>input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   const field=input.closest('.image-field'),helper=field.querySelector('.form-help'),progress=field.querySelector('progress'),cancel=field.querySelector('[data-cancel-upload]');
   const controller=new AbortController();setUploadBusy(controller,true);field.setAttribute('aria-busy','true');
   if(cancel){cancel.hidden=false;cancel.disabled=false;cancel.onclick=()=>{cancel.disabled=true;helper.textContent='Cancelando la carga…';controller.abort();};}
   if(progress){progress.hidden=false;progress.value=0;}
   helper.textContent='Preparando el archivo…';
   try{
     let result;
     if(input.hasAttribute('data-gallery-upload')&&isVideoFile(file)){
       result=await uploadVideo(file,{signal:controller.signal,onProgress:(percent,message)=>{helper.textContent=message;if(progress)progress.value=percent;}});
     }else{
       helper.textContent='Optimizando y subiendo la foto…';
       const uploaded=await uploadPhoto(file,controller.signal);
       result={image:uploaded.url};
       if(input.hasAttribute('data-gallery-upload'))Object.assign(result,{mediaType:'image',video:''});
     }
     const textInput=field.querySelector('input[name="'+(input.dataset.upload||'image')+'"]');
     textInput.value=result.image;field.querySelector('.upload-preview').src=result.image;
     if(field.hasAttribute('data-gallery-field')){
       const typeInput=field.querySelector('[name=mediaType]'),videoInput=field.querySelector('[name=video]');
       if(result.mediaType){typeInput.value=result.mediaType;videoInput.value=result.video;}
       field.querySelector('[data-media-kind]').textContent=typeInput.value==='video'?'Video con portada':'Fotografía';
       field.querySelector('[data-poster-label]').hidden=typeInput.value!=='video';
       onUploaded('image',result.image,{mediaType:typeInput.value,video:videoInput.value});
     }else onUploaded(input.dataset.upload,result.image);
     if(progress)progress.value=100;
     helper.textContent='Archivo cargado. Aplicá al borrador y guardá los cambios para publicarlo.';
   }catch(error){
     const message=error.name==='AbortError'?'Carga cancelada. Se conservó el archivo anterior.':error.message;
     helper.textContent=message;toast(message,error.name!=='AbortError');
   }finally{
     setUploadBusy(controller,false);field.removeAttribute('aria-busy');input.value='';if(cancel)cancel.hidden=true;if(progress)progress.hidden=true;
   }
 });
 area.querySelectorAll('.image-field input[name]:not([type=hidden])').forEach(input=>input.addEventListener('change',()=>{input.closest('.image-field').querySelector('img').src=imageURL(input.value);}));
}
window.addEventListener('beforeunload',event=>{if(dirty||editing?.changed||uploads.size){event.preventDefault();event.returnValue='';}});
try{await api('session');await load();}catch(error){loginScreen(error.status===401?'':error.message);}
