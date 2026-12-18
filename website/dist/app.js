'use strict';
const $ = id => document.getElementById(id);
let lastEvidenceButton;
let currentView=null;
const homeEntrance={play(){},cancel(){}};
const pageEntrances={home:homeEntrance,preview:{play(){},cancel(){}},about:{play(){},cancel(){}}};

function viewRoot(view) {
  return $(view==='about'?'about-view':view==='preview'?'demo-preview-view':'landing');
}
function markEntering(view) {
  const root=viewRoot(view);
  if(!root || !root.classList || typeof root.classList.add!=='function')return;
  if(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    root.classList.remove('is-entering');
    return;
  }
  root.classList.remove('is-entering');
  if(typeof root.getBoundingClientRect==='function')root.getBoundingClientRect();
  root.classList.add('is-entering');
}
function clearEntering(view) {
  const root=viewRoot(view);
  if(root && root.classList && typeof root.classList.remove==='function')root.classList.remove('is-entering');
}

function route() {
  const legacy=['#demo','#app-main','#dashboard','#results-grid','#results-title','#search-form'];
  if(legacy.includes(location.hash) || (/^#demo-/.test(location.hash) && !['#demo-preview','#demo-preview-view'].includes(location.hash))) {
    history.replaceState(null,'','#demo-preview');
  }
  const hash=location.hash;
  const isAbout=['#about-us','#about-view'].includes(hash);
  const isPreview=['#demo-preview','#demo-preview-view'].includes(hash);
  const entersHomeTop=['','#home','#main'].includes(hash);
  Object.values(pageEntrances).forEach(entrance=>entrance.cancel());
  $('landing').hidden=isAbout || isPreview;
  $('about-view').hidden=!isAbout;
  $('demo-preview-view').hidden=!isPreview;
  $('public-header').hidden=false;
  $('home-edge-lenses').hidden=isAbout || isPreview;
  $('public-art').hidden=isAbout;
  if(!isPreview){
    const video=$('demo-preview-video');
    if(video && typeof video.pause==='function')video.pause();
  }
  document.title=isAbout?'About us — BearRok':isPreview?'Demo — BearRok':'BearRok — A next step, with its source';
  const skip=document.querySelector('.skip');
  if(skip)skip.href=isAbout?'#about-view':isPreview?'#demo-preview-view':'#main';
  const cta=document.querySelector('.header-cta');
  if(cta && cta.classList && typeof cta.classList.toggle==='function'){
    const headerIsMain=!isAbout && !isPreview;
    cta.classList.toggle('button-primary',headerIsMain);
    cta.classList.toggle('glass',!headerIsMain);
  }
  document.querySelectorAll('.nav-cluster>a').forEach(link=>{
    const active=link.getAttribute('href')===(isPreview?'#demo-preview':isAbout?'#about-us':'#home');
    if(active)link.setAttribute('aria-current','page');
    else if(typeof link.removeAttribute==='function')link.removeAttribute('aria-current');
  });
  const nextView=isAbout?'about':isPreview?'preview':'home';
  if(currentView!==nextView) {
    window.scrollTo(0,0);
    const heading=$(isAbout?'about-title':isPreview?'demo-page-title':'hero-title');
    if(heading && typeof heading.focus==='function'){
      heading.tabIndex=-1;
      heading.focus({preventScroll:true});
    }
  } else if(!hash || hash==='#home')window.scrollTo(0,0);
  currentView=nextView;
  if(entersHomeTop)homeEntrance.play();
  else if(isAbout)pageEntrances.about.play();
  else if(isPreview)pageEntrances.preview.play();
  if(hash==='#workflow' && window.requestAnimationFrame){
    window.requestAnimationFrame(()=>window.requestAnimationFrame(()=>{
      if(currentView!=='home' || location.hash!==hash)return;
      const target=$('workflow');
      if(!target || typeof target.scrollIntoView!=='function')return;
      target.scrollIntoView({block:'start',behavior:'instant'});
      target.tabIndex=-1;
      target.focus({preventScroll:true});
    }));
  }
}
function initPublicNavigation() {
  if(!document.addEventListener)return;
  const video=$('demo-preview-video');
  document.addEventListener('click',event=>{
    const link=event.target.closest('.nav-cluster>a,.brand[href="#home"]');
    if(link && link.getAttribute('href')===location.hash) {
      event.preventDefault();window.scrollTo(0,0);
      pageEntrances[currentView]?.play();
    }
  });
  window.addEventListener('pagehide',()=>{if(video && typeof video.pause==='function')video.pause();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden && video && typeof video.pause==='function')video.pause();});
}
initPublicNavigation();
function openSourceNotes(trigger) {
  lastEvidenceButton=trigger;
  $('dialog-body').innerHTML=`<p>Manually reviewed November 18, 2026 for the prepared Cosmo example in this pitch. These sources cover the event window and eligibility.</p><div class="source-entry"><strong>Cosmo Hacks, official event website</strong><p>Organizer information on online format, beginner participation, theme, eligibility, and the event window.</p><a href="https://www.cosmohacks.com/" target="_blank" rel="noopener noreferrer">Official event website<span class="sr-only"> (opens in a new tab)</span></a></div><div class="source-entry"><strong>Cosmo Hacks, Devpost listing</strong><p>Official listing for event and submission details. The review did not establish a separate registration cutoff.</p><a href="https://cosmohacks.devpost.com/" target="_blank" rel="noopener noreferrer">Official Devpost listing<span class="sr-only"> (opens in a new tab)</span></a></div><div class="source-warning"><strong>Registration deadline unknown</strong><br>January 18 is the event and project submission end, not a verified registration cutoff. The May 10 date in the Check panel is explicitly sample UI data.</div>`;
  $('evidence-dialog').showModal();
}
function initSourceNotes() {
  if(!document.addEventListener)return;
  document.addEventListener('click',event=>{const trigger=event.target.closest('[data-source-notes]');if(trigger)openSourceNotes(trigger);});
  const dialog=$('evidence-dialog');
  $('close-dialog').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{if(lastEvidenceButton && lastEvidenceButton.isConnected && typeof lastEvidenceButton.focus==='function')lastEvidenceButton.focus();});
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom)dialog.close();
  });
}
initSourceNotes();
function initHomeEntrance() {
  ['home','preview','about'].forEach(view=>{
    pageEntrances[view].cancel=()=>clearEntering(view);
    pageEntrances[view].play=()=>{
      if(view==='preview'){
        const video=$('demo-preview-video');
        if(video && typeof video.pause==='function')video.pause();
      }
      markEntering(view);
    };
  });
}
initHomeEntrance();
window.addEventListener('hashchange',route);
route();

