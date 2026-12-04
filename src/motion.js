// Decoración y transiciones del sitio público. No se carga en el panel.
export function initPageMotion() {
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const hero=document.querySelector('.hero');
  let revealObserver=null;
  const selectors='.section-heading, .experience-card, .agenda-empty, .event-card, .story-art, .story-copy, .team-card, .news-card, .gallery-item, .contact > *, .footer-main';
  const targets=Array.from(document.querySelectorAll(selectors));
  targets.forEach(element=>{
    element.dataset.reveal='';
    const siblings=Array.from(element.parentElement.children).filter(sibling=>sibling.matches(selectors));
    element.style.setProperty('--reveal-delay',Math.min(siblings.indexOf(element),4)*80+'ms');
  });
  const petals=createPetals();
  function updatePreference() {
    revealObserver?.disconnect();
    revealObserver=null;
    if(preference.matches) {
      document.body.classList.remove('motion-ready');
      hero?.classList.remove('motion-hero');
    } else {
      // Sin IntersectionObserver, todo el contenido conserva su visibilidad normal.
      if('IntersectionObserver' in window) {
        revealObserver=new IntersectionObserver(entries=>{
          for(const entry of entries) {
            if(entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              revealObserver.unobserve(entry.target);
            }
          }
        },{threshold:0.08,rootMargin:'0px 0px -24px 0px'});
        targets.filter(el=>!el.classList.contains('is-visible')).forEach(el=>revealObserver.observe(el));
        document.body.classList.add('motion-ready');
      }
      hero?.classList.add('motion-hero');
    }
    petals.setReduced(preference.matches);
  }
  preference.addEventListener('change',updatePreference);
  updatePreference();
}

function createPetals() {
  const canvas=document.createElement('canvas');
  canvas.className='ume-petal-layer';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  if(!ctx)return {setReduced(){}};
  const button=document.createElement('button');
  button.type='button';
  button.className='petals-toggle';
  button.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M12 8C7 1 2 7 7 11c-8 2-4 9 2 6 0 8 8 8 8 1 7 3 10-5 3-7 5-5-2-10-6-4Z"/><circle cx="12" cy="12" r="2"/></svg><span>Pétalos</span>';
  document.body.append(canvas,button);
  const colors=['#d49aaa','#be738b','#edbdc8'];
  const sprites=colors.map(color=>({petal:makeSprite(color,false),flower:makeSprite(color,true)}));
  let width=0,height=0,particles=[],frame=0,lastPaint=0,elapsed=0,reduced=true;
  let userPaused=false;
  try{userPaused=sessionStorage.getItem('ume-petals-paused')==='1';}catch{}
  let modalOpen=Boolean(document.querySelector('dialog[open]'));
  const rand=(min,max)=>min+Math.random()*(max-min);
  function particle(initial=false,index=0) {
    const flower=index%5===0;
    return {x:rand(-25,width+25),y:initial?rand(0,height):-35,size:flower?rand(10,14):rand(5,9),speed:rand(17,33),wind:rand(-7,7),angle:rand(0,Math.PI*2),spin:rand(-.5,.5),phase:rand(0,Math.PI*2),alpha:rand(.38,.65),sprite:sprites[index%colors.length][flower?'flower':'petal']};
  }
  function resize() {
    width=document.documentElement.clientWidth;
    height=window.innerHeight;
    const dpr=Math.min(window.devicePixelRatio||1,1.6);
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const count=width<600?13:width<1000?20:28;
    particles=Array.from({length:count},(_,i)=>particle(true,i));
  }
  function paint(now) {
    frame=0;
    if(reduced||userPaused||document.hidden||modalOpen)return;
    if(lastPaint&&now-lastPaint<32){frame=requestAnimationFrame(paint);return;}
    const dt=lastPaint?Math.min((now-lastPaint)/1000,.08):1/30;
    lastPaint=now;elapsed+=dt;
    ctx.clearRect(0,0,width,height);
    for(let i=0;i<particles.length;i++) {
      let p=particles[i];
      p.y+=p.speed*dt;
      p.x+=(p.wind+Math.sin(elapsed*.65+p.phase)*13)*dt;
      p.angle+=p.spin*dt;
      if(p.y>height+35){p=particles[i]=particle(false,i);}
      if(p.x<-45)p.x=width+35;
      if(p.x>width+45)p.x=-35;
      ctx.save();
      ctx.translate(p.x,p.y);ctx.rotate(p.angle);
      ctx.scale(.55+Math.abs(Math.cos(elapsed*.6+p.phase))*.45,1);
      ctx.globalAlpha=p.alpha;
      ctx.drawImage(p.sprite,-p.size,-p.size,p.size*2,p.size*2);
      ctx.restore();
    }
    frame=requestAnimationFrame(paint);
  }
  function sync() {
    cancelAnimationFrame(frame);frame=0;lastPaint=0;
    canvas.hidden=reduced||userPaused;
    button.hidden=reduced;
    button.setAttribute('aria-pressed',String(!userPaused));
    button.setAttribute('aria-label',userPaused?'Activar la caída de pétalos':'Pausar la caída de pétalos');
    button.title=userPaused?'Activar pétalos':'Pausar pétalos';
    if(!reduced&&!userPaused&&!document.hidden&&!modalOpen)frame=requestAnimationFrame(paint);
  }
  button.addEventListener('click',()=>{
    userPaused=!userPaused;
    try{sessionStorage.setItem('ume-petals-paused',userPaused?'1':'0');}catch{}
    sync();
  });
  document.addEventListener('visibilitychange',sync);
  // Pausa mientras se consulta una foto o un evento en primer plano.
  const dialogObserver=new MutationObserver(()=>{
    modalOpen=Boolean(document.querySelector('dialog[open]'));sync();
  });
  document.querySelectorAll('dialog').forEach(dialog=>dialogObserver.observe(dialog,{attributes:true,attributeFilter:['open']}));
  let resizeTimer;
  window.addEventListener('resize',()=>{
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{resize();sync();},180);
  },{passive:true});
  window.addEventListener('pagehide',()=>{cancelAnimationFrame(frame);frame=0;});
  window.addEventListener('pageshow',sync);
  resize();
  return {setReduced(value){reduced=value;sync();}};
}

