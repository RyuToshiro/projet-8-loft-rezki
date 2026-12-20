// Swipe deck for phones and desktop.
// - Each 1600x900 page is scaled to fit the stage.
// - On a phone held upright the stage is rotated 90deg, so slides always show in landscape
//   (turn the phone to read; when the browser itself turns, the stage un-rotates).
// - Custom swipe that follows the finger, in both orientations; pinch-zoom stays available.
// - Lazy loading of images near the current slide (including matched day and night views).
(() => {
  const deck = document.getElementById('deck');
  const track = document.getElementById('track');
  if (!deck || !track || matchMedia('print').matches) return;
  deck.addEventListener('scroll', () => { deck.scrollLeft = deck.scrollTop = 0; });
  const slots = [...track.querySelectorAll('.slot')];
  const count = document.getElementById('count');
  const ctrl = deck.querySelector('.ctrl');
  const hint = document.getElementById('hint');
  const previous = document.getElementById('prev');
  const next = document.getElementById('next');
  const coarse = matchMedia('(pointer: coarse)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pad = n => String(n).padStart(2, '0');
  let i = 0, W = innerWidth, H = innerHeight, portrait = false;
  const lighting = deck.querySelector('.lighting');
  const lightingButtons = [...lighting.querySelectorAll('button[data-lighting]')];
  let mode = sessionStorageGet('rezki-lighting') === 'night' ? 'night' : 'day';

  function syncLighting() {
    lighting.dataset.mode = mode;
    lightingButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.lighting === mode));
    });
    loadNear(i);
  }

  // Build a short mechanical snap locally. No network or media seek on taps.
  let audioContext, snap;
  const fallback = new Audio('assets/switch-click.wav?v=2');
  fallback.preload = 'auto';
  fallback.preservesPitch = false;
  function prepareSound() {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audioContext ??= new Context({ latencyHint: 'interactive' });
      if (audioContext.state !== 'running') audioContext.resume().catch(() => {});
      if (snap) return;
      const rate = audioContext.sampleRate;
      snap = audioContext.createBuffer(1, Math.ceil(rate * .086), rate);
      const samples = snap.getChannelData(0);
      // Spring release, then the lower stop of the rocker.
      for (const [delay, pitch, level] of [[0, 1480, .25], [.014, 710, .43]]) {
        let noise = 0;
        const start = Math.round(delay * rate);
        for (let n = start; n < samples.length; n++) {
          const t = (n - start) / rate;
          const phase = 2 * Math.PI * pitch * t;
          noise = .55 * noise + .45 * (Math.random() * 2 - 1);
          samples[n] += level * Math.min(1, t * 8000) * (
            noise * 1.35 * Math.exp(-t * 510) +
            .52 * Math.sin(phase) * Math.exp(-t * 190) +
            .24 * Math.sin(phase * 2.37) * Math.exp(-t * 335) +
            .3 * Math.sin(phase * .48) * Math.exp(-t * 105));
        }
      }
    } catch { /* Silent switching remains available. */ }
  }
  lighting.addEventListener('pointerdown', prepareSound, {passive:true});
  function playSwitch() {
    prepareSound();
    const speed = mode === 'night' ? .93 : 1.08;
    try {
      if (snap && audioContext.state !== 'closed') {
        const hit = audioContext.createBufferSource();
        hit.buffer = snap;
        hit.playbackRate.value = speed;
        hit.connect(audioContext.destination);
        hit.start();
        return;
      }
      fallback.playbackRate = speed;
      fallback.currentTime = 0;
      fallback.play().catch(() => {});
    } catch { /* Audio restrictions must never block a visual change. */ }
  }
  lightingButtons.forEach(button => button.addEventListener('click', () => {
    const selectedMode = button.dataset.lighting;
    if (selectedMode === mode) return;
    mode = selectedMode;
    playSwitch();
    sessionStorageSet('rezki-lighting', mode);
    syncLighting();
  }));

  let alternate;
  let preloadTimer;
  const requested = new WeakMap();
  async function displayImage(img, url, active) {
    requested.set(img, url);
    if (img.getAttribute('src') === url) return;
    if (!active || !img.naturalWidth || reduced.matches) {
      img.src = url;
      return;
    }
    const incoming = alternate?.getAttribute('src') === url ? alternate : new Image();
    if (!incoming.src) incoming.src = url;
    try { await incoming.decode(); } catch { return; }
    if (requested.get(img) !== url) return;
    const parent = img.parentElement;
    parent.querySelector('.outgoing')?.remove();
    const old = new Image();
    old.src = img.src;
    old.alt = '';
    old.className = 'outgoing';
    img.after(old);
    img.src = url;
    const fade = old.animate([{opacity:1},{opacity:0}], {duration:460,easing:'ease-in-out'});
    fade.finished.then(()=>old.remove(),()=>old.remove());
  }
  // ---- lazy loading ----
  const touch = coarse.matches || navigator.maxTouchPoints > 0;

  const mobileImages = touch && Math.max(innerWidth,innerHeight) * devicePixelRatio <= 2560;
  const source = url => mobileImages ? url.replace(/^assets\/(day|night)\//,'assets/mobile/$1/') : url;
  const photoSource = (img, lighting) => deck.classList.contains('immersive') && img.matches('.bleed') ? img.dataset[lighting] : source(img.dataset[lighting]);
  function prepare(j, active) {
    const slot = slots[j];
    if (!slot) return;
    slot.querySelectorAll('img[data-day][data-night]').forEach(img => {
      img.fetchPriority = active ? 'high' : 'low';
      img.removeAttribute('data-src');
      displayImage(img, photoSource(img,mode), active);
    });
    if (slot.dataset.ready) return;
    slot.dataset.ready = '1';
    slot.querySelectorAll('[data-srcset]').forEach(el => el.srcset = el.dataset.srcset);
    slot.querySelectorAll('[data-src]').forEach(el => el.src = el.dataset.src);
    slot.querySelectorAll('[data-bg]').forEach(el => el.style.cssText += ';' + el.dataset.bg);
  }
  const loadNear = k => {
    clearTimeout(preloadTimer);
    prepare(k,true);
    window.dispatchEvent(new CustomEvent('rezki-slide',{detail:slots[k].firstElementChild.id}));
    if (navigator.connection?.saveData) return;
    preloadTimer = setTimeout(async () => {
      const photo = slots[k].querySelector('img.bleed[data-day]');
      if (photo) await photo.decode().catch(()=>{});
      if (k !== i) return;
      prepare(k+1,false);
      if (k > 1) prepare(k-1,false);
      if (photo) {
        alternate = new Image();
        alternate.fetchPriority = 'low';
        alternate.src = photoSource(photo,mode === 'day' ? 'night' : 'day');
      }
    },k===0 ? 1250 : 240);
  };
  const fit = document.getElementById('fit-photo');

  fit.onclick = () => {
    const full = deck.classList.toggle('fit-photo');
    fit.setAttribute('aria-pressed',String(full));
    fit.textContent = full ? 'Remplir' : 'Vue entière';
  };
  // ---- layout ----
  const place = (offset = 0, animate = false) => {
    track.classList.toggle('is-animating', animate);
    track.style.transform = `translate3d(${-i * W + offset}px,0,0)`;
  };
  const layout = () => {
    const vw = innerWidth, vh = innerHeight;
    portrait = (coarse.matches || navigator.maxTouchPoints > 0 || vw <= 600) && vh > vw;
    W = portrait ? vh : vw; H = portrait ? vw : vh;
    deck.classList.toggle('is-portrait', portrait);
    deck.classList.toggle('phone', H <= 600 || W <= 850);
    const st = document.documentElement.style;
    st.setProperty('--viewport-height', vh + 'px');
    st.setProperty('--W', W + 'px'); st.setProperty('--H', H + 'px');
    const scale = Math.min(W / 1600, (H - 54) / 900);
    st.setProperty('--s', scale);
    st.setProperty('--bar', 54 / scale + 'px');
    place();
    if (portrait && i===0 && !location.hash && !sessionStorageGet('hinted')) { hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 3800); sessionStorageSet('hinted'); }
  };
  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
  function sessionStorageSet(k, value = '1') { try { sessionStorage.setItem(k, value); } catch {} }

  const indexOfSlide = id => slots.findIndex(slot => slot.firstElementChild.id === id.split("/")[0]);

  const jump = document.getElementById('jump');
  const sections = {projet:'Accueil',sommaire:'Sommaire',esprit:'Le projet',entree:'Entrée',sejour:'Séjour',kitchenette:'Kitchenette',chambre:'Chambre','salle-deau':'Salle d’eau',cour:'Cour',matieres:'Matières',mobilier:'Mobilier',plans:'Plans 2D',fin:'Merci',cotes:'Cotes'};
  for (const [id,name] of Object.entries(sections)) jump.add(new Option(name,id));
  let room = 'entree';
  const angles = {};
  jump.onchange = () => go(indexOfSlide(jump.value));
  jump.onkeydown = event => event.stopPropagation();
  function syncMenu(page) {
    const id = page.id;
    const measures = id.startsWith('cotes');
    const view = page.matches('.heroP,.viewP');
    if (view) {
      room = slots.slice(0,i+1).reverse().find(slot=>slot.querySelector('.heroP')).firstElementChild.id;
      angles[room] = id;
    }
    if (measures) room = id === 'cotes' ? 'entree' : id.slice(6);
    jump.value = view ? room : measures ? 'cotes' : id.startsWith('plan-') ? 'plans' : id;
    document.getElementById('views').href = '#' + (angles[room] || room);
    document.getElementById('dims').href = room === 'entree' ? '#cotes' : '#cotes-' + room;
    ctrl.querySelectorAll('a').forEach(link=>link.toggleAttribute('data-active',link.id==='views'?view:link.id==='dims'?measures:link.hash==='#'+jump.value));
  }
  const go = (k, animate = true) => {
    const oldIndex = i;
    if (k !== i) hint.classList.remove('show');
    const focused = document.activeElement;
    const leavingSlide = slots[i].contains(focused);
    i = Math.max(0, Math.min(slots.length - 1, k));
    slots.forEach((slot, index) => {
      if (slot.inert !== (index !== i)) slot.inert = index !== i;
      slot.classList.toggle('near', Math.abs(index-i)<=1);
      if (touch && Math.abs(index-i)>2 && slot.dataset.ready) {
        slot.querySelectorAll('img[data-day]').forEach(img=>{
          requested.delete(img);
          img.removeAttribute('src');
        });
        slot.querySelector('.sheet')?.replaceChildren();
        delete slot.dataset.ready;
      }
    });
    const destination = slots[i].firstElementChild;
    if (oldIndex !== i) slots[oldIndex].querySelector('.plate.large .magnify')?.click();
    const gallery = destination.matches('.heroP,.viewP');
    deck.classList.toggle('gallery',gallery);
    fit.hidden = !gallery;
    if (!gallery) deck.classList.remove('immersive');

    syncMenu(destination);
    if (!reduced.matches && animate && Math.abs(oldIndex - i) > 1) {
      destination.animate([{opacity:0.2},{opacity:1}], {duration:320,easing:'ease-out'});
    }
    if (animate && destination.id !== location.hash.slice(1).split('/')[0]) history.replaceState(null, '', '#' + destination.id);
    place(0, animate && Math.abs(oldIndex - i) < 2);
    loadNear(i);
    lighting.hidden = !slots[i].querySelector('img[data-day]');
    if (leavingSlide && !slots[i].contains(focused)) {
      slots[i].firstElementChild.focus({ preventScroll: true });
    }
    previous.disabled = i === 0;
    next.disabled = i === slots.length - 1;
    count.textContent = pad(i + 1) + ' / ' + pad(slots.length);
  };

  // ---- swipe (pointer events; local axis follows the rotation) ----
  let start = null, dragging = false;
  const local = e => portrait ? e.clientY : e.clientX;   // rotated 90deg: content x runs down the screen
  const across = e => portrait ? e.clientX : e.clientY;
  const zoomed = () => window.visualViewport && visualViewport.scale > 1.02;
  deck.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { start = null; go(i); return; }
    if (e.target.closest('.sheet aside')) return;
      if (e.button > 0 || zoomed() || e.target.closest('.ctrl, .lighting, #fit-photo')) return;
    start = { x: local(e), y: across(e), t: performance.now(), id: e.pointerId };
    dragging = false;
  });
  deck.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = local(e) - start.x, dy = across(e) - start.y;
    if (!dragging) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      dragging = true; deck.setPointerCapture(e.pointerId);
    }
    const edge = (i === 0 && dx > 0) || (i === slots.length - 1 && dx < 0);
    place(edge ? dx * .3 : dx);
  });
  const end = e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = local(e) - start.x, v = dx / Math.max(1, performance.now() - start.t);
    if (dragging) {
      if (dx < -W * .16 || v < -.45) go(i + 1); else if (dx > W * .16 || v > .45) go(i - 1); else go(i);
    }
    start = null;
  };
  deck.addEventListener('pointerup', end);
  deck.addEventListener('pointercancel', e => { if (start) { start = null; go(i); } });
  // swallow the click that ends a drag (e.g. on a contents link)
  deck.addEventListener('click', e => {
    if (!dragging) return;
    dragging = false;
    if (e.target.closest('.ctrl, .lighting, #fit-photo')) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  deck.addEventListener('click', e => {
    if (!deck.classList.contains('gallery') || !e.target.closest('.heroP,.viewP') || zoomed()) return;
    if (deck.classList.toggle('immersive')) prepare(i,true);
  });
  // pinch-zoom: let the browser pan freely while zoomed in
  window.visualViewport?.addEventListener('resize', () => deck.classList.toggle('is-zoomed', zoomed()));

  // ---- wheel / trackpad ----
  let wheelLock = 0;
  deck.addEventListener('wheel', e => {
    if (zoomed() || e.ctrlKey || e.target.closest('.sheet aside,select')) return;
    e.preventDefault();
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(d) < 12 || performance.now() < wheelLock) return;
    wheelLock = performance.now() + 650; go(i + (d > 0 ? 1 : -1));
  }, { passive: false });

  // ---- keys, buttons, contents links ----
  addEventListener('keydown', e => {
    if (e.key === 'Escape') deck.classList.remove('immersive');
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && e.target.closest?.('a, button')) return;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(i + 1); }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); go(i - 1); }
    if (e.key === 'Home') go(0);
    if (e.key === 'End') go(slots.length - 1);
  });
  previous.onclick = () => go(i - 1);
  next.onclick = () => go(i + 1);
  document.getElementById('toc').onclick = () => go(indexOfSlide('sommaire'));
  deck.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const destination = indexOfSlide(a.hash.slice(1));
    if (destination < 0) return;
    e.preventDefault(); go(destination);
  }));

  // ---- fullscreen + landscape lock (Android Chrome, desktop; iPhone Safari has no element fullscreen) ----
  const fsBtn = document.getElementById('fs');
  const root = document.documentElement;
  const fsOn = () => document.fullscreenElement || document.webkitFullscreenElement;
  if (document.fullscreenEnabled || document.webkitFullscreenEnabled) {
    fsBtn.hidden = false;
    fsBtn.onclick = async () => {
      try {
        if (fsOn()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
        await screen.orientation?.lock?.('landscape');
      } catch { /* lock refused on this device: the rotated stage still keeps slides in landscape */ }
    };
    const sync = () => fsBtn.setAttribute('aria-label', fsOn() ? 'Quitter le plein écran' : 'Plein écran');
    document.addEventListener('fullscreenchange', () => { sync(); setTimeout(layout, 80); });
    document.addEventListener('webkitfullscreenchange', sync);
  }

  addEventListener('hashchange', () => go(indexOfSlide(location.hash.slice(1))));
  addEventListener('resize', layout);
  screen.orientation?.addEventListener?.('change', () => setTimeout(layout, 60));
  layout();
  go(indexOfSlide(location.hash.slice(1)), false);
  syncLighting();
  if (!i && !reduced.matches) {
    const cover = document.querySelector('.cover__body');
    cover.animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:760,easing:'ease-out'});
  }
  lighting.hidden = !slots[i].querySelector('img[data-day]');

  if (reduced.matches) track.style.transitionDuration = '0s';
})();
