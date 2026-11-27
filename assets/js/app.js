/* Aurelia Fine Jewels — scroll film engine + interactions. No build step.
   Edit CHAPTERS (the making film) and PRODUCTS (collection) below. */
(() => {
'use strict';

/* ================= CONTENT ================= */
const CHAPTERS = [
  { name:'Gold',    t:'Molten into <em>lace</em>',          d:'A bar of pure bullion is alloyed to 22K and drawn into wire finer than thread, then woven by hand into filigree over forty hours.', c:['22K · 916','40 hrs by hand','Jaipur karigars'], gauge:{ l:'Melting point', v:1064, u:'°C' } },
  { name:'Setting', t:'Set with <em>light</em>',            d:'Uncut polki diamonds are pressed into 24K kundan foil, then emerald drops and freshwater pearls are strung one at a time.', c:['Uncut polki','Kundan foil','Emerald drops'], gauge:{ l:'Stones set by hand', v:186, u:'' } },
  { name:'Adorn',   t:'Made to be <em>worn</em>',           d:'Balanced for weight and shaped to the collarbone, the choker is fitted with matching temple jhumkas from the same gold.', c:['Bridal fit','Matched pair'] },
  { name:'Keepsake',t:'A home for <em>heirlooms</em>',      d:'Every piece rests in a silk-lined velvet case, with its BIS hallmark certificate and the karigar’s signed card.', c:['Silk-lined case','Hallmark certificate'] },
  { name:'Sealed',  t:'Sealed for <em>generations</em>',    d:'Ribboned, crested and insured to your door, with lifetime exchange at the full gold value.', c:['Insured delivery','Lifetime exchange'], gauge:{ l:'Gold value on exchange', v:100, u:'%' } }
];
const PRODUCTS = [
  { name:'Emerald Rani Haar',   desc:'Five strands, kundan, emerald drops.', price:485000, cat:'bridal',  img:'assets/img/p-haar.jpg' },
  { name:'Temple Jhumkas',      desc:'22K bells with pearl fringe.',         price:128000, cat:'festive', img:'assets/img/p-jhumka.jpg' },
  { name:'Polki Emerald Ring',  desc:'Uncut diamonds around an emerald.',    price:215000, cat:'bridal',  img:'assets/img/p-ring.jpg' },
  { name:'Filigree Kada Stack', desc:'Five ruby-set bangles, hand-cut jaal.', price:340000, cat:'festive', img:'assets/img/p-bangles.jpg' }
];

/* ================= HELPERS ================= */
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const clamp = (v, a=0, b=1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const range = (p, a, b) => clamp((p - a) / (b - a));
const inr = n => Math.round(n).toLocaleString('en-IN');
const isMobile = () => innerWidth < 860;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasGSAP = typeof window.gsap !== 'undefined';
if (hasGSAP && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
const conn = navigator.connection || {};
const saveData = !!conn.saveData || /2g/.test(conn.effectiveType || '');

/* ================= SMOOTH SCROLL ================= */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true, wheelMultiplier: 0.9 });
  if (hasGSAP) { lenis.on('scroll', ScrollTrigger.update); gsap.ticker.add(t => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0); }
  else { const r = t => { lenis.raf(t); requestAnimationFrame(r); }; requestAnimationFrame(r); }
}
const scrollToY = y => lenis ? lenis.scrollTo(y, { duration: 1.6 }) : scrollTo({ top: y, behavior: 'smooth' });
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'); if (id.length < 2) return; const el = $(id); if (!el) return;
  e.preventDefault(); $('#mnav').classList.remove('open');
  lenis ? lenis.scrollTo(el, { duration: 1.8 }) : el.scrollIntoView({ behavior: 'smooth' });
}));

