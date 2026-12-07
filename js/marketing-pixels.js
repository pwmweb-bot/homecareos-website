/*
 * Meta Pixel and LinkedIn Insight Tag.
 *
 * Loaded on every page from partials/gtag.html, after js/ads.js, so it can
 * wrap window.hcosTrackDemoRequest. The third-party scripts themselves are
 * not requested until marketing consent is granted (localStorage
 * hcos_cookie_consent === 'granted'), including a later accept from
 * Manage cookies. Reject, or no choice, never loads them.
 *
 * IDs come from GET /api/tracking-config (Vercel env vars). A missing or
 * non-numeric ID means that tag is skipped. Failures are swallowed so a
 * tracking error cannot break the page or the Google tags.
 *
 * Events, only after consent and only when that tag is configured:
 *   booking page demo request  -> Meta Schedule, LinkedIn LINKEDIN_CONVERSION_DEMO
 *   any other demo-request     -> Meta Lead, LinkedIn LINKEDIN_CONVERSION_CONTACT
 *     (contact form, switch forms, and the business-plan form all call
 *     hcosTrackDemoRequest on success)
 *   tel: click                 -> Meta Contact
 *   mailto: click              -> Meta Contact
 * The phone number, email address and form fields are not sent.
 */
(function () {
  'use strict';

  if (window.__hcosMarketingPixels) return;
  window.__hcosMarketingPixels = true;

  var STORAGE_KEY = 'hcos_cookie_consent';
  var CONFIG_URL = '/api/tracking-config';
  var META_SRC = 'https://connect.facebook.net/en_US/fbevents.js';
  var LINKEDIN_SRC = 'https://snap.licdn.com/li.lms-analytics/insight.min.js';
  var ID_RE = /^[0-9]{4,20}$/;

  var state = {
    started: false,
    ready: false,
    config: emptyConfig(),
    queue: [],
    lastDemoAt: 0,
    lastClickAt: { phone: 0, email: 0 }
  };

  function emptyConfig() {
    return {
      metaPixelId: '',
      linkedInPartnerId: '',
      linkedInConversionDemo: '',
      linkedInConversionContact: ''
    };
  }

  function cleanId(value) {
    if (value == null) return '';
    var text = String(value).trim();
    return ID_RE.test(text) ? text : '';
  }

  function sanitize(raw) {
    raw = raw || {};
    return {
      metaPixelId: cleanId(raw.metaPixelId),
      linkedInPartnerId: cleanId(raw.linkedInPartnerId),
      linkedInConversionDemo: cleanId(raw.linkedInConversionDemo),
      linkedInConversionContact: cleanId(raw.linkedInConversionContact)
    };
  }

  function hasConsent() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'granted';
    } catch (err) {
      return false;
    }
  }

  function pagePath() {
    var path = (window.location && window.location.pathname) || '/';
    return String(path).replace(/\/+$/, '') || '/';
  }

  function isDemoPage() {
    return /\/booking(?:\.html)?$/.test(pagePath());
  }

  function addScript(src) {
    var script = document.createElement('script');
    script.async = true;
    script.src = src;
    var first = document.getElementsByTagName('script')[0];
    if (first && first.parentNode) first.parentNode.insertBefore(script, first);
    else {
      var parent = document.head || document.documentElement;
      if (parent) parent.appendChild(script);
    }
  }

  function initMeta(pixelId) {
    if (window.__hcosMetaReady) return;
    if (!window.fbq) {
      var fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = fbq;
      window.fbq = fbq;
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];
      addScript(META_SRC);
    }
    window.fbq('init', pixelId);
    window.fbq('track', 'PageView');
    window.__hcosMetaReady = true;
  }

  function initLinkedIn(partnerId) {
    if (window.__hcosLinkedInReady) return;
    window._linkedin_partner_id = partnerId;
    window._linkedin_data_partner_ids = window._linkedin_data_partner_ids || [];
    window._linkedin_data_partner_ids.push(partnerId);
    if (!window.lintrk) {
      window.lintrk = function (action, payload) {
        window.lintrk.q.push([action, payload]);
      };
      window.lintrk.q = [];
    }
    addScript(LINKEDIN_SRC);
    window.__hcosLinkedInReady = true;
  }

  function metaTrack(eventName, params) {
    if (!state.config.metaPixelId || typeof window.fbq !== 'function') return;
    if (params) window.fbq('track', eventName, params);
    else window.fbq('track', eventName);
  }

  function linkedInConversion(id) {
    if (!id || id.length > 15 || typeof window.lintrk !== 'function') return;
    var conversionId = Number(id);
    if (!conversionId) return;
    window.lintrk('track', { conversion_id: conversionId });
  }

  function dispatch(item) {
    if (!hasConsent() || !state.ready) return;
    if (item.type === 'conversion') {
      if (item.demo) {
        metaTrack('Schedule');
        linkedInConversion(state.config.linkedInConversionDemo);
      } else {
        metaTrack('Lead');
        linkedInConversion(state.config.linkedInConversionContact);
      }
      return;
    }
    if (item.type === 'phone') metaTrack('Contact', { content_name: 'phone' });
    else if (item.type === 'email') metaTrack('Contact', { content_name: 'email' });
  }

  function enqueue(item) {
    if (!hasConsent()) return;
    if (!state.ready) {
      state.queue.push(item);
      return;
    }
    dispatch(item);
  }

  function flush() {
    var pending = state.queue;
    state.queue = [];
    for (var i = 0; i < pending.length; i++) dispatch(pending[i]);
  }

  function onDemoRequest() {
    if (!hasConsent()) return;
    var now = Date.now();
    if (now - state.lastDemoAt < 3000) return;
    state.lastDemoAt = now;
    enqueue({ type: 'conversion', demo: isDemoPage() });
  }

  function installWrap() {
    if (typeof window.hcosTrackDemoRequest !== 'function') return false;
    if (window.hcosTrackDemoRequest.__hcosMarketing) return true;
    var inner = window.hcosTrackDemoRequest;
    function wrapped() {
      var result;
      try {
        result = inner.apply(this, arguments);
      } catch (err) {
        try { onDemoRequest(); } catch (ignore) { /* keep the original error */ }
        throw err;
      }
      try { onDemoRequest(); } catch (ignore) { /* tracking must not break the page */ }
      return result;
    }
    wrapped.__hcosMarketing = true;
    window.hcosTrackDemoRequest = wrapped;
    return true;
  }

  function loadTags() {
    if (state.started || state.ready || !hasConsent()) return;
    state.started = true;
    var fetcher = window.fetch;
    if (typeof fetcher !== 'function') {
      state.started = false;
      return;
    }
    var pending;
    try {
      pending = fetcher.call(window, CONFIG_URL, {
        credentials: 'same-origin',
        cache: 'no-store'
      });
    } catch (err) {
      state.started = false;
      return;
    }
    Promise.resolve(pending).then(function (res) {
      if (!res || !res.ok) throw new Error('config');
      return res.json();
    }).then(function (raw) {
      if (!hasConsent()) {
        state.started = false;
        state.queue = [];
        return;
      }
      state.config = sanitize(raw);
      if (state.config.metaPixelId) {
        try { initMeta(state.config.metaPixelId); } catch (err) { /* skip Meta */ }
      }
      if (state.config.linkedInPartnerId) {
        try { initLinkedIn(state.config.linkedInPartnerId); } catch (err) { /* skip LinkedIn */ }
      }
      state.ready = true;
      flush();
    }).catch(function () {
      if (!state.ready) state.started = false;
    });
  }

  function onDenied() {
    state.queue = [];
    if (!state.ready) state.started = false;
  }

  function clickKind(href) {
    if (/^tel:/i.test(href)) return 'phone';
    if (/^mailto:/i.test(href)) return 'email';
    return '';
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('hcos:consent', function (event) {
      var decision = event && event.detail;
      if (decision === 'granted') loadTags();
      else if (decision === 'denied') onDenied();
    });

    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;
      var anchor = target.closest('a[href]');
      if (!anchor) return;
      var kind = clickKind(anchor.getAttribute('href') || '');
      if (!kind || !hasConsent()) return;
      var now = Date.now();
      if (now - state.lastClickAt[kind] < 1000) return;
      state.lastClickAt[kind] = now;
      enqueue({ type: kind });
    }, true);
  }

  if (hasConsent()) loadTags();

  if (!installWrap()) {
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      if (installWrap() || tries > 50) clearInterval(timer);
    }, 100);
    if (timer && typeof timer.unref === 'function') timer.unref();
  }
})();
