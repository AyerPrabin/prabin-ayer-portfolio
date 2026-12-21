/* Shared behavior for every page: mobile nav, reveal-on-scroll, scroll
   progress bar, back-to-top, and a graceful image-fallback helper. Same
   patterns as zulu-website.html's storytelling scroll engine, trimmed to
   what a multi-page CV site actually needs. */

function toggleMenu() {
  const h = document.getElementById('hamburger'), n = document.getElementById('nav-links');
  if (!h || !n) return;
  h.classList.toggle('open'); h.setAttribute('aria-expanded', String(n.classList.toggle('open')));
}
function closeMenu() {
  const h = document.getElementById('hamburger'), n = document.getElementById('nav-links');
  if (!h || !n) return;
  h.classList.remove('open'); n.classList.remove('open'); h.setAttribute('aria-expanded', 'false');
}

/* Call from an <img onerror="imgFallback(this)">. Marks the parent .img-slot
   as broken so the CSS-only fallback (icon + label) shows instead of the
   browser's broken-image icon — same idea as zulu-website.html's hero photo
   fallback, generalized for every image slot on this site. */
function imgFallback(img) {
  const slot = img.closest('.img-slot');
  if (slot) slot.classList.add('broken');
}

(function () {
  const obs = new IntersectionObserver(es => {
    es.forEach((e, i) => {
      if (e.isIntersecting) {
        const el = e.target;
        const delay = parseFloat(el.dataset.delay || 0) || i * 70;
        setTimeout(() => el.classList.add('vis'), delay);
        obs.unobserve(el);
      }
    });
  }, { threshold: .12, rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

  const sp = document.getElementById('sp');
  const btt = document.getElementById('btt');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Elements with class="parallax" data-speed="0.1" drift opposite the scroll direction
  // at a fraction of scroll speed — a subtle depth cue, separate from .reveal's one-shot
  // fade-in so the two never fight over the same transform.
  const parallaxEls = reduceMotion ? [] : Array.from(document.querySelectorAll('.parallax'));
  function applyParallax() {
    const vh = window.innerHeight;
    parallaxEls.forEach(el => {
      const rect = el.getBoundingClientRect();
      const centerOffset = (rect.top + rect.height / 2) - vh / 2;
      const speed = parseFloat(el.dataset.speed || .1);
      el.style.transform = `translateY(${(-centerOffset * speed).toFixed(2)}px)`;
    });
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY || window.pageYOffset;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      if (sp) sp.style.width = (h > 0 ? (y / h) * 100 : 0) + '%';
      if (btt) btt.classList.toggle('show', y > 600);
      document.documentElement.classList.toggle('past-hero', y > 320);
      applyParallax();
      ticking = false;
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();
})();

/* Live JD Arena totals: stats.json is refreshed daily by a script that reads the
   database once. The numbers in the HTML are the fallback if this fetch fails. */
(function () {
  const els = document.querySelectorAll('[data-stat]');
  if (!els.length || !window.fetch) return;
  fetch('stats.json', { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .then(s => {
      if (!s) return;
      els.forEach(el => {
        const v = s[el.dataset.stat];
        if (typeof v === 'string' && /^\d{2,5}\+$/.test(v)) el.textContent = v;
      });
      document.querySelectorAll('[data-stat-date]').forEach(el => {
        const v = s[el.dataset.statDate];
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
        el.dateTime = v;
        el.textContent = new Date(v + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
        const wrap = el.closest('[hidden]');
        if (wrap) wrap.hidden = false;
      });
    })
    .catch(() => {});
})();
document.addEventListener('keydown', event => {
  const menu = document.querySelector('#hamburger.open');
  if (event.key === 'Escape' && menu) { closeMenu(); menu.focus(); }
});