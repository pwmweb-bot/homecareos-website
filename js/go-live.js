/*
 * HomecareOS — "Sign up to go live" scroll film.
 *
 * Laptop: a sticky viewport. Scroll progress moves a horizontal track,
 * one full-width slide at a time, like a scrubbed slideshow.
 * Narrow screens: a swipeable scroll-snap row (no pin).
 * prefers-reduced-motion: the slides stay in a stacked list. No pin,
 * no transform, no swipe hijack.
 */
(function () {
  'use strict';

  var root = document.querySelector('[data-go-live]');
  if (!root) return;

  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');
  var DESKTOP = window.matchMedia('(min-width: 1024px)');

  var pin = root.querySelector('.go-live-pin');
  var sticky = root.querySelector('.go-live-sticky');
  var track = root.querySelector('.go-live-track');
  var viewport = root.querySelector('.go-live-viewport');
  var slides = Array.prototype.slice.call(root.querySelectorAll('.go-live-slide'));
  var dots = Array.prototype.slice.call(root.querySelectorAll('.go-live-dot'));
  var currentEl = root.querySelector('[data-go-live-current]');
  var bar = root.querySelector('[data-go-live-bar]');
  var status = root.querySelector('[data-go-live-status]');
  var n = slides.length;
  var current = 0;
  var io = null;
  var ticking = false;

  if (!pin || !sticky || !track || !n) return;

  function reduced() {
    return REDUCE.matches;
  }

  function film() {
    return DESKTOP.matches && !reduced();
  }

  function setActive(index) {
    index = Math.max(0, Math.min(n - 1, index));
    current = index;
    for (var i = 0; i < n; i++) {
      var on = i === index;
      if (dots[i]) {
        dots[i].classList.toggle('is-active', on);
        if (on) dots[i].setAttribute('aria-current', 'step');
        else dots[i].removeAttribute('aria-current');
      }
    }
    if (currentEl) currentEl.textContent = String(index + 1);
    if (status) status.textContent = 'Step ' + (index + 1) + ' of ' + n;
  }

  function setBar(progress) {
    if (!bar) return;
    var filled = (progress * (n - 1) + 1) / n;
    bar.style.transform = 'scaleX(' + filled + ')';
  }

  function frameTop() {
    var nav = document.querySelector('.nav');
    var top = nav ? Math.round(nav.getBoundingClientRect().height) : 72;
    if (top < 48) top = 72;
    var bar = window.innerWidth <= 1240 ? 72 : 0;
    return { top: top, height: Math.max(420, window.innerHeight - top - bar) };
  }

  function layoutSlides() {
    if (!viewport) return 0;
    var w = viewport.clientWidth || window.innerWidth;
    for (var i = 0; i < n; i++) {
      slides[i].style.flexBasis = w + 'px';
      slides[i].style.width = w + 'px';
    }
    return w;
  }

  function clearPin() {
    sticky.classList.remove('is-fixed', 'is-parked');
    sticky.style.top = '';
    sticky.style.height = '';
    pin.style.height = '';
    track.style.transform = '';
    for (var i = 0; i < n; i++) {
      slides[i].style.flexBasis = '';
      slides[i].style.width = '';
    }
  }

  function applyProgress(progress) {
    var p = progress < 0 ? 0 : progress > 1 ? 1 : progress;
    var w = layoutSlides();
    track.style.transform = 'translate3d(' + (-p * (n - 1) * w) + 'px, 0, 0)';
    setBar(p);
    setActive(Math.round(p * (n - 1)));
  }

  function onScroll() {
    if (!film()) return;
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      if (!film()) return;
      var frame = frameTop();
      pin.style.height = (frame.height * n) + 'px';
      var rect = pin.getBoundingClientRect();
      var distance = Math.max(1, pin.offsetHeight - frame.height);
      var before = rect.top > frame.top;
      var after = rect.bottom <= frame.top + frame.height + 1;
      sticky.classList.toggle('is-fixed', !before && !after);
      sticky.classList.toggle('is-parked', !before && after);
      sticky.style.height = frame.height + 'px';
      if (!before && !after) sticky.style.top = frame.top + 'px';
      else sticky.style.top = '';
      var scrolled = frame.top - rect.top;
      if (scrolled < 0) scrolled = 0;
      if (scrolled > distance) scrolled = distance;
      applyProgress(scrolled / distance);
    });
  }

  function scrollToIndex(index) {
    index = Math.max(0, Math.min(n - 1, index));
    if (film()) {
      var frame = frameTop();
      pin.style.height = (frame.height * n) + 'px';
      var distance = Math.max(1, pin.offsetHeight - frame.height);
      var top = window.scrollY + pin.getBoundingClientRect().top - frame.top;
      var target = top + (n === 1 ? 0 : distance * index / (n - 1));
      window.scrollTo({ top: target, behavior: reduced() ? 'auto' : 'smooth' });
      return;
    }
    var slide = slides[index];
    if (!slide) return;
    slide.scrollIntoView({
      behavior: reduced() ? 'auto' : 'smooth',
      inline: 'start',
      block: reduced() ? 'start' : 'nearest'
    });
  }

  function bindMode() {
    var modeFilm = film();
    root.classList.toggle('is-film', modeFilm);
    root.classList.toggle('is-stacked', reduced());
    if (!modeFilm) clearPin();
    else onScroll();
    watchSlides();
  }

  function watchSlides() {
    if (io) {
      io.disconnect();
      io = null;
    }
    if (film() || !('IntersectionObserver' in window)) return;
    var swipe = !reduced() && viewport;
    io = new IntersectionObserver(function (entries) {
      var best = null;
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        if (!best || entries[i].intersectionRatio > best.intersectionRatio) best = entries[i];
      }
      if (!best) return;
      var index = parseInt(best.target.getAttribute('data-step'), 10);
      if (isNaN(index)) return;
      setActive(index);
      setBar(n === 1 ? 1 : index / (n - 1));
    }, {
      root: swipe ? viewport : null,
      threshold: [0.55, 0.75]
    });
    for (var s = 0; s < slides.length; s++) io.observe(slides[s]);
  }

  dots.forEach(function (dot) {
    dot.addEventListener('click', function () {
      var index = parseInt(dot.getAttribute('data-step'), 10);
      if (isNaN(index)) return;
      scrollToIndex(index);
    });
  });

  root.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!root.contains(document.activeElement)) return;
    var next = current + (e.key === 'ArrowRight' ? 1 : -1);
    if (next < 0 || next >= n) return;
    e.preventDefault();
    scrollToIndex(next);
    if (dots[next]) dots[next].focus();
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', bindMode, { passive: true });

  if (REDUCE.addEventListener) {
    REDUCE.addEventListener('change', bindMode);
    DESKTOP.addEventListener('change', bindMode);
  } else if (REDUCE.addListener) {
    REDUCE.addListener(bindMode);
    DESKTOP.addListener(bindMode);
  }

  bindMode();
  if (!film()) {
    setActive(0);
    setBar(0);
  }
})();

/* Trustpilot cards: fade the quote only when it actually overflows. */
(function () {
  'use strict';
  var quotes = document.querySelectorAll('.trustpilot-card-quote');
  if (!quotes.length) return;

  function check(q) {
    var overflows = q.scrollHeight > q.clientHeight + 4;
    var ended = q.scrollTop + q.clientHeight >= q.scrollHeight - 4;
    q.classList.toggle('is-overflowing', overflows);
    q.classList.toggle('is-ended', overflows && ended);
  }

  function checkAll() {
    for (var i = 0; i < quotes.length; i++) check(quotes[i]);
  }

  for (var i = 0; i < quotes.length; i++) {
    quotes[i].addEventListener('scroll', function () { check(this); }, { passive: true });
  }
  window.addEventListener('resize', checkAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(checkAll);
  checkAll();
})();