/* ================= IMAGE-SEQUENCE FILM =================
   Frames are WebP stills drawn on a <canvas>. No video decoding, so scrubbing is
   smooth both ways. Loading is coarse-to-fine (every 16th frame first, then 8th,
   4th, 2nd, 1st), so the film is scrubbable almost at once and sharpens as it
   fills in. Off-screen films wait until they are ~1.5 screens away (lazy).
   Frames near the playhead are pre-decoded so drawImage never blocks. */
class SeqFilm {
  constructor(sec, hooks = {}) {
    this.sec = sec; this.hooks = hooks;
    this.cv = $('canvas[data-seq]', sec); this.ctx = this.cv.getContext('2d', { alpha: false });
    this.count = +this.cv.dataset.count;
    this.base = this.cv.dataset.seq + (isMobile() ? 'm/' : 'd/');
    this.vh = +sec.dataset.vh || 220;
    sec.style.height = `calc(${this.vh}vh + 100vh)`;
    this.imgs = new Array(this.count); this.ok = new Uint8Array(this.count); this.dec = new Uint8Array(this.count);
    this.cur = 0; this.drawn = -1; this.p = 0; this.loaded = 0; this.started = false; this.visible = false;
    const order = [], seen = new Set();
    [16, 8, 4, 2, 1].forEach(s => { for (let i = 0; i < this.count; i += s) if (!seen.has(i)) { seen.add(i); order.push(i); } });
    if (!seen.has(this.count - 1)) order.splice(1, 0, this.count - 1);
    if (saveData) order.length = Math.ceil(this.count / 2); // lighter on data-saver
    this.order = order; this.q = 0;
    this.firstPass = Math.ceil(this.count / 16) + 1;
    this.ready = new Promise(r => this._res = r);
    this.resize(); addEventListener('resize', () => { this.resize(); this.drawn = -1; });
    if (this.cv.hasAttribute('data-eager')) this.start();
    else new IntersectionObserver((es, o) => es.forEach(e => { if (e.isIntersecting) { this.start(); o.disconnect(); } }), { rootMargin: '150% 0px' }).observe(sec);
  }
  start() {
    if (this.started) return; this.started = true;
    for (let k = 0; k < 6; k++) this.next();
  }
  next() {
    if (this.q >= this.order.length) return;
    const i = this.order[this.q++], im = new Image(); im.decoding = 'async';
    im.onload = () => { this.ok[i] = 1; this.loaded++; if (this.loaded >= this.firstPass) this._res();
      if (Math.abs(i - this.cur) < 20) this.drawn = -1; this.next(); };
    im.onerror = () => { this.loaded++; this.next(); };
    im.src = this.base + String(i + 1).padStart(3, '0') + '.webp'; this.imgs[i] = im;
  }
  resize() { const d = Math.min(devicePixelRatio || 1, 1.5); this.cv.width = Math.round(this.cv.clientWidth * d); this.cv.height = Math.round(this.cv.clientHeight * d); }
  nearest(f) { for (let o = 0; o < this.count; o++) { if (f - o >= 0 && this.ok[f - o]) return f - o; if (f + o < this.count && this.ok[f + o]) return f + o; } return -1; }
  prefetch(f) { // decode a small window ahead of / behind the playhead off the main thread
    for (let o = -4; o <= 8; o++) { const i = f + o; if (i < 0 || i >= this.count || !this.ok[i] || this.dec[i]) continue;
      this.dec[i] = 1; this.imgs[i].decode && this.imgs[i].decode().catch(() => {}); }
  }
  draw(f) {
    const i = this.nearest(f); if (i < 0 || i === this.drawn) return; const im = this.imgs[i];
    // data-shift: on desktop, slide the subject right so the chapter card never covers it
    const cw = this.cv.width, ch = this.cv.height, dx = isMobile() ? 0 : (+this.cv.dataset.shift || 0) * cw;
    const mf = isMobile() && this.cv.dataset.mfocus;
    if (mf) { // phones: fit the frame to the width and lift the subject into the gap between header and card
      const [fy, ty] = mf.split(',').map(Number), s = cw / im.naturalWidth, w = cw, h = im.naturalHeight * s;
      let y = ch * ty - h * fy; if (h >= ch) y = clamp(y, ch - h, 0);
      this.ctx.fillStyle = '#0b0405'; this.ctx.fillRect(0, 0, cw, ch);
      this.ctx.drawImage(im, 0, y, w, h);
      const g1 = this.ctx.createLinearGradient(0, y + h * .78, 0, y + h); g1.addColorStop(0, 'rgba(11,4,5,0)'); g1.addColorStop(1, '#0b0405');
      this.ctx.fillStyle = g1; this.ctx.fillRect(0, y + h * .78, cw, h * .22 + 2);
      if (y > 0) { const g0 = this.ctx.createLinearGradient(0, y, 0, y + h * .12); g0.addColorStop(0, '#0b0405'); g0.addColorStop(1, 'rgba(11,4,5,0)'); this.ctx.fillStyle = g0; this.ctx.fillRect(0, y - 1, cw, h * .12 + 1); }
      this.drawn = i; return;
    }
    const s = Math.max((cw + 2 * dx) / im.naturalWidth, ch / im.naturalHeight);
    const w = im.naturalWidth * s, h = im.naturalHeight * s;
    this.ctx.drawImage(im, (cw - w) / 2 + dx, (ch - h) / 2, w, h); this.drawn = i;
  }
  tick() {
    const r = this.sec.getBoundingClientRect(); const total = this.sec.offsetHeight - innerHeight;
    this.visible = r.bottom > -100 && r.top < innerHeight + 100; if (!this.visible) return;
    this.p = clamp(-r.top / total);
    const target = this.p * (this.count - 1);
    this.cur = Math.abs(target - this.cur) < 0.05 ? target : lerp(this.cur, target, 0.14);
    const f = Math.round(this.cur); this.prefetch(f); this.draw(f);
    this.hooks.onProgress && this.hooks.onProgress(this.p);
  }
}

