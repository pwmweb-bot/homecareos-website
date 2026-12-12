/* Consent-aware funnel counts.
   Sends demo_click, pricing_complete and tour_complete only after the
   visitor has accepted analytics cookies. Payloads are page path and a
   fixed placement name. No names, care notes, typed answers or prices.
*/
(function () {
  'use strict';

  var PLACEMENTS = {
    nav: 1,
    hero: 1,
    closing: 1,
    mobile_bar: 1,
    footer: 1,
    home_calculator: 1,
    pricing_page: 1,
    home_walkthrough: 1,
    page: 1
  };

  function pagePath() {
    return (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  }

  function analyticsAllowed() {
    try {
      return localStorage.getItem('hcos_cookie_consent') === 'granted';
    } catch (e) {
      return false;
    }
  }

  function track(name, placement) {
    if (!analyticsAllowed()) return;
    if (name !== 'demo_click' && name !== 'pricing_complete' && name !== 'tour_complete') return;
    var slot = PLACEMENTS[placement] ? placement : 'page';
    if (typeof window.__loadGTM === 'function') window.__loadGTM();
    if (typeof window.gtag !== 'function') return;
    window.gtag('event', name, {
      page_path: pagePath(),
      placement: slot
    });
  }

  window.hcosTrack = track;

  function placementFor(anchor) {
    var named = anchor.getAttribute('data-track-placement');
    if (named && PLACEMENTS[named]) return named;
    if (anchor.closest('.nav')) return 'nav';
    if (anchor.closest('.mobile-cta-bar')) return 'mobile_bar';
    if (anchor.closest('.hero')) return 'hero';
    if (anchor.closest('.cta-section, .p1-close')) return 'closing';
    if (anchor.closest('.footer')) return 'footer';
    return 'page';
  }

  function isDemoLink(anchor) {
    var href = anchor.getAttribute('href') || '';
    return /\/booking(?:\.html)?(?:$|[?#])/.test(href) || href === '/booking.html';
  }

  document.addEventListener('click', function (event) {
    var anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!anchor || !isDemoLink(anchor)) return;
    track('demo_click', placementFor(anchor));
  }, true);

  var pricingSent = false;
  function watchPricingPage() {
    var slider = document.getElementById('staff-slider');
    var number = document.getElementById('staff-number');
    if (!slider && !number) return;
    function onChoice() {
      if (pricingSent) return;
      var error = document.getElementById('calc-error');
      if (error && !error.hidden) return;
      var price = document.getElementById('calc-price');
      var text = price ? (price.textContent || '').trim() : '';
      if (text.charAt(0) !== '\u00a3') return;
      pricingSent = true;
      track('pricing_complete', 'pricing_page');
    }
    if (slider) slider.addEventListener('change', onChoice);
    if (number) number.addEventListener('change', onChoice);
  }

  var tourSent = false;
  function watchTour() {
    var tour = document.getElementById('home-tour');
    if (!tour || !('IntersectionObserver' in window)) return;
    var last = tour.querySelector('[data-tour-step="3"]');
    if (!last) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || tourSent) return;
        tourSent = true;
        track('tour_complete', 'home_walkthrough');
        observer.disconnect();
      });
    }, { threshold: 0.6 });
    observer.observe(last);
  }

  function bootCalculator() {
    var form = document.getElementById('home-calc');
    if (!form || form.getAttribute('data-ready') === 'true') return;
    if (!window.HomecareOSPricing) return;
    form.setAttribute('data-ready', 'true');
    var input = document.getElementById('home-carers');
    var support = document.getElementById('home-support');
    var error = document.getElementById('home-calc-error');
    var result = document.getElementById('home-calc-result');
    var separate = document.getElementById('home-calc-separate');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var quote = window.HomecareOSPricing.quote({
        carers: input.value,
        support: support.checked
      });
      separate.innerHTML = '';
      if (!quote.ok) {
        error.hidden = false;
        error.textContent = quote.message;
        result.hidden = true;
        result.textContent = '';
        return;
      }
      error.hidden = true;
      error.textContent = '';
      result.hidden = false;
      var pounds = window.HomecareOSPricing.formatPounds(quote.monthly);
      result.textContent = pounds + ' a month. ' + quote.message + ' ' + quote.officeLine;
      quote.separate.forEach(function (line) {
        var item = document.createElement('li');
        item.textContent = line.label + '. ' + line.status;
        separate.appendChild(item);
      });
      track('pricing_complete', 'home_calculator');
    });
  }

  function syncMenus() {
    var desktop = window.matchMedia('(min-width: 1241px)').matches;
    document.querySelectorAll('.nav-dropdown').forEach(function (dropdown) {
      var menu = dropdown.querySelector('.nav-dropdown-menu');
      if (!menu) return;
      var open = dropdown.classList.contains('open');
      if (desktop) {
        menu.removeAttribute('inert');
      } else if (open) {
        menu.removeAttribute('inert');
      } else {
        menu.setAttribute('inert', '');
      }
    });
    var links = document.getElementById('nav-links');
    var bar = document.querySelector('.mobile-cta-bar');
    var toggle = document.getElementById('nav-toggle');
    if (links && toggle) {
      var menuOpen = links.classList.contains('open');
      toggle.setAttribute('aria-label', menuOpen ? 'Close navigation menu' : 'Open navigation menu');
      if (!desktop && !menuOpen) {
        links.setAttribute('inert', '');
      } else {
        links.removeAttribute('inert');
      }
    }
    if (bar) {
      if (links && links.classList.contains('open')) bar.setAttribute('inert', '');
      else bar.removeAttribute('inert');
    }
  }

  function bindNav() {
    if (document.documentElement.getAttribute('data-hcos-nav') === 'true') return;
    document.documentElement.setAttribute('data-hcos-nav', 'true');
    document.addEventListener('click', function (event) {
      var button = event.target.closest ? event.target.closest('.nav-dropdown-toggle') : null;
      if (button) {
        var current = button.closest('.nav-dropdown');
        document.querySelectorAll('.nav-dropdown.open').forEach(function (dropdown) {
          if (dropdown === current) return;
          dropdown.classList.remove('open');
          var toggle = dropdown.querySelector('.nav-dropdown-toggle');
          if (toggle) toggle.setAttribute('aria-expanded', 'false');
        });
      }
      setTimeout(syncMenus, 0);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var open = document.querySelector('.nav-dropdown.open');
      if (open) {
        open.classList.remove('open');
        var toggle = open.querySelector('.nav-dropdown-toggle');
        if (toggle) {
          toggle.setAttribute('aria-expanded', 'false');
          toggle.focus();
        }
        syncMenus();
        return;
      }
      var links = document.getElementById('nav-links');
      var burger = document.getElementById('nav-toggle');
      if (links && links.classList.contains('open')) {
        links.classList.remove('open');
        if (burger) {
          burger.classList.remove('open');
          burger.setAttribute('aria-expanded', 'false');
          burger.focus();
        }
        syncMenus();
      }
    });
    document.addEventListener('focusin', function () {
      document.querySelectorAll('.nav-dropdown.open').forEach(function (dropdown) {
        if (!dropdown.contains(document.activeElement)) {
          dropdown.classList.remove('open');
          var toggle = dropdown.querySelector('.nav-dropdown-toggle');
          if (toggle) toggle.setAttribute('aria-expanded', 'false');
        }
      });
      syncMenus();
    });
    window.addEventListener('resize', syncMenus);
    syncMenus();
  }

  function init() {
    bindNav();
    watchPricingPage();
    watchTour();
    var tries = 0;
    function bootLater() {
      bootCalculator();
      var form = document.getElementById('home-calc');
      if (!form || form.getAttribute('data-ready') === 'true' || tries > 20) return;
      tries += 1;
      setTimeout(bootLater, 100);
    }
    bootLater();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
  window.addEventListener('load', bootCalculator);
})();
