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
    lightingButtons.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.lighting === mode));
    });
    loadNear(i);
  }

  const switchSound = new Audio('assets/switch-click.wav');
  switchSound.preload = 'auto';

  lightingButtons.forEach(button => button.addEventListener('click', () => {
    const selectedMode = button.dataset.lighting;
    if (selectedMode === mode) return;
    mode = selectedMode;
    sessionStorageSet('rezki-lighting', mode);
    syncLighting();
    switchSound.currentTime = 0;
    switchSound.play().catch(() => {});
  }));

  // ---- lazy loading ----
  const loadNear = k => {
    for (let j = k - 1; j <= k + 2; j++) {
      const s = slots[j];
      if (!s) continue;
      s.querySelectorAll('img[data-day][data-night]').forEach(img => {
        const url = img.dataset[mode];
        img.removeAttribute('data-src');
        if (img.getAttribute('src') !== url) img.setAttribute('src', url);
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
    portrait = coarse.matches && vh > vw;
    W = portrait ? vh : vw; H = portrait ? vw : vh;
    deck.classList.toggle('is-portrait', portrait);
    const st = document.documentElement.style;
    st.setProperty('--W', W + 'px'); st.setProperty('--H', H + 'px');
    st.setProperty('--s', Math.min(W / 1600, H / 900));
    place();
    if (portrait && !sessionStorageGet('hinted')) { hint.classList.add('show'); setTimeout(() => hint.classList.remove('show'), 3800); sessionStorageSet('hinted'); }
  };
  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
  function sessionStorageSet(k, value = '1') { try { sessionStorage.setItem(k, value); } catch {} }

  const indexOfSlide = id => slots.findIndex(slot => slot.firstElementChild.id === id);

  const go = (k, animate = true) => {
    const focused = document.activeElement;
    const leavingSlide = slots[i].contains(focused);
    i = Math.max(0, Math.min(slots.length - 1, k));
    slots.forEach((slot, index) => { slot.inert = index !== i; });
    place(0, animate); loadNear(i);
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
    if (zoomed() || e.ctrlKey) return;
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
  track.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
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

  // ---- controls fade when idle ----
  let idle;
  const wake = () => { ctrl.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => ctrl.classList.add('idle'), 2600); };
  ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, wake, { passive: true, capture: true }));

  addEventListener('hashchange', () => go(indexOfSlide(location.hash.slice(1))));
  addEventListener('resize', layout);
  screen.orientation?.addEventListener?.('change', () => setTimeout(layout, 60));
  layout();
  go(indexOfSlide(location.hash.slice(1)), false);
  syncLighting();
  lighting.hidden = false;
  wake();
  if (reduced.matches) track.style.transitionDuration = '0s';
})();