/* ---------- HERO ---------- */
const hdr = $('#hdr');
const heroCopy = $('#heroCopy'), heroMid = $('#heroMid'), heroEnd = $('#heroEnd'), hint = $('#scrollHint'), heroMeter = $('#heroMeter');
const films = [];
const heroFilm = new SeqFilm($('#hero'), {
  onProgress(p) {
    const a = range(p, 0.02, 0.28);
    heroCopy.style.opacity = 1 - a;
    heroCopy.style.transform = `translate3d(0,${-a * 90}px,0) scale(${1 - a * 0.05})`;
    hint.style.opacity = 1 - range(p, 0, .06);
    const m = range(p, 0.36, 0.46) * (1 - range(p, 0.56, 0.66));
    heroMid.style.opacity = m;
    heroMid.style.transform = `translate(-50%,-50%) scale(${0.9 + range(p, 0.36, 0.66) * 0.2})`;
    heroMid.style.letterSpacing = `${(1 - m) * 0.06}em`;
    const e = range(p, 0.84, 0.96);
    heroEnd.style.opacity = e;
    heroEnd.style.transform = `translate(-50%,${(1 - e) * 30}px)`;
    heroMeter.style.width = (p * 100) + '%';
  }
});
films.push(heroFilm);

/* ---------- THE CRAFT ---------- */
const cr = { card: $('#crCard'), num: $('#crNum'), title: $('#crTitle'), text: $('#crText'), chips: $('#crChips'), roll: $('#crRoll'), rail: $('#crRail'), prog: $('#crProgress'), gauge: $('#crGauge'), gl: $('#crGaugeL'), gv: $('#crGaugeV'), gu: $('#crGaugeU') };
cr.rail.innerHTML = CHAPTERS.map((c, i) => `<button data-i="${i}" aria-label="Chapter ${i+1}: ${c.name}">${c.name}</button>`).join('');
cr.roll.innerHTML = CHAPTERS.map((_, i) => `<i>${String(i+1).padStart(2,'0')}</i>`).join('');
const craftSec = $('#craft'); let crIdx = -1, cardTimer;
function showChapter(i) {
  const c = CHAPTERS[i]; cr.card.classList.remove('on'); clearTimeout(cardTimer);
  cardTimer = setTimeout(() => {
    cr.num.textContent = `CHAPTER ${String(i+1).padStart(2,'0')} · ${c.name.toUpperCase()}`;
    cr.title.innerHTML = c.t; cr.text.textContent = c.d;
    cr.chips.innerHTML = c.c.map(x => `<span>${x}</span>`).join('');
    if (c.gauge) { cr.gl.textContent = c.gauge.l; cr.gu.textContent = c.gauge.u; }
    cr.card.classList.add('on');
  }, 280);
  $$('i', cr.roll).forEach(el => el.style.transform = `translateY(${-i * 100}%)`);
  $$('button', cr.rail).forEach((b, j) => { b.classList.toggle('on', j === i); b.classList.toggle('done', j < i); });
  cr.gauge.classList.toggle('on', !!c.gauge);
}
films.push(new SeqFilm(craftSec, {
  onProgress(p) {
    const n = CHAPTERS.length, pos = p * n, i = Math.min(n - 1, Math.floor(pos)), local = clamp(pos - i);
    if (i !== crIdx) { crIdx = i; showChapter(i); }
    cr.prog.style.width = (p * 100) + '%';
    const g = CHAPTERS[i].gauge; if (g) cr.gv.textContent = inr(g.v * Math.pow(clamp(local * 1.6), .7));
  }
}));
cr.rail.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +b.dataset.i, total = craftSec.offsetHeight - innerHeight;
  scrollToY(craftSec.offsetTop + total * ((i + 0.55) / CHAPTERS.length));
});