function makeSprite(color,flower) {
  const tile=document.createElement('canvas');
  tile.width=80;tile.height=80;
  const pen=tile.getContext('2d');
  pen.translate(40,40);
  pen.fillStyle=color;
  if(flower) {
    // Ume: cinco pétalos redondeados y estambres finos en el centro.
    for(let i=0;i<5;i++) {
      pen.save();pen.rotate(i*Math.PI*2/5);
      pen.beginPath();pen.ellipse(0,-14,11.5,15,0,0,Math.PI*2);pen.fill();pen.restore();
    }
    pen.fillStyle='#f9e7db';
    pen.beginPath();pen.arc(0,0,5,0,Math.PI*2);pen.fill();
    pen.strokeStyle='#fff2d7';pen.lineWidth=1.3;
    for(let i=0;i<9;i++) {
      const angle=i*Math.PI*2/9,x=Math.cos(angle)*9,y=Math.sin(angle)*9;
      pen.beginPath();pen.moveTo(0,0);pen.lineTo(x,y);pen.stroke();
      pen.fillStyle='#e7bf85';pen.beginPath();pen.arc(x,y,1.5,0,Math.PI*2);pen.fill();
    }
  } else {
    pen.beginPath();pen.moveTo(0,-27);
    pen.bezierCurveTo(26,-13,21,16,0,27);
    pen.bezierCurveTo(-20,10,-17,-17,0,-27);pen.fill();
    pen.strokeStyle='#fff4f3';pen.globalAlpha=.4;pen.lineWidth=1.3;
    pen.beginPath();pen.moveTo(0,-18);pen.quadraticCurveTo(5,0,0,17);pen.stroke();
  }
  return tile;
}
