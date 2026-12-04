/* Click-to-load films: play a local MP4 with native controls when
   data-film-src is set. Fall back to a modest YouTube nocookie embed.
   Nothing is fetched until the play bar (or poster) is pressed. */
(function () {
  'use strict';
  var YT = 'https://www.youtube-nocookie.com/embed/';
  var YT_QS = '?autoplay=1&controls=1&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3';

  function mountFilm(frame) {
    if (!frame || frame.classList.contains('is-playing')) return;
    var src = frame.getAttribute('data-film-src');
    var id = frame.getAttribute('data-film');
    var title = frame.getAttribute('data-film-title') || 'HomecareOS film';
    var stage = frame.querySelector('.film-stage') || frame;
    var poster = frame.querySelector('.film-poster, img');
    if (src) {
      var v = document.createElement('video');
      v.setAttribute('controls', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('controlslist', 'nodownload');
      v.preload = 'metadata';
      v.title = title;
      if (poster && poster.getAttribute('src')) v.poster = poster.getAttribute('src');
      v.src = src;
      stage.appendChild(v);
      frame.classList.add('is-playing');
      var play = v.play();
      if (play && play.catch) play.catch(function () {});
      v.focus();
      return;
    }
    if (!id) return;
    var iframe = document.createElement('iframe');
    iframe.src = YT + encodeURIComponent(id) + YT_QS;
    iframe.title = title;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    if (poster && poster.getAttribute('src')) {
      iframe.style.backgroundImage = 'url("' + poster.getAttribute('src') + '")';
      iframe.style.backgroundSize = 'cover';
      iframe.style.backgroundPosition = 'center';
    }
    stage.appendChild(iframe);
    frame.classList.add('is-playing');
    iframe.focus();
  }

  document.addEventListener('click', function (e) {
    var bar = e.target.closest ? e.target.closest('.film-playbar') : null;
    var stage = e.target.closest ? e.target.closest('.film-stage') : null;
    var frame = null;
    if (bar) frame = bar.closest('[data-film]');
    else if (stage && !stage.closest('.is-playing')) frame = stage.closest('[data-film]');
    if (frame && !frame.classList.contains('is-playing')) {
      e.preventDefault();
      mountFilm(frame);
    }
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
    function perView() {
      var st = step() || 1;
      var gap = st - slides[0].offsetWidth;
      return Math.max(1, Math.round((track.clientWidth + gap) / st));
    }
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
      var allVisible = maxScroll < 4;
      root.classList.toggle('is-all-visible', allVisible);
      if (allVisible) root.setAttribute('aria-roledescription', 'group');
      else root.setAttribute('aria-roledescription', 'carousel');
      if (prev) { prev.disabled = allVisible || track.scrollLeft < 4; prev.hidden = allVisible; }
      if (next) { next.disabled = allVisible || maxScroll - track.scrollLeft < 4; next.hidden = allVisible; }
      if (dotsBox) dotsBox.hidden = allVisible;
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