/* gold dust particles over the craft film (paused when off-screen) */
const dust = $('#dust'), dctx = dust.getContext('2d'); let parts = [];
function dustResize() { const d = Math.min(devicePixelRatio || 1, 1.5); dust.width = dust.clientWidth * d; dust.height = dust.clientHeight * d;
  const n = isMobile() ? 22 : 46; parts = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.6 + .4, s: Math.random() * .0006 + .0002, t: Math.random() * 6.28 })); }
dustResize(); addEventListener('resize', dustResize);
function dustTick() {
  if (reduce) return; const r = craftSec.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  const w = dust.width, h = dust.height, d = Math.min(devicePixelRatio || 1, 1.5); dctx.clearRect(0, 0, w, h);
  for (const q of parts) { q.y -= q.s; q.t += .02; if (q.y < -.02) { q.y = 1.02; q.x = Math.random(); }
    const a = .35 + .35 * Math.sin(q.t); dctx.globalAlpha = a; dctx.fillStyle = '#F2D998';
    dctx.beginPath(); dctx.arc((q.x + Math.sin(q.t * .3) * .01) * w, q.y * h, q.r * d, 0, 6.283); dctx.fill(); }
}

/* ---------- HEADER: theme + hide on scroll ---------- */
let lastY = 0;
const lightSecs = [$('#kada'), $('#collection')];
function headerTick() {
  const y = scrollY;
  if (y > lastY + 4 && y > 300 && !$('#mnav').classList.contains('open')) hdr.classList.add('is-hidden');
  if (y < lastY - 4) hdr.classList.remove('is-hidden');
  lastY = y;
  let light = false; lightSecs.forEach(s => { const r = s.getBoundingClientRect(); if (r.top <= 48 && r.bottom > 48) light = true; });
  hdr.classList.toggle('is-dark', !light);
}