function initCapabilityDeck(deck,cards) {
  if(!deck || !cards.length)return;
  let active=0,gesture=null,suppressClick=false,lastHover=null,revealVersion=0;
  function select(index,focus=false) {
    const version=++revealVersion;
    active=(index+cards.length)%cards.length;
    deck.dataset.active=cards[active].dataset.capability;
    cards.forEach((card,i)=>{
      const selected=i===active;
      card.classList.toggle('is-active',selected);
      card.querySelector('.capability-toggle').setAttribute('aria-expanded',String(selected));
      card.querySelector('.capability-detail').inert=!selected;
    });
    if(focus)cards[active].querySelector('.capability-toggle').focus({preventScroll:true});
    if(window.matchMedia && deck.scrollTo && window.matchMedia('(max-width:720px)').matches){
      const selectedIndex=active;
      // Scroll only the lane after widths settle; never move the document.
      setTimeout(()=>{
        if(active!==selectedIndex || version!==revealVersion)return;
        const last=cards[cards.length-1];
        const end=Math.max(0,last.offsetLeft+last.offsetWidth+12-deck.clientWidth);
        deck.scrollTo({left:Math.min(end,Math.max(0,cards[active].offsetLeft-12)),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      },780);
    }
  }
  cards.forEach((card,index)=>{
    const button=card.querySelector('.capability-toggle');
    button.addEventListener('focus',()=>select(index));
    button.addEventListener('click',event=>{if(suppressClick){event.preventDefault();return;}select(index);});
    button.addEventListener('keydown',event=>{
      const offset={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
      if(offset || event.key==='Home' || event.key==='End'){
        event.preventDefault();select(event.key==='Home'?0:event.key==='End'?cards.length-1:active+offset,true);
      }
    });
  });
  deck.addEventListener('pointerdown',event=>{
    if(event.button!==0 || event.target.closest('[data-source-notes],a'))return;
    gesture={x:event.clientX,y:event.clientY,id:event.pointerId,index:active};suppressClick=false;
  });
  deck.addEventListener('pointermove',event=>{
    if(!gesture){
      // Reflow beneath a stationary pointer must not chase another card.
      const moved=!lastHover || Math.hypot(event.clientX-lastHover.x,event.clientY-lastHover.y)>3;
      if(event.pointerType!=='touch' && moved && !deck.contains(document.activeElement)){
        lastHover={x:event.clientX,y:event.clientY};
        const card=event.target.closest('[data-capability]');
        const index=cards.indexOf(card);if(index>=0 && index!==active)select(index);
      }
      return;
    }
    if(event.pointerId!==gesture.id)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    if(!gesture.drag && Math.abs(dy)>Math.abs(dx)+8){gesture=null;return;}
    if(Math.abs(dx)>24 && Math.abs(dx)>Math.abs(dy)*1.3){
      gesture.drag=true;suppressClick=true;deck.classList.add('is-dragging');
      deck.setPointerCapture?.(event.pointerId);
      select(gesture.index+(dx<0?1:-1));
    }
  });
  function release(){gesture=null;deck.classList.remove('is-dragging');setTimeout(()=>{suppressClick=false;},0);}
  deck.addEventListener('pointerup',release);deck.addEventListener('pointercancel',release);
  deck.addEventListener('pointerleave',()=>{lastHover=null;});
  select(0);
}

function initLandingStory() {
  if (!window.matchMedia || !window.requestAnimationFrame) return;
  const landing = $('landing');
  const pair = document.querySelector('.capability-pair');
  const panels = [...document.querySelectorAll('[data-capability]')];
  initCapabilityDeck(pair,panels);
  window.addEventListener('hashchange', () => {
    if (location.hash==='#home' || location.hash==='#workflow' || !location.hash) return;
    if (!landing || landing.hidden) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target && typeof target.scrollIntoView==='function') window.requestAnimationFrame(() => target.scrollIntoView({block:'start'}));
  });
}
initLandingStory();
initStablePanelFrames();
function initViewportEdges() {
  if (!window.requestAnimationFrame) return;
  let pending=false;
  let last='';
  const landing=$('landing');
  const lenses=$('home-edge-lenses');
  if(!lenses || typeof lenses.querySelector!=='function')return;
  const top=lenses.querySelector('.viewport-edge-top');
  const bottom=lenses.querySelector('.viewport-edge-bottom');
  if(!top || !bottom || !landing)return;
  function update() {
    pending=false;
    const hide=Boolean(landing.hidden);
    if(lenses.hidden!==hide)lenses.hidden=hide;
    const scrolling=document.scrollingElement || document.documentElement;
    if(!scrolling)return;
    const maxScroll=Math.max(0,scrolling.scrollHeight-scrolling.clientHeight);
    const remaining=Math.max(0,maxScroll-Math.max(0,window.scrollY||0));
    const fadeDistance=window.innerWidth<=720?120:160;
    const progress=hide || maxScroll<=1?0:Math.max(0,Math.min(1,(remaining-1)/(fadeDistance-1)));
    const strength=progress*progress*(3-2*progress);
    const target=document.activeElement;
    const protect=target && target.matches && target.matches('a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible');
    const rect=protect && typeof target.getBoundingClientRect==='function'?target.getBoundingClientRect():null;
    const topBox=top.getBoundingClientRect();
    const bottomBox=bottom.getBoundingClientRect();
    const signature=[
      hide?1:0,
      strength.toFixed(4),
      rect?Math.round(rect.left)+','+Math.round(rect.top)+','+Math.round(rect.width)+','+Math.round(rect.height):'',
      Math.round(topBox.top),
      Math.round(bottomBox.top)
    ].join('|');
    if(signature===last)return;
    last=signature;
    lenses.style.setProperty('--home-edge-strength',String(strength));
    for(const lens of [[top,topBox],[bottom,bottomBox]]) {
      const box=lens[1];
      lens[0].style.setProperty('--focus-x',rect?(rect.left+rect.width/2)+'px':'-10000px');
      lens[0].style.setProperty('--focus-y',rect?(rect.top+rect.height/2-box.top)+'px':'-10000px');
      lens[0].style.setProperty('--focus-rx',rect?(rect.width/2+22)+'px':'0px');
      lens[0].style.setProperty('--focus-ry',rect?(rect.height/2+16)+'px':'0px');
    }
  }
  function schedule(){if(pending)return;pending=true;window.requestAnimationFrame(update);}
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('hashchange',schedule);
  window.addEventListener('pageshow',schedule);
  window.addEventListener('load',schedule);
  if(document.addEventListener){
    document.addEventListener('focusin',schedule);
    document.addEventListener('focusout',schedule);
  }
  schedule();
}
initViewportEdges();

function initResultPanels() {
  const group=document.querySelector('.result-panels');
  const panels=[...document.querySelectorAll('[data-result]')];
  if(!group || !panels.length || typeof group.addEventListener!=='function') return;
  let hovered=null, focused=null, pinned=null, inputMode=null;
  group.addEventListener('pointerdown',event=>{inputMode=event.pointerType;});
  function paint() {
    const active=focused || hovered || pinned;
    panels.forEach(panel=>{
      panel.classList.toggle('is-emphasized',panel===active);
      panel.classList.toggle('is-softened',Boolean(active && panel!==active));
      panel.querySelector('.result-select').setAttribute('aria-pressed',String(panel===pinned));
    });
  }
  function reset() {hovered=null;focused=null;pinned=null;paint();}
  panels.forEach(panel=>{
    panel.addEventListener('pointerenter',event=>{
      if(event.pointerType==='touch')return;
      hovered=panel;paint();
    });
    panel.addEventListener('pointerleave',event=>{
      if(event.pointerType==='touch')return;
      hovered=null;if(inputMode!=='touch')pinned=null;paint();
    });
    panel.addEventListener('focusin',()=>{
      if(panel.matches(':focus-within') && panel.querySelector(':focus-visible'))focused=panel;
      paint();
    });
    panel.addEventListener('focusout',event=>{
      if(!panel.contains(event.relatedTarget)) {focused=null;if(inputMode!=='touch')pinned=null;paint();}
    });
    panel.querySelector('.result-select').addEventListener('click',event=>{
      if(event.detail===0)inputMode='keyboard';
      const deselect=pinned===panel;
      pinned=deselect?null:panel;
      if(deselect){hovered=null;focused=null;}
      paint();
    });
  });
  group.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();reset();}
  });
  if(document.addEventListener){
    document.addEventListener('pointerdown',event=>{
      if(!event.target.closest('[data-result]'))reset();
    });
  }
  paint();
}
initResultPanels();

