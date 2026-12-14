/* ECHO release page behaviour. No dependencies, no network calls.
   1. Media slots: a picture or clip replaces its placeholder once it loads.
   2. Clips marked data-autoplay play (muted) only while on screen.
   3. The top bar marks the section being read.
   4. Copy button for the BibTeX block.
   5. Draft bar: counts what is still open (data-todo) and steps through it. */
(function () {
  'use strict';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var bar = null, barText = null, cursor = -1;   /* draft bar state, used by markLoaded below */

  /* ---- 1. media slots ---- */
  function markLoaded(el) {
    var box = el.closest('.slot-box');
    if (!box) return;
    box.classList.add('loaded');
    var fig = el.closest('.slot');
    if (fig && fig.getAttribute('data-todo') === 'media') fig.removeAttribute('data-todo');
    var group = el.closest('.gallery, .clips');
    if (group && group.getAttribute('data-todo') === 'media' && !group.querySelector('.slot-box:not(.loaded)')) group.removeAttribute('data-todo');
    updateDraftBar();
  }
  document.querySelectorAll('.slot-box > img').forEach(function (img) {
    if (img.complete && img.naturalWidth > 0) markLoaded(img);
    else img.addEventListener('load', function () { markLoaded(img); });
  });
  var videos = Array.prototype.slice.call(document.querySelectorAll('.slot-box > video'));
  videos.forEach(function (v) {
    v.addEventListener('loadedmetadata', function () { markLoaded(v); });
    var bar = v.parentElement.querySelector('.progress span');
    if (bar) v.addEventListener('timeupdate', function () {
      if (v.duration) bar.style.transform = 'scaleX(' + (v.currentTime / v.duration) + ')';
    });
  });

  /* ---- 2. load near the screen, play on screen ---- */
  if ('IntersectionObserver' in window) {
    var near = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var v = e.target;
        near.unobserve(v);
        if (v.preload === 'none') { v.preload = 'metadata'; v.load(); }
      });
    }, { rootMargin: '600px 0px' });
    var onScreen = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var v = e.target;
        if (!v.hasAttribute('data-autoplay') || reduceMotion) return;
        if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
        else v.pause();
      });
    }, { threshold: 0.5 });
    videos.forEach(function (v) { near.observe(v); if (!v.hasAttribute('data-hover')) onScreen.observe(v); });
  } else {
    videos.forEach(function (v) { v.preload = 'metadata'; v.controls = true; });
  }
  if (reduceMotion) videos.forEach(function (v) { if (!v.hasAttribute('data-hover')) v.controls = true; });

  /* ---- 2b. clips that enlarge and play under the pointer (tap or Enter where there is no pointer) ---- */
  var zoomed = null;
  function unzoom(fig) {
    if (!fig) return;
    clearTimeout(fig._t);
    fig.classList.remove('zoom');
    var v = fig.querySelector('video');
    if (v) { v.pause(); try { v.currentTime = 0; } catch (e) {} }
    if (zoomed === fig) zoomed = null;
  }
  function zoom(fig) {
    if (zoomed && zoomed !== fig) unzoom(zoomed);
    zoomed = fig;
    fig.classList.add('zoom');
    var v = fig.querySelector('video');
    if (!v) return;
    if (v.preload !== 'auto') v.preload = 'auto';
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  Array.prototype.forEach.call(document.querySelectorAll('.clips .slot'), function (fig) {
    fig.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(fig._t);
      fig._t = setTimeout(function () { zoom(fig); }, 110);        /* not while the pointer only passes over */
    });
    fig.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') unzoom(fig); });
    fig.addEventListener('click', function (e) {
      if (e.pointerType === 'mouse' || (e.detail && window.matchMedia('(hover:hover)').matches)) return;
      if (fig.classList.contains('zoom')) unzoom(fig); else zoom(fig);
    });
    fig.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (fig.classList.contains('zoom')) unzoom(fig); else zoom(fig); }
      else if (e.key === 'Escape') unzoom(fig);
    });
    fig.addEventListener('blur', function () { unzoom(fig); });
  });
  document.addEventListener('click', function (e) { if (zoomed && !zoomed.contains(e.target)) unzoom(zoomed); });

  /* ---- 3. section marker in the top bar ---- */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.banner nav a, .toc a'));
  var sections = navLinks.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  function markNav() {
    var line = window.scrollY + 120, current = null;
    sections.forEach(function (s) { if (s && s.offsetTop <= line && (!current || s.offsetTop >= current.offsetTop)) current = s; });
    navLinks.forEach(function (a, i) { a.classList.toggle('on', !!current && sections[i] === current); });
  }
  var ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { markNav(); tocClear(); ticking = false; });
  }, { passive: true });
  markNav();

  /* the contents list beside the page steps aside while a wide figure passes behind it */
  var toc = document.querySelector('.toc');
  var wide = Array.prototype.slice.call(document.querySelectorAll('.slot.wide'));
  function tocClear() {
    if (!toc || !wide.length) return;
    var r = toc.getBoundingClientRect();
    if (!r.width) return;                                   /* hidden on narrow screens */
    var hit = wide.some(function (f) {
      var w = f.getBoundingClientRect();
      return w.left < r.right + 12 && w.right > r.left && w.top < r.bottom && w.bottom > r.top;
    });
    toc.classList.toggle('aside-hidden', hit);
  }
  window.addEventListener('resize', tocClear);
  tocClear();

  /* ---- 4. copy ---- */
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = document.querySelector(btn.getAttribute('data-copy'));
      if (!src) return;
      var done = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(src.textContent).then(done, function () {});
      else {
        var r = document.createRange(); r.selectNodeContents(src);
        var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
        try { document.execCommand('copy'); done(); } catch (err) { /* selection stays for a manual copy */ }
      }
    });
  });

  /* ---- 5. draft bar ---- */
  function openItems() { return Array.prototype.slice.call(document.querySelectorAll('[data-todo]')); }
  function updateDraftBar() {
    var items = openItems();
    if (!items.length) { if (bar) bar.hidden = true; return; }
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'draftbar';
      bar.setAttribute('role', 'status');
      barText = document.createElement('span');
      var next = document.createElement('button');
      next.type = 'button';
      next.textContent = 'Next';
      next.addEventListener('click', function () {
        var list = openItems();
        if (!list.length) return;
        cursor = (cursor + 1) % list.length;
        var el = list[cursor];
        el.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
        var note = el.getAttribute('data-note');
        barText.textContent = (cursor + 1) + ' of ' + list.length + ' (' + el.getAttribute('data-todo') + ')' + (note ? ': ' + note : '');
      });
      bar.appendChild(barText);
      bar.appendChild(next);
      document.body.appendChild(bar);
    }
    bar.hidden = false;
    var kinds = {};
    items.forEach(function (el) { var k = el.getAttribute('data-todo'); kinds[k] = (kinds[k] || 0) + 1; });
    var parts = Object.keys(kinds).sort().map(function (k) { return kinds[k] + ' ' + k; });
    barText.textContent = 'Draft: ' + items.length + ' open (' + parts.join(', ') + ')';
  }
  updateDraftBar();
})();
