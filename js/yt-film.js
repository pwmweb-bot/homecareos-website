/* Click-to-load YouTube films (youtube-nocookie) and the carer app slider.
   Nothing from YouTube is requested until a play button is pressed. */
(function () {
  'use strict';
  var YT = 'https://www.youtube-nocookie.com/embed/';

  function mountFilm(frame) {
    var btn = frame.querySelector('.film-play');
    if (!btn || frame.classList.contains('is-playing')) return;
    var id = frame.getAttribute('data-film');
    var title = frame.getAttribute('data-film-title') || 'HomecareOS film';
    var iframe = document.createElement('iframe');
    iframe.src = YT + encodeURIComponent(id) + '?autoplay=1&rel=0&playsinline=1&cc_load_policy=1';
    iframe.title = title;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    var img = btn.querySelector('img');
    if (img) iframe.style.backgroundImage = 'url("' + img.getAttribute('src') + '")';
    frame.appendChild(iframe);
    frame.classList.add('is-playing');
    btn.hidden = true;
    iframe.focus();
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.film-play') : null;
    if (!btn) return;
    var frame = btn.closest('[data-film]');
    if (frame) { e.preventDefault(); mountFilm(frame); }
  });

  /* ---------- slider ---------- */
  function initSlider(root) {
    var track = root.querySelector('.slider-track');
    var slides = [].slice.call(root.querySelectorAll('.slider-slide'));
    var prev = root.querySelector('[data-slider-prev]');
    var next = root.querySelector('[data-slider-next]');
    var dotsBox = root.querySelector('.slider-dots');
    if (!track || !slides.length) return;
    var dots = [];
    var current = 0;
    var pages = 0;

    function step() { return slides.length > 1 ? slides[1].offsetLeft - slides[0].offsetLeft : track.clientWidth; }
    function perView() { var st = step() || 1; var gap = st - slides[0].offsetWidth; return Math.max(1, Math.round((track.clientWidth + gap) / st)); }
    function buildDots() {
      if (!dotsBox) return;
      var n = Math.max(1, slides.length - perView() + 1);
      if (n === pages) return;
      pages = n;
      dotsBox.innerHTML = '';
      dots = [];
      for (var i = 0; i < n; i++) {
        (function (i) {
          var d = document.createElement('button');
          d.type = 'button';
          d.className = 'slider-dot';
          var label = 'Show screen ' + (i + 1) + ' of ' + slides.length;
          d.setAttribute('aria-label', label);
          d.title = label;
          d.addEventListener('click', function () { goTo(i); });
          dotsBox.appendChild(d);
          dots.push(d);
        })(i);
      }
    }

    function goTo(i) {
      i = Math.max(0, Math.min(slides.length - 1, i));
      track.scrollTo({ left: slides[i].offsetLeft - slides[0].offsetLeft, behavior: 'smooth' });
    }
    function update() {
      buildDots();
      var s = step() || 1;
      var maxScroll = track.scrollWidth - track.clientWidth;
      current = Math.round(track.scrollLeft / s);
      if (maxScroll - track.scrollLeft < 4) current = slides.length - 1;
      current = Math.max(0, Math.min(slides.length - 1, current));
      var dotIndex = Math.min(current, dots.length - 1);
      dots.forEach(function (d, i) { d.setAttribute('aria-current', i === dotIndex ? 'true' : 'false'); });
      if (prev) prev.disabled = track.scrollLeft < 4;
      if (next) next.disabled = maxScroll - track.scrollLeft < 4;
      slides.forEach(function (sl, i) { sl.setAttribute('aria-label', 'Screen ' + (i + 1) + ' of ' + slides.length); });
    }
    var raf = 0;
    track.addEventListener('scroll', function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    if (prev) prev.addEventListener('click', function () { goTo(current - 1); });
    if (next) next.addEventListener('click', function () { goTo(current + 1); });
    track.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - 1); }
      else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
      else if (e.key === 'End') { e.preventDefault(); goTo(slides.length - 1); }
    });
    update();
  }
  [].forEach.call(document.querySelectorAll('[data-slider]'), initSlider);
})();