function initAgentFlow() {
  const roles=[...document.querySelectorAll('[data-agent]')];
  if(!roles.length || !window.requestAnimationFrame) return;
  const figure=document.querySelector('.agent-flow');
  const topology=$('agent-topology');
  const paths=$('agent-paths');
  const play=$('flow-play');
  if(!figure || !topology || !paths || !play)return;
  const phases=['trigger','master','managers','scouts','extractors','validators','readers','presentation','feed','memory'];
  const labels=['Run triggers','Master, profile and memory','Four search managers, in parallel','Shared scout fleet','Extractor fleet','Validators, keep or reject','Application readers, kept results','Presentation, rank and explain','Student feed, save, like, dislike','Memory, then the next run'];
  const links=[['trigger','master'],...['manager1','manager2','manager3','manager4'].map(id=>['master',id]),...['manager1','manager2','manager3','manager4'].map(id=>[id,'scouts']),['scouts','extractors'],['extractors','validators'],['validators','readers'],['readers','presentation'],['presentation','feed'],['feed','memory'],['memory','master']];
  let phase=0, timer=null, userPaused=false, inView=true;
  let selectedId=null;
  const flowStorageKey='bearrok-flow-motion';
  try {userPaused=window.localStorage.getItem(flowStorageKey)==='off';} catch {}
  const reduceMotion=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduceMotion)userPaused=true;
  else if(figure.classList && typeof figure.classList.add==='function')figure.classList.add('is-motion-enabled');
  const stepDuration=()=>['scouts','extractors'].includes(phases[phase])?2200:1100;
  const descriptions={
    trigger:'A profile change, feedback, a schedule, or a request starts a run.',
    master:'Reads the student’s profile and memory, then assigns four search slots.',
    manager1:'Plans one category slice while the other three managers work in parallel.',
    manager2:'Plans another category slice, independently of the other managers.',
    manager3:'Plans a third category slice and sends jobs to the shared worker queue.',
    manager4:'Plans the fourth category slice. All four slots follow the student’s interests.',
    scouts:'Discover candidate URLs through the shared worker queue.',
    extractors:'Read candidate pages and turn their details into structured records.',
    validators:'Check the candidates and decide which results to keep or reject.',
    readers:'Read application details for the results that passed validation.',
    presentation:'Rank the results and explain why each one fits the student.',
    feed:'Show the possibilities and collect saves, likes, and dislikes.',
    memory:'Keep feedback in the current process to guide the next run.'
  };
  const roleById=Object.fromEntries(roles.map(node=>[node.dataset.agent,node]));
  let drawPending=false;
  let lastPaths='';
  let lastBox='';
  function draw() {
    drawPending=false;
    const box=topology.getBoundingClientRect();
    const bounds=Object.fromEntries(roles.map(node=>{const r=node.getBoundingClientRect();return[node.dataset.agent,{x:r.left-box.left,y:r.top-box.top,w:r.width,h:r.height}];}));
    const markup=links.map(([from,to])=>{
      const a=bounds[from],b=bounds[to];let d;
      if(from==='memory') {
        const x=box.width-5;d=`M${a.x+a.w} ${a.y+a.h/2}H${x}V${b.y+b.h/2}H${b.x+b.w}`;
      } else if(Math.abs(a.y-b.y)<10) {
        d=`M${a.x+a.w} ${a.y+a.h/2}H${b.x}`;
      } else {
        const sx=a.x+a.w/2,sy=a.y+a.h,tx=b.x+b.w/2,ty=b.y,mid=sy+(ty-sy)/2;
        d=`M${sx} ${sy}V${mid}H${tx}V${ty}`;
      }
      const phaseFrom=roleById[from].dataset.phase;
      return `<path class="agent-wire" marker-end="url(#agent-arrow)" data-from="${from}" data-to="${to}" d="${d}"/><path class="agent-pulse" pathLength="100" data-departure="${phaseFrom}" d="${d}"/>`;
    }).join('');
    if(markup!==lastPaths){lastPaths=markup;paths.innerHTML=markup;}
    paint();
  }
  function scheduleDraw(){if(drawPending)return;drawPending=true;window.requestAnimationFrame(draw);}
  function paint() {
    figure.style.setProperty('--flow-step',stepDuration()+'ms');
    figure.classList.toggle('is-paused',userPaused || document.hidden || !inView);
    roles.forEach(role=>{
      const selected=role.dataset.agent===selectedId;
      role.classList.toggle('is-selected',selected);
      role.classList.toggle('is-current',!selectedId && role.dataset.phase===phases[phase]);
      role.setAttribute('aria-pressed',String(selected));
      const description=role.querySelector('.agent-description');
      description.textContent=descriptions[role.dataset.agent];
      description.hidden=!selected;
    });
    const managerSelected=selectedId && selectedId.startsWith('manager');
    $('agent-manager-detail').hidden=!managerSelected;
    $('agent-manager-detail').textContent=managerSelected?descriptions[selectedId]:'';
    topology.querySelectorAll('.agent-wire').forEach(path=>{
      path.classList.toggle('is-current-phase',!selectedId && roleById[path.dataset.from].dataset.phase===phases[phase]);
      path.classList.toggle('is-connected',Boolean(selectedId && (path.dataset.from===selectedId || path.dataset.to===selectedId)));
    });
    topology.querySelectorAll('.agent-pulse').forEach(path=>{
      path.classList.toggle('is-current',!selectedId && path.dataset.departure===phases[phase]);
    });
    $('flow-phase').textContent=selectedId
      ?'Selected: '+roleById[selectedId].querySelector('span').textContent.trim()
      :labels[phase];
    play.textContent=userPaused?'Play the flow':'Pause the flow';
    play.disabled=false;
    play.setAttribute('aria-label',userPaused?'Play the agent flow':'Pause the agent flow');
    play.setAttribute('aria-pressed',String(!userPaused));
  }
  function schedule() {
    clearTimeout(timer);paint();
    if(userPaused || document.hidden || !inView) return;
    timer=setTimeout(()=>{phase=phase===phases.length-1?1:phase+1;schedule();},stepDuration());
  }
  roles.forEach(role=>{
    role.addEventListener('click',()=>{
      selectedId=role.dataset.agent;
      phase=phases.indexOf(role.dataset.phase);
      userPaused=true;
      try {window.localStorage.setItem(flowStorageKey,'off');} catch {}
      $('agent-selection-status').textContent='Selected '+role.querySelector('span').textContent.trim()+'. '+descriptions[selectedId]+' Flow paused.';
      schedule();
    });
  });
  play.addEventListener('click',()=>{
    userPaused=!userPaused;
    try {window.localStorage.setItem(flowStorageKey,userPaused?'off':'on');} catch {}
    if(!userPaused)selectedId=null;
    $('agent-selection-status').textContent=userPaused?'Flow paused.':'Flow playing.';
    schedule();
  });
  if(document.addEventListener)document.addEventListener('visibilitychange',schedule);
  window.addEventListener('hashchange',schedule);
  window.addEventListener('pagehide',()=>{clearTimeout(timer);});
  window.addEventListener('pageshow',schedule);
  if(window.IntersectionObserver)new IntersectionObserver(entries=>{
    const next=entries[0].isIntersecting;
    if(next===inView)return;
    inView=next;
    schedule();
  },{threshold:.05}).observe(figure);
  if(window.ResizeObserver)new ResizeObserver(entries=>{
    const box=entries[0].contentRect;
    const next=Math.round(box.width)+'x'+Math.round(box.height);
    if(next===lastBox)return;
    lastBox=next;
    scheduleDraw();
  }).observe(topology);
  window.addEventListener('resize',scheduleDraw);
  draw();schedule();
}
initAgentFlow();

function initBackToTop() {
  const button=$('back-to-top');
  if(!button || !window.requestAnimationFrame || typeof button.addEventListener!=='function')return;
  let pending=false;
  function update(){pending=false;const hide=window.scrollY<320;if(button.hidden!==hide)button.hidden=hide;}
  function schedule(){if(!pending){pending=true;window.requestAnimationFrame(update);}}
  button.addEventListener('click',()=>{
    const reduce=window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({top:0,behavior:reduce?'instant':'smooth'});
    const target=$({home:'hero-title',about:'about-title',preview:'demo-page-title'}[currentView] || 'hero-title');
    if(target && typeof target.focus==='function'){
      target.tabIndex=-1;
      target.focus({preventScroll:true});
    }
    pageEntrances[currentView]?.play();
  });
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('hashchange',schedule);
  window.addEventListener('resize',schedule);
  schedule();
}
initBackToTop();

function initStablePanelFrames() {
  const groups=[...document.querySelectorAll('.result-panels')];
  if(!groups.length || !window.requestAnimationFrame)return;
  let pending=false;
  const widths=new WeakMap();
  function measure() {
    pending=false;
    for(const group of groups) {
      if(!group.parentElement || typeof group.getBoundingClientRect!=='function')continue;
      if(window.innerWidth<=720){
        if(group.style.minHeight)group.style.removeProperty('min-height');
        continue;
      }
      const width=group.getBoundingClientRect().width;
      if(!width)continue;
      const clone=group.cloneNode(true);
      clone.setAttribute('aria-hidden','true');clone.inert=true;
      clone.style.cssText='position:fixed!important;left:-20000px!important;top:0!important;width:'+width+'px!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;visibility:hidden!important;pointer-events:none!important;';
      const children=[...clone.children].filter(child=>child.matches('.capability,.result-panel'));
      clone.querySelectorAll('*').forEach(element=>{
        element.style.setProperty('transition','none','important');
        element.style.setProperty('animation','none','important');
        element.style.setProperty('transform','none','important');
      });
      group.parentElement.append(clone);
      let tallest=0;
      for(let active=-1;active<children.length;active++) {
        children.forEach((child,index)=>{
          child.classList.toggle('is-active',child.matches('.capability') && index===active);
          child.classList.toggle('is-emphasized',child.matches('.result-panel') && index===active);
          child.classList.remove('is-softened');
        });
        tallest=Math.max(tallest,clone.getBoundingClientRect().height);
      }
      clone.remove();
      const next=Math.ceil(tallest+2)+'px';
      if(group.style.minHeight!==next)group.style.minHeight=next;
    }
  }
  function schedule(){if(pending)return;pending=true;window.requestAnimationFrame(measure);}
  window.addEventListener('resize',schedule);
  window.addEventListener('hashchange',schedule);
  if(document.fonts && document.fonts.ready)document.fonts.ready.then(schedule);
  if(window.ResizeObserver){
    const observer=new ResizeObserver(entries=>{
      for(const entry of entries){
        const width=Math.round(entry.contentRect.width);
        if(widths.get(entry.target)===width)continue;
        widths.set(entry.target,width);
        schedule();
      }
    });
    groups.forEach(group=>observer.observe(group));
  }
  schedule();
}