/* ---------- SIGNATURE KADA 360 ---------- */
const kadaSec = $('#kada'), rot = $('#rot'), kImg = $('#kadaImg'), deg = $('#deg'), ringG = $('#ringG'), plate = $('#plate'), bgword = $('.kada__bgword');
const lbls = $$('.lbl', plate);
let drag = 0, dragV = 0, dragging = false, lastX = 0, angle = 0;
function kadaTick() {
  const r = kadaSec.getBoundingClientRect(); if (r.bottom < -100 || r.top > innerHeight + 100) return;
  const p = clamp(-r.top / (kadaSec.offsetHeight - innerHeight));
  if (!dragging) { drag += dragV; dragV *= 0.94; }
  angle = lerp(angle, p * 540 + drag, 0.1);
  rot.style.transform = `rotate(${angle}deg)`;
  lbls.forEach((l, i) => l.classList.toggle('on', p > 0.12 + i * 0.12));
  ringG.setAttribute('transform', `rotate(${-angle * 0.35} 200 200)`);
  bgword.style.transform = `translate3d(${-10 - p * 30}%,-50%,0)`;
  deg.textContent = ((Math.round(angle) % 360) + 360) % 360;
}
plate.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; dragV = 0; plate.setPointerCapture(e.pointerId); });
plate.addEventListener('pointermove', e => { if (!dragging) return; const dx = e.clientX - lastX; lastX = e.clientX; drag += dx * 0.6; dragV = dx * 0.6; });
['pointerup', 'pointercancel'].forEach(ev => plate.addEventListener(ev, () => dragging = false));
const KSCALE = { '2.4': .9, '2.6': .96, '2.8': 1 };
$('#sizes').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#sizes button').forEach(x => x.classList.toggle('on', x === b));
  kImg.style.transform = `scale(${KSCALE[b.dataset.s]})`;
  countTo($('#kadaPrice'), +b.dataset.p, 600, true);
  $('#kadaW').textContent = b.dataset.w;
  $('#kadaAdd').dataset.size = b.dataset.s;
});
kImg.style.transform = `scale(${KSCALE['2.6']})`;

/* ---------- COLLECTION ---------- */
const cardsEl = $('#cards');
const heartSvg = '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>';
cardsEl.innerHTML = PRODUCTS.map((m, i) => `
  <article class="card" data-cat="${m.cat}" data-reveal>
    <div class="card__img"><img src="${m.img}" alt="${m.name}" loading="lazy" width="800" height="1000">
      <span class="card__tag">${m.cat}</span><button class="heart" data-i="${i}" aria-label="Save ${m.name}">${heartSvg}</button></div>
    <div class="card__body"><h3>${m.name}</h3><p>${m.desc}</p>
      <div class="card__foot"><span class="card__price">₹${inr(m.price)}</span>
      <button class="add" data-i="${i}" aria-label="Add ${m.name} to bag">Add</button></div></div>
  </article>`).join('');
$('#filters').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#filters button').forEach(x => x.classList.toggle('on', x === b));
  $$('.card', cardsEl).forEach(c => c.classList.toggle('hide', b.dataset.f !== 'all' && c.dataset.cat !== b.dataset.f));
  hasGSAP && ScrollTrigger.refresh();
});
$$('.card', cardsEl).forEach(c => {
  c.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const r = c.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; c.style.transform = `rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-6px)`; });
  c.addEventListener('pointerleave', () => c.style.transform = 'translateY(0)');
});

/* ---------- BAG + WISHLIST (demo) ----------
   WooCommerce: replace addToBag() body with a POST to /wc/store/v1/cart/add-item */
