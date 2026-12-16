/*
 * HomecareOS first-touch attribution and demo booking tracking.
 *
 * On the first page view of a tab session, store the landing page, the
 * document referrer and any UTM parameters in sessionStorage (key
 * hcos_first_touch). sessionStorage lasts only for the tab and is not a
 * cookie. localStorage is not used, so this does not depend on, or bypass,
 * the cookie-consent choice. Google Analytics / Ads cookies still follow
 * Consent Mode v2: demo_booked is sent through gtag, which honours the
 * consent defaults in partials/gtag.html.
 *
 * Calendly URL parameters:
 *   utm_source, utm_medium, utm_campaign, utm_content and utm_term are
 *   copied from the first-touch record onto the embed (and any calendly.com
 *   link or popup).
 *   If utm_content is empty, the landing page path is sent as utm_content
 *   (for example "/pricing.html").
 *   If utm_content is already set (for example an email CTA such as
 *   cta-primary), the landing page is sent as salesforce_uuid=lp:{path}
 *   so the original campaign content is preserved and Calendly still
 *   stores the landing page. salesforce_uuid is a pass-through field
 *   Calendly accepts on the embed URL; we do not use Salesforce.
 *
 * On calendly.event_scheduled (booking.html embed, or a popup), this file
 * fires a GA4 event named demo_booked (page_location, landing_page,
 * referrer, and the UTMs) and then the existing Google Ads conversion
 * via window.hcosTrackDemoRequest.
 */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'hcos_first_touch';
  var CALENDLY_BASE = 'https://calendly.com/psychemeta/15min';
  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var ATTR_KEYS = UTM_KEYS.concat(['utm_id', 'gclid', 'gbraid', 'wbraid']);
  var lastBookedAt = 0;
  var memoryTouch = null;

  function nowLocation() {
    var loc = (root.location) || { pathname: '/', search: '', href: '' };
    return loc;
  }

  function landingPath() {
    var loc = nowLocation();
    var path = loc.pathname || '/';
    if (!path) path = '/';
    return path;
  }

  function readStore() {
    if (memoryTouch) return memoryTouch;
    try {
      var raw = root.sessionStorage && root.sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        memoryTouch = JSON.parse(raw);
        return memoryTouch;
      }
    } catch (err) { /* private mode or blocked storage */ }
    return null;
  }

  function writeStore(value) {
    memoryTouch = value;
    try {
      if (root.sessionStorage) {
        root.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
      }
    } catch (err) { /* keep the in-memory copy only */ }
  }

  function captureFromLocation(loc, referrer) {
    loc = loc || nowLocation();
    var search = '';
    try {
      search = loc.search || '';
    } catch (err) { search = ''; }
    var params;
    try {
      params = new URLSearchParams(search);
    } catch (err) {
      params = { get: function () { return null; } };
    }
    var touch = {
      landing_page: (loc.pathname || '/') || '/',
      referrer: referrer == null ? String((root.document && root.document.referrer) || '') : String(referrer || '')
    };
    ATTR_KEYS.forEach(function (key) {
      var value = params.get ? params.get(key) : null;
      if (value) touch[key] = value;
    });
    return touch;
  }

  function captureFirstTouch(loc, referrer) {
    var existing = readStore();
    if (existing && existing.landing_page) return existing;
    var touch = captureFromLocation(loc, referrer);
    writeStore(touch);
    return touch;
  }

  function getFirstTouch() {
    return captureFirstTouch();
  }

  function calendlyUrl(base) {
    var touch = getFirstTouch();
    var start = base || CALENDLY_BASE;
    var url;
    try {
      url = new URL(start, (nowLocation().href) || 'https://www.homecareos.co.uk/');
    } catch (err) {
      url = new URL(CALENDLY_BASE);
    }
    UTM_KEYS.forEach(function (key) {
      if (touch[key] && !url.searchParams.get(key)) {
        url.searchParams.set(key, touch[key]);
      }
    });
    var landing = touch.landing_page || '/';
    if (!url.searchParams.get('utm_content')) {
      url.searchParams.set('utm_content', landing);
    } else if (landing && !url.searchParams.get('salesforce_uuid')) {
      url.searchParams.set('salesforce_uuid', 'lp:' + landing);
    }
    return url.toString();
  }

  function decorateCalendlyTargets(doc) {
    doc = doc || root.document;
    if (!doc) return;
    var widgets = doc.querySelectorAll('.calendly-inline-widget[data-url]');
    for (var i = 0; i < widgets.length; i++) {
      var current = widgets[i].getAttribute('data-url') || CALENDLY_BASE;
      widgets[i].setAttribute('data-url', calendlyUrl(current));
    }
    var links = doc.querySelectorAll('a[href]');
    for (var j = 0; j < links.length; j++) {
      var href = links[j].getAttribute('href') || '';
      if (href.indexOf('calendly.com') === -1) continue;
      try {
        var abs = new URL(href, nowLocation().href || 'https://www.homecareos.co.uk/');
        if (abs.hostname !== 'calendly.com') continue;
        links[j].setAttribute('href', calendlyUrl(abs.toString()));
      } catch (err) { /* ignore bad hrefs */ }
    }
  }

  function eventPayload() {
    var touch = getFirstTouch();
    var loc = nowLocation();
    return {
      page_location: loc.href || '',
      landing_page: touch.landing_page || '',
      referrer: touch.referrer || (root.document && root.document.referrer) || '',
      utm_source: touch.utm_source || '',
      utm_medium: touch.utm_medium || '',
      utm_campaign: touch.utm_campaign || '',
      utm_content: touch.utm_content || '',
      utm_term: touch.utm_term || ''
    };
  }

  function trackDemoBooked() {
    var now = Date.now();
    if (now - lastBookedAt < 3000) return false;
    lastBookedAt = now;
    if (typeof root.__loadGTM === 'function') root.__loadGTM();
    var payload = eventPayload();
    if (typeof root.gtag === 'function') {
      root.gtag('event', 'demo_booked', payload);
    }
    if (typeof root.hcosTrackDemoRequest === 'function') {
      root.hcosTrackDemoRequest();
    }
    return payload;
  }

  function onCalendlyMessage(event) {
    if (!event || event.origin !== 'https://calendly.com') return false;
    var data = event.data || {};
    if (data.event !== 'calendly.event_scheduled') return false;
    return trackDemoBooked();
  }

  function resetForTests() {
    lastBookedAt = 0;
    memoryTouch = null;
    try {
      if (root.sessionStorage) root.sessionStorage.removeItem(STORAGE_KEY);
    } catch (err) { /* ignore */ }
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    CALENDLY_BASE: CALENDLY_BASE,
    captureFirstTouch: captureFirstTouch,
    getFirstTouch: getFirstTouch,
    calendlyUrl: calendlyUrl,
    decorateCalendlyTargets: decorateCalendlyTargets,
    trackDemoBooked: trackDemoBooked,
    onCalendlyMessage: onCalendlyMessage,
    eventPayload: eventPayload,
    resetForTests: resetForTests
  };

  root.hcosAttribution = api;
  root.hcosCalendlyUrl = calendlyUrl;

  captureFirstTouch();

  if (root.addEventListener) {
    root.addEventListener('message', onCalendlyMessage);
    if (root.document && root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', function () {
        decorateCalendlyTargets();
      });
    } else if (root.document) {
      decorateCalendlyTargets();
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : global);
