/*
 * HomecareOS Cookie Consent Banner
 *
 * Consent Mode v2 aware. Works with the inline gtag consent defaults
 * that are set in each page's <head> before the gtag.js script loads.
 *
 * Behaviour:
 *   - First visit: shows banner, consent is denied
 *   - Accept all: updates consent to granted, hides banner, remembers choice
 *   - Reject all: keeps consent denied, hides banner, remembers choice
 *   - Any "manage-cookies" link (class="manage-cookies" or data-manage-cookies)
 *     will re-open the banner so users can change their mind.
 *
 * Choice is stored in localStorage under key 'hcos_cookie_consent'.
 * Values: 'granted' | 'denied'
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'hcos_cookie_consent';
  var CONSENT_GRANTED = 'granted';
  var CONSENT_DENIED = 'denied';

  // Ensure dataLayer + gtag are available (pages define these inline but just in case)
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  function applyConsent(decision) {
    gtag('consent', 'update', {
      'ad_storage': decision,
      'analytics_storage': decision,
      'ad_user_data': decision,
      'ad_personalization': decision
    });
    try {
      document.dispatchEvent(new CustomEvent('hcos:consent', { detail: decision }));
    } catch (e) { /* marketing tags listen when the event exists */ }
    if (decision === CONSENT_GRANTED) { loadMetricool(); loadClarity(); }
  }

  // Metricool tracker, only loaded after analytics consent is granted.
  // Same load as the Metricool snippet (be.js, then beTracker.t), kept here
  // so it does not run before the visitor accepts analytics cookies.
  // Idempotent: safe to call repeatedly.
  var metricoolLoaded = false;
  var METRICOOL_HASH = '712e44fdf45d5920d9e67f033f090c50';
  function loadMetricool() {
    if (metricoolLoaded) return;
    metricoolLoaded = true;
    var head = document.getElementsByTagName('head')[0];
    var script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = 'https://tracker.metricool.com/resources/be.js';
    script.async = true;
    var fire = function () {
      if (typeof beTracker !== 'undefined') {
        beTracker.t({ hash: METRICOOL_HASH });
      }
    };
    script.onload = fire;
    script.onreadystatechange = fire;
    head.appendChild(script);
  }

  // Microsoft Clarity, only loaded after analytics consent is granted.
  // Idempotent: safe to call repeatedly.
  var clarityLoaded = false;
  function loadClarity() {
    if (clarityLoaded) return;
    clarityLoaded = true;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i + '?ref=bwt';
      y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
    })(window, document, 'clarity', 'script', 'xos5o0s4q7');
  }

  function saveDecision(decision) {
    try { localStorage.setItem(STORAGE_KEY, decision); } catch (e) { /* private mode */ }
  }

  function readDecision() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function injectStyles() {
    if (document.getElementById('hcos-cookie-styles')) return;
    var css = '' +
      '.hcos-cookie-banner{position:fixed;left:0;right:0;bottom:0;z-index:9999;' +
        'background:#1e3a5f;color:#fff;padding:20px 24px;' +
        'box-shadow:0 -4px 20px rgba(0,0,0,0.15);' +
        'font-family:"DM Sans","Helvetica Neue",Arial,sans-serif;font-size:0.95rem;line-height:1.5;' +
        'transform:translateY(100%);transition:transform 0.35s ease;}' +
      '.hcos-cookie-banner.show{transform:translateY(0);}' +
      '.hcos-cookie-banner-inner{max-width:1200px;margin:0 auto;display:flex;align-items:center;gap:20px;flex-wrap:wrap;}' +
      '.hcos-cookie-text{flex:1;min-width:280px;}' +
      '.hcos-cookie-banner .hcos-cookie-text a:any-link{color:#fff;text-decoration:underline;}' +
      '.hcos-cookie-buttons{display:flex;gap:10px;flex-shrink:0;}' +
      '.hcos-cookie-btn{padding:10px 22px;border-radius:8px;font-weight:600;font-size:0.9rem;' +
        'cursor:pointer;border:2px solid transparent;font-family:inherit;transition:all 0.2s ease;}' +
      '.hcos-cookie-btn-accept{background:#f59e0b;color:#1e3a5f;border-color:#f59e0b;}' +
      '.hcos-cookie-btn-accept:hover{background:#d97706;border-color:#d97706;}' +
      '.hcos-cookie-btn-reject{background:transparent;color:#fff;border-color:rgba(255,255,255,0.4);}' +
      '.hcos-cookie-btn-reject:hover{border-color:#fff;background:rgba(255,255,255,0.08);}' +
      '@media (max-width:1240px){.hcos-cookie-banner{bottom:56px;}}' +
      '@media (max-width:600px){' +
        '.hcos-cookie-banner{padding:10px 12px;font-size:0.82rem;line-height:1.35;}' +
        '.hcos-cookie-banner-inner{flex-direction:column;align-items:stretch;gap:8px;}' +
        '.hcos-cookie-buttons{justify-content:stretch;}' +
        '.hcos-cookie-btn{flex:1;padding:8px 10px;}' +
      '}';
    var style = document.createElement('style');
    style.id = 'hcos-cookie-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function buildBanner() {
    var banner = document.createElement('div');
    banner.className = 'hcos-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie consent');
    banner.innerHTML =
      '<div class="hcos-cookie-banner-inner">' +
        '<div class="hcos-cookie-text">' +
          'We use cookies to understand how the site is used and to measure whether a visit led to a demo booking, a contact message, or a phone or email click. ' +
          'Google Ads, the Meta Pixel and the LinkedIn Insight Tag stay off until you accept. Essential cookies stay on. ' +
          '<a href="/privacy.html#cookies">Privacy policy</a>.' +
        '</div>' +
        '<div class="hcos-cookie-buttons">' +
          '<button type="button" class="hcos-cookie-btn hcos-cookie-btn-reject" data-hcos-reject>Reject all</button>' +
          '<button type="button" class="hcos-cookie-btn hcos-cookie-btn-accept" data-hcos-accept>Accept all</button>' +
        '</div>' +
      '</div>';
    return banner;
  }

  var stackBanner = null;

  function syncCookieStack() {
    var banner = stackBanner;
    if (!banner || !banner.isConnected) return;
    var cta = document.querySelector('.mobile-cta-bar');
    var ctaH = 0;
    if (cta && window.getComputedStyle(cta).display !== 'none') {
      ctaH = Math.ceil(cta.getBoundingClientRect().height);
    }
    banner.style.bottom = ctaH + 'px';
    var bannerH = Math.ceil(banner.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--hcos-cookie-stack', (ctaH + bannerH) + 'px');
    document.body.classList.add('hcos-cookie-open');
  }

  function clearCookieStack() {
    stackBanner = null;
    document.body.classList.remove('hcos-cookie-open');
    document.documentElement.style.removeProperty('--hcos-cookie-stack');
  }

  function hideBanner(banner) {
    banner.classList.remove('show');
    clearCookieStack();
    setTimeout(function () {
      if (banner && banner.parentNode) banner.parentNode.removeChild(banner);
    }, 400);
  }

  function showBanner() {
    injectStyles();

    // If an existing banner is still on the page, don't duplicate
    var existing = document.querySelector('.hcos-cookie-banner');
    if (existing) return;

    var banner = buildBanner();
    document.body.appendChild(banner);

    // Trigger slide-in animation on next frame
    stackBanner = banner;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        banner.classList.add('show');
        syncCookieStack();
      });
    });
    window.addEventListener('resize', syncCookieStack);

    banner.querySelector('[data-hcos-accept]').addEventListener('click', function () {
      saveDecision(CONSENT_GRANTED);
      applyConsent(CONSENT_GRANTED);
      hideBanner(banner);
    });

    banner.querySelector('[data-hcos-reject]').addEventListener('click', function () {
      saveDecision(CONSENT_DENIED);
      applyConsent(CONSENT_DENIED);
      hideBanner(banner);
    });
  }

  function wireManageLinks() {
    // Any link/button with class="manage-cookies" or data-manage-cookies attr
    // will re-open the banner. Use in footer as "Manage cookies".
    document.addEventListener('click', function (e) {
      var target = e.target.closest('.manage-cookies, [data-manage-cookies]');
      if (!target) return;
      e.preventDefault();
      showBanner();
    });
  }

  function loadSiteEvents() {
    if (document.querySelector('script[data-hcos-events]')) return;
    var script = document.createElement('script');
    script.src = '/js/site-events.js?v=20261212';
    script.defer = true;
    script.setAttribute('data-hcos-events', 'true');
    document.head.appendChild(script);
  }

  function init() {
    loadSiteEvents();
    wireManageLinks();

    var existingDecision = readDecision();

    if (existingDecision === CONSENT_GRANTED) {
      // User previously accepted, grant consent, no banner
      applyConsent(CONSENT_GRANTED);
      return;
    }

    if (existingDecision === CONSENT_DENIED) {
      // User previously rejected, keep denied (already the default), no banner
      return;
    }

    // No decision yet, show banner
    showBanner();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