let bag = 0, wish = 0;
const toastEl = $('#toast');
const toast = (txt, img) => { $('#toastText').textContent = txt; if (img) $('#toastImg').src = img; toastEl.classList.add('on'); clearTimeout(toastEl._t); toastEl._t = setTimeout(() => toastEl.classList.remove('on'), 2600); };
function flyTo(img, fromEl, btn) {
  if (!fromEl || reduce) return;
  const a = fromEl.getBoundingClientRect(), b = btn.getBoundingClientRect();
  const f = document.createElement('img'); f.src = img; f.className = 'fly'; document.body.appendChild(f);
  f.style.left = a.left + a.width / 2 - 30 + 'px'; f.style.top = a.top + a.height / 2 - 30 + 'px';
  const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
  f.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 120}px) scale(.8)`, offset: .55 }, { transform: `translate(${dx}px,${dy}px) scale(.2)`, opacity: .6 }],
    { duration: 900, easing: 'cubic-bezier(.5,0,.3,1)' }).onfinish = () => { f.remove(); btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); };
  hdr.classList.remove('is-hidden');
}
function addToBag(name, img, fromEl) {
  bag++; const c = $('#bagCount'); c.textContent = bag; c.classList.add('on');
  flyTo(img, fromEl, $('#bagBtn')); toast(`${name} added to your bag`, img);
}
cardsEl.addEventListener('click', e => {
  const a = e.target.closest('.add'); if (a) { const m = PRODUCTS[+a.dataset.i]; addToBag(m.name, m.img, a); return; }
  const h = e.target.closest('.heart'); if (h) { h.classList.toggle('on'); wish += h.classList.contains('on') ? 1 : -1;
    const w = $('#wishCount'); w.textContent = wish; w.classList.toggle('on', wish > 0);
    if (h.classList.contains('on')) toast(`${PRODUCTS[+h.dataset.i].name} saved to wishlist`, PRODUCTS[+h.dataset.i].img); }
});
$('#kadaAdd').addEventListener('click', e => addToBag(`Rani Kada ${e.currentTarget.dataset.size || '2.6'}`, e.currentTarget.dataset.img, e.currentTarget));
$('#bagBtn').addEventListener('click', () => toast(bag ? `${bag} piece${bag > 1 ? 's' : ''} in your bag` : 'Your bag is empty. Explore the collection.'));
$('#wishBtn').addEventListener('click', () => toast(wish ? `${wish} saved piece${wish > 1 ? 's' : ''}` : 'Tap the heart on a piece to save it'));
$('#visitForm').addEventListener('submit', e => { e.preventDefault(); toast('Thank you. Our concierge will call to confirm.', 'assets/img/storefront.jpg'); e.target.reset(); });
$('#news').addEventListener('submit', e => { e.preventDefault(); toast('Welcome to the Aurelia Letter.'); e.target.reset(); });
$('#burger').addEventListener('click', () => $('#mnav').classList.toggle('open'));

/* ---------- counters ---------- */
function countTo(el, to, dur = 1400, fmt = false, sup = '') {
  const from = +el.textContent.replace(/\D/g, '') || 0, t0 = performance.now();
  const step = now => { const k = clamp((now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e);
    el.innerHTML = (fmt ? inr(v) : v) + (sup ? `<sup>${sup}</sup>` : ''); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; const el = e.target;
  if (el.dataset.count === '1962') el.textContent = '1900';
  countTo(el, +el.dataset.count, 1800, false, el.dataset.sup || ''); io.unobserve(el); }), { threshold: .6 });
$$('[data-count]').forEach(el => io.observe(el));

/* ---------- split text + reveals ---------- */
function split(el) {
  const walk = n => [...n.childNodes].forEach(c => {
    if (c.nodeType === 3) { const frag = document.createDocumentFragment();
      c.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
        const o = document.createElement('span'); o.className = 'w'; const i = document.createElement('span'); i.textContent = w; o.appendChild(i); frag.appendChild(o); });
      c.replaceWith(frag);
    } else if (c.nodeType === 1 && c.tagName !== 'BR') {
      if (c.classList.contains('serif')) { const o = document.createElement('span'); o.className = 'w'; c.replaceWith(o); const i = document.createElement('span'); i.appendChild(c); o.appendChild(i); }
      else walk(c);
    } });
  walk(el);
}
$$('[data-split]').forEach(split);
function revealAll() {
  if (!hasGSAP || reduce) { $$('[data-reveal],.card,.visit__card,.pieces li').forEach(e => { e.style.opacity = 1; e.style.transform = 'none'; }); $('#bridalFig').style.clipPath = 'none'; return; }
  gsap.from('#hero .w > span', { yPercent: 115, rotate: 3, duration: 1.4, ease: 'expo.out', stagger: .07, delay: .1 });
  gsap.from(['#hero .eyebrow', '.hero__sub', '.hero__row > *'], { y: 30, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: .1, delay: .45 });
  gsap.from('.hdr', { yPercent: -160, duration: 1.2, ease: 'expo.out', delay: .2, clearProps: 'transform' });
  $$('[data-split]').forEach(el => { if (el.closest('#hero')) return;
    gsap.from($$('.w > span', el), { yPercent: 115, duration: 1.2, ease: 'expo.out', stagger: .06, scrollTrigger: { trigger: el, start: 'top 86%' } }); });
  ScrollTrigger.batch('[data-reveal]', { start: 'top 90%', onEnter: b => gsap.to(b, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: .1 }) });
  gsap.fromTo('#bridalFig', { clipPath: 'inset(18% 10% 0% 10% round 300px 300px 18px 18px)' }, { clipPath: 'inset(0% 0% 0% 0% round 300px 300px 18px 18px)', ease: 'none', scrollTrigger: { trigger: '.bridal', start: 'top 85%', end: 'center center', scrub: true } });
  gsap.fromTo('#bridalImg', { yPercent: -10, scale: 1.15 }, { yPercent: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: '.bridal', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.fromTo('#visitImg', { yPercent: -12 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: '.visit', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.from('.stat', { y: 60, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .12, scrollTrigger: { trigger: '.stats__grid', start: 'top 85%' } });
  gsap.fromTo('.ftr__word', { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, ease: 'none', scrollTrigger: { trigger: '.ftr', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}

/* ---------- magnetic + cursor ---------- */
if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce) {
  $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .22}px,${(e.clientY - r.top - r.height / 2) * .32}px)`; });
    b.addEventListener('pointerleave', () => b.style.transform = '');
  });
  const cur = $('.cursor'), cs = $('span', cur); let cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy;
  addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; });
  const cl = () => { cx = lerp(cx, tx, .22); cy = lerp(cy, ty, .22); cur.style.transform = `translate3d(${cx}px,${cy}px,0)`; requestAnimationFrame(cl); }; cl();
  const big = (el, label) => { el.addEventListener('pointerenter', () => { cs.textContent = label; cur.classList.add('big'); }); el.addEventListener('pointerleave', () => cur.classList.remove('big')); };
  big(plate, 'DRAG'); $$('.card__img').forEach(c => big(c, 'VIEW'));
}

