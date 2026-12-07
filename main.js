/* Adhitya Ramesh — motion layer.
   Content is complete without this file; GSAP/Lenis only add motion. Reduced motion skips all of it. */
(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);
  const motion = !reduce && hasGSAP;

  /* ---------- Resume download + copy email (unchanged behaviour) ---------- */
  const RESUME = 'Adhitya_Ramesh_Resume.pdf';
  const toast = $('#toast');
  const say = (msg) => { toast.textContent = msg; setTimeout(() => { if (toast.textContent === msg) toast.textContent = ''; }, 3500); };
  let downloads = null;
  if (window.claude && window.claude.use) window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});
  async function getResume(ev) {
    if (!downloads) return;
    ev.preventDefault();
    try {
      const blob = await (await fetch(RESUME)).blob();
      await downloads.save({ filename: RESUME, data: blob });
      say('Resume saved');
    } catch (e) {
      if (!e || e.code !== 'declined') { say('Could not save here. Opening the PDF instead.'); location.href = RESUME; }
    }
  }
  $$('[data-resume]').forEach((b) => b.addEventListener('click', getResume));
  $('#copy').addEventListener('click', async () => {
    const text = $('#email').textContent;
    try { await navigator.clipboard.writeText(text); say('Email copied'); }
    catch (e) {
      const r = document.createRange(); r.selectNodeContents($('#email'));
      const s = getSelection(); s.removeAllRanges(); s.addRange(r); say('Selected: press Ctrl+C to copy');
    }
  });

  /* ---------- Trace widget: auto-advance, pause on hover, click pins ---------- */
  const steps = $$('.trace li');
  const DETAILS = [
    'Example: a long-running gap in customer-interaction data. I traced it back to the source system where the data was lost.',
    'I write what must change and where in the code, so engineering builds the right fix the first time.',
    'Before anything ships I list the downstream tables, reports and teams it touches, including how many historical records need reprocessing.',
    "I review engineering's UAT test cases and results against the acceptance criteria, and send back anything that misses.",
    'Release sign-off, then a clear status and risk update for leadership in the weekly review.'
  ];
  const detail = $('#detail'), meter = $('#meter');
  let cur = 0, paused = false;
  function show(i) {
    cur = i;
    steps.forEach((li, j) => {
      li.classList.toggle('active', j === i);
      li.classList.toggle('passed', j < i);
      li.setAttribute('aria-pressed', j === i ? 'true' : 'false');
    });
    const t = document.createElement('b');
    t.textContent = String(i + 1).padStart(2, '0') + ' · ' + steps[i].querySelectorAll('b')[1].textContent;
    detail.replaceChildren(t, document.createTextNode(DETAILS[i]));
    meter.style.width = ((i + 1) / steps.length * 100) + '%';
    if (motion) gsap.fromTo(detail, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: .4, ease: 'power3.out' });
  }
  steps.forEach((li, i) => {
    li.tabIndex = 0; li.setAttribute('role', 'button');
    li.addEventListener('click', () => { paused = true; show(i); });
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); paused = true; show(i); } });
  });
  const trace = $('.trace');
  trace.addEventListener('pointerenter', () => { paused = true; });
  trace.addEventListener('pointerleave', () => { paused = false; });
  show(0);
  if (!reduce) setInterval(() => { if (!paused && !document.hidden) show((cur + 1) % steps.length); }, 3400);

  /* ---------- Project filters (Flip-animated when available) ---------- */
  const chips = $$('.fchip'), cards = $$('#project-grid article');
  chips.forEach((chip) => chip.addEventListener('click', () => {
    const f = chip.dataset.filter;
    const state = motion && window.Flip ? Flip.getState(cards) : null;
    chips.forEach((c) => c.setAttribute('aria-pressed', c === chip ? 'true' : 'false'));
    cards.forEach((card) => { card.hidden = !(f === 'all' || card.dataset.cat.split(' ').includes(f)); });
    if (state) {
      Flip.from(state, {
        duration: .6, ease: 'power3.inOut', absolute: true, scale: true,
        onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: .94 }, { opacity: 1, scale: 1, duration: .5, ease: 'power3.out' }),
        onLeave: (els) => gsap.to(els, { opacity: 0, scale: .94, duration: .3 }),
        onComplete: () => ScrollTrigger.refresh()
      });
    }
  }));

  /* ---------- Card spotlight ---------- */
  $$('.spot').forEach((el) => el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }));

  /* ---------- Hero canvas: transaction packets on ledger lanes, lit near the pointer ---------- */
  const cv = $('#flow'), ctx = cv.getContext('2d');
  const C = { line: '#22323C', accent: '#3BC3B0' };
  let W = 0, H = 0, lanes = [], packets = [], running = false, raf = 0, px = -999, py = -999;
  const spawn = (anywhere) => ({ lane: Math.floor(Math.random() * lanes.length), x: anywhere ? Math.random() * W : -30, v: .35 + Math.random() * .9, len: 10 + Math.random() * 28, hot: Math.random() < .14 });
  function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(6, Math.round(H / 46));
    lanes = Array.from({ length: n }, (_, i) => (i + .5) * H / n);
    packets = Array.from({ length: Math.max(8, Math.round(W / 34)) }, () => spawn(true));
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = .6; ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.setLineDash([2, 8]);
    lanes.forEach((y) => { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); });
    ctx.setLineDash([]);
    packets.forEach((p) => {
      const y = lanes[p.lane], near = Math.hypot(p.x - px, y - py) < 160, hot = p.hot || near;
      ctx.globalAlpha = hot ? .9 : .7; ctx.strokeStyle = hot ? C.accent : C.line; ctx.lineWidth = hot ? 2 : 1.5;
      ctx.beginPath(); ctx.moveTo(p.x - p.len, y); ctx.lineTo(p.x, y); ctx.stroke();
      if (hot) { ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(p.x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
  }
  function frame() {
    packets.forEach((p, i) => {
      const near = Math.abs(lanes[p.lane] - py) < 60 && Math.abs(p.x - px) < 200;
      p.x += p.v * (near ? 2.4 : 1);
      if (p.x - p.len > W) packets[i] = spawn(false);
    });
    draw();
    if (running) raf = requestAnimationFrame(frame);
  }
  const setRunning = (on) => { if (reduce) return; running = on; cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(frame); };
  size(); draw();
  addEventListener('resize', () => { size(); draw(); });
  $('.hero').addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; });
  $('.hero').addEventListener('pointerleave', () => { px = py = -999; });
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => setRunning(e.isIntersecting && !document.hidden)).observe(cv);
  document.addEventListener('visibilitychange', () => setRunning(!document.hidden));

  /* ---------- Static fallback: no motion ---------- */
  if (!motion) { root.classList.add('is-ready'); return; }

  /* ================= Motion ================= */
  root.classList.add('is-motion');
  gsap.registerPlugin(ScrollTrigger, ...(window.Flip ? [Flip] : []));
  const EASE = 'expo.out';

  /* Smooth scroll */
  let lenis = null;
  if (window.Lenis) {
    lenis = new Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  $$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
    const id = a.getAttribute('href'), target = id === '#top' ? 0 : $(id);
    if (target === null || !lenis) return;
    e.preventDefault();
    lenis.scrollTo(target, { offset: id === '#top' ? 0 : -20 });
  }));

  /* Split text into masked words */
  function split(el) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.append(' '); return; }
            const w = document.createElement('span'); w.className = 'sw';
            const i = document.createElement('span'); i.textContent = part;
            w.append(i); frag.append(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    return $$('.sw > span', el);
  }

  /* Header: solid after scroll, hides on scroll down */
  const top = $('.top');
  let lastY = 0;
  ScrollTrigger.create({
    start: 0, end: 'max',
    onUpdate: (self) => {
      const y = self.scroll();
      top.classList.toggle('is-solid', y > 40);
      top.classList.toggle('is-hidden', y > 400 && y > lastY && !top.matches(':focus-within'));
      lastY = y;
    }
  });

  /* Custom cursor + magnetic buttons */
  if (fine) {
    root.classList.add('has-cursor');
    const cursor = $('.cursor'), dot = $('.cursor__dot'), ring = $('.cursor__ring');
    const dx = gsap.quickTo(dot, 'x', { duration: .1 }), dy = gsap.quickTo(dot, 'y', { duration: .1 });
    const rx = gsap.quickTo(ring, 'x', { duration: .45, ease: 'power3' }), ry = gsap.quickTo(ring, 'y', { duration: .45, ease: 'power3' });
    addEventListener('pointermove', (e) => { dx(e.clientX); dy(e.clientY); rx(e.clientX); ry(e.clientY); });
    addEventListener('pointerdown', () => cursor.classList.add('is-down'));
    addEventListener('pointerup', () => cursor.classList.remove('is-down'));
    document.addEventListener('pointerover', (e) => cursor.classList.toggle('is-hover', !!e.target.closest('a, button, .trace li, .chip')));

    $$('.magnetic').forEach((el) => {
      const mx = gsap.quickTo(el, 'x', { duration: .5, ease: 'power3' }), my = gsap.quickTo(el, 'y', { duration: .5, ease: 'power3' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        mx((e.clientX - r.left - r.width / 2) * .3); my((e.clientY - r.top - r.height / 2) * .4);
      });
      el.addEventListener('pointerleave', () => { gsap.to(el, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1, .4)' }); });
    });

    const glow = $('.hero__glow');
    const gx = gsap.quickTo(glow, 'x', { duration: 1.6, ease: 'power3' }), gy = gsap.quickTo(glow, 'y', { duration: 1.6, ease: 'power3' });
    $('.hero').addEventListener('pointermove', (e) => { gx(e.clientX * .5); gy(e.clientY * .5); });
  }

  /* ---------- Load sequence → hero entrance ---------- */
  const heroWords = split($('.hero__title'));
  gsap.set(heroWords, { yPercent: 110 });
  gsap.set('[data-hero]', { opacity: 0, y: 24 });
  gsap.set('.top', { yPercent: -100 });

  const seen = sessionStorage.getItem('ar-loaded');
  const tl = gsap.timeline({ defaults: { ease: EASE } });
  if (!seen) {
    const num = $('#loader-num'), counter = { v: 0 };
    tl.to(counter, { v: 100, duration: 1.1, ease: 'power2.inOut', onUpdate: () => { num.textContent = String(Math.round(counter.v)).padStart(2, '0'); } })
      .to('.loader__bar i', { scaleX: 1, duration: 1.1, ease: 'power2.inOut' }, 0)
      .to('.loader__inner', { y: -30, opacity: 0, duration: .5, ease: 'power3.in' })
      .to('.loader', { clipPath: 'inset(0 0 100% 0)', duration: .8, ease: 'expo.inOut' }, '-=.15');
    sessionStorage.setItem('ar-loaded', '1');
  } else {
    gsap.set('.loader', { display: 'none' });
  }
  tl.add(() => root.classList.add('is-ready'))
    .to(heroWords, { yPercent: 0, duration: 1.2, stagger: .045 }, seen ? 0 : '-=.35')
    .to('[data-hero]', { opacity: 1, y: 0, duration: 1, stagger: .1 }, '<.35')
    .to('.top', { yPercent: 0, duration: .9, clearProps: 'transform' }, '<.2')
    .from('.scroll-cue', { opacity: 0, duration: .8 }, '<.4');

  /* Hero parallax out */
  gsap.to('.hero__copy', { yPercent: -12, opacity: .3, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.to('#flow', { yPercent: 20, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });

  /* ---------- Stats: count up ---------- */
  $$('[data-count]').forEach((el) => {
    const end = parseFloat(el.dataset.count), dec = +(el.dataset.dec || 0), o = { v: 0 };
    el.textContent = (0).toFixed(dec);
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => gsap.to(o, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: () => { el.textContent = o.v.toFixed(dec); } })
    });
  });
  gsap.from('.stat', { y: 30, opacity: 0, duration: 1, stagger: .08, ease: EASE, scrollTrigger: { trigger: '.stats', start: 'top 88%' } });

  /* ---------- Marquee driven by scroll velocity ---------- */
  const track = $('.marquee__track');
  track.classList.add('is-driven');
  let mX = 0, vel = 0;
  const half = () => track.scrollWidth / 2;
  gsap.ticker.add(() => {
    const v = lenis ? lenis.velocity : 0;
    vel += (v - vel) * .1;
    mX -= .6 + Math.abs(vel) * .35;
    if (-mX >= half()) mX += half();
    gsap.set(track, { x: mX, skewX: gsap.utils.clamp(-8, 8, -vel * .4) });
  });

  /* ---------- Section headings ---------- */
  $$('main > section:not(.hero) [data-split]').forEach((h) => {
    const words = split(h);
    gsap.from(words, { yPercent: 110, duration: 1.1, stagger: .05, ease: EASE, scrollTrigger: { trigger: h, start: 'top 85%' } });
  });
  $$('.head').forEach((head) => {
    const parts = $$('.kicker, p', head);
    if (parts.length) gsap.from(parts, { y: 20, opacity: 0, duration: .9, stagger: .1, ease: EASE, scrollTrigger: { trigger: head, start: 'top 85%' } });
  });

  /* ---------- Generic reveals, batched ---------- */
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 90%', once: true,
    onEnter: (els) => gsap.from(els, { y: 40, opacity: 0, duration: 1, stagger: .08, ease: EASE, overwrite: true, clearProps: 'transform' })
  });
  $$('.chips').forEach((c) => gsap.from(c.children, { y: 14, opacity: 0, duration: .6, stagger: .03, ease: 'power3.out', scrollTrigger: { trigger: c, start: 'top 92%' } }));

  /* Rezmate pipe draws in */
  const link = $('.pipe .link');
  gsap.fromTo(link, { strokeDasharray: 416, strokeDashoffset: 416 }, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', scrollTrigger: { trigger: '.pipe', start: 'top 90%' } });
  gsap.from('.pipe .node', { scale: 0, transformOrigin: 'center', duration: .6, stagger: .15, ease: 'back.out(2)', scrollTrigger: { trigger: '.pipe', start: 'top 90%' } });

  /* ---------- Work: pinned horizontal scene on wide screens ---------- */
  const mm = gsap.matchMedia();
  mm.add('(min-width: 1024px)', () => {
    const work = $('#work'), cases = $('.cases'), wrap = $('#work > .wrap');
    work.classList.add('is-pinned');
    const dist = () => Math.max(0, cases.scrollWidth - wrap.clientWidth);
    const idx = $('#work-idx'), caseEls = $$('.case');
    const tween = gsap.to(cases, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: {
        trigger: work, start: 'top top', end: () => '+=' + (dist() + innerHeight * .4), pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: (self) => {
          gsap.set('.work__bar i', { scaleX: self.progress });
          idx.textContent = String(Math.min(caseEls.length, Math.floor(self.progress * caseEls.length) + 1)).padStart(2, '0');
        }
      }
    });
    caseEls.forEach((c) => gsap.from(c.children, {
      y: 30, opacity: 0, stagger: .06, duration: .8, ease: EASE,
      scrollTrigger: { trigger: c, containerAnimation: tween, start: 'left 92%' }
    }));
    return () => work.classList.remove('is-pinned');
  });
  mm.add('(max-width: 1023px)', () => {
    gsap.from('.case', { y: 40, opacity: 0, duration: 1, stagger: .08, ease: EASE, clearProps: 'transform', scrollTrigger: { trigger: '.cases', start: 'top 85%' } });
  });

  /* ---------- Experience timeline draws with scroll ---------- */
  gsap.to('.timeline__fill', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', start: 'top 70%', end: 'bottom 60%', scrub: true } });

  /* ---------- Contact: sign-off check draws ---------- */
  const tick = $('.kicker--signoff .draw');
  const len = tick.getTotalLength();
  gsap.fromTo(tick, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: .8, ease: 'power2.out', scrollTrigger: { trigger: '#contact', start: 'top 70%' } });
  gsap.from('.actions > *', { y: 24, opacity: 0, duration: .9, stagger: .1, ease: EASE, scrollTrigger: { trigger: '.actions', start: 'top 90%' } });

  /* ---------- Rail + nav: progress and active section ---------- */
  gsap.to('.rail__fill', { scaleY: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } });
  const railLinks = $$('.rail a'), navLinks = $$('.top nav a');
  const ids = railLinks.map((a) => a.dataset.rail);
  const setActive = (id) => {
    const at = ids.indexOf(id);
    railLinks.forEach((a, i) => { a.classList.toggle('is-active', i === at); a.classList.toggle('is-passed', i < at); });
    navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === '#' + id));
  };
  ids.forEach((id) => {
    const el = id === 'top' ? $('.hero') : $('#' + id);
    ScrollTrigger.create({ trigger: el, start: 'top 50%', end: 'bottom 50%', onToggle: (s) => { if (s.isActive) setActive(id); } });
  });
  setActive('top');

  addEventListener('load', () => ScrollTrigger.refresh());
  document.fonts && document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
