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

  const switchSound = new Audio('assets/switch-click.wav');
  switchSound.volume = 0.38;
  switchSound.preservesPitch = false;
  switchSound.preload = 'auto';

  lightingButtons.forEach(button => button.addEventListener('click', () => {
    const selectedMode = button.dataset.lighting;
    if (selectedMode === mode) return;
    mode = selectedMode;
    sessionStorageSet('rezki-lighting', mode);
    syncLighting();
    switchSound.playbackRate = mode === 'night' ? 0.92 : 1.04;
    switchSound.currentTime = 0;
    switchSound.play().catch(() => {});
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
    fade.finished.finally(()=>old.remove());
  }
  // ---- lazy loading ----
  const loadNear = k => {
    clearTimeout(preloadTimer);
    preloadTimer = setTimeout(() => {
      const photo = slots[k].querySelector('img.bleed[data-day]');
      if (!photo || navigator.connection?.saveData) return;
      alternate = new Image();
      alternate.fetchPriority = 'low';
      alternate.src = photo.dataset[mode === 'day' ? 'night' : 'day'];
    }, 450);
    for (let j = k - 1; j <= k + 2; j++) {
      const s = slots[j];
      if (!s) continue;
      s.querySelectorAll('img[data-day][data-night]').forEach(img => {
        const url = img.dataset[mode];
        img.removeAttribute('data-src');
        displayImage(img, url, j === k);
      });
      if (s.dataset.ready) continue;
      s.dataset.ready = '1';
      s.querySelectorAll('[data-srcset]').forEach(el => { el.srcset = el.dataset.srcset; el.removeAttribute('data-srcset'); });
      s.querySelectorAll('[data-src]').forEach(el => { el.src = el.dataset.src; el.removeAttribute('data-src'); });
      s.querySelectorAll('[data-bg]').forEach(el => { el.style.cssText += ';' + el.dataset.bg; el.removeAttribute('data-bg'); });
    }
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
    const st = document.documentElement.style;
    st.setProperty('--W', W + 'px'); st.setProperty('--H', H + 'px');
    st.setProperty('--s', Math.min(W / 1600, (H - 54) / 900));
    place();
    if (portrait && !sessionStorageGet('hinted')) { hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 3800); sessionStorageSet('hinted'); }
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
    const focused = document.activeElement;
    const leavingSlide = slots[i].contains(focused);
    i = Math.max(0, Math.min(slots.length - 1, k));
    slots.forEach((slot, index) => { slot.inert = index !== i; });
    const destination = slots[i].firstElementChild;
    if (oldIndex !== i) slots[oldIndex].querySelector('.plate.large .magnify')?.click();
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
      if (e.button > 0 || zoomed() || e.target.closest('.ctrl, .lighting')) return;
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
    const link = e.target.closest('a[href^="#"]');
    if (dragging) {
      if (dx < -W * .16 || v < -.45) go(i + 1); else if (dx > W * .16 || v > .45) go(i - 1); else go(i);
    } else if (e.pointerType === 'touch' && link && !zoomed() &&
               Math.abs(dx) < 8 && Math.abs(across(e) - start.y) < 8 &&
               performance.now() - start.t < 500) {
      const destination = indexOfSlide(link.hash.slice(1));
      if (destination >= 0) go(destination);
    }
    start = null;
  };
  deck.addEventListener('pointerup', end);
  deck.addEventListener('pointercancel', e => { if (start) { start = null; go(i); } });
  // swallow the click that ends a drag (e.g. on a contents link)
  deck.addEventListener('click', e => {
    if (!dragging) return;
    dragging = false;
    if (e.target.closest('.ctrl, .lighting')) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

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