/* ---------- main loop ---------- */
function loop() { films.forEach(f => f.tick()); kadaTick(); dustTick(); headerTick(); requestAnimationFrame(loop); }

/* ---------- preloader: waits for hero first pass + fonts only ---------- */
const loader = $('#loader'), arc = $('#loaderArc'), cnt = $('#loaderCount');
const waits = [heroFilm.ready]; if (document.fonts) waits.push(document.fonts.ready);
let shown = 0, real = 0, done = false;
waits.forEach(w => w.then(() => real += 1 / waits.length));
const cap = setTimeout(() => real = 1, 6000);
(function lt() {
  shown = lerp(shown, Math.max(real, Math.min(shown + .004, .9)), .09);
  const pc = Math.round(shown * 100); cnt.textContent = pc; arc.style.strokeDashoffset = 100 - pc;
  if (real >= 1 && shown > .985 && !done) { done = true; clearTimeout(cap); cnt.textContent = 100; arc.style.strokeDashoffset = 0;
    setTimeout(() => { loader.classList.add('is-done'); revealAll(); hasGSAP && ScrollTrigger.refresh(); setTimeout(() => loader.remove(), 1200); }, 300); }
  if (!done) requestAnimationFrame(lt);
})();
requestAnimationFrame(loop);
addEventListener('resize', () => hasGSAP && ScrollTrigger.refresh());
})();
