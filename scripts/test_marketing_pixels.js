#!/usr/bin/env node
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.resolve(__dirname, '..');
var PIXEL_SRC = fs.readFileSync(path.join(ROOT, 'js/marketing-pixels.js'), 'utf8');
var CONSENT_SRC = fs.readFileSync(path.join(ROOT, 'cookie-consent.js'), 'utf8');
var ADS_SRC = fs.readFileSync(path.join(ROOT, 'js/ads.js'), 'utf8');
var CONFIG = require(path.join(ROOT, 'api/tracking-config.js'));

var META_HOSTS = ['connect.facebook.net', 'facebook.com', 'fbcdn.net'];
var LINKEDIN_HOSTS = ['licdn.com', 'linkedin.com', 'adsymptotic.com', 'oribi.io', 'bizographics.com'];

function storage() {
  var data = Object.create(null);
  return {
    getItem: function (key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem: function (key, value) { data[key] = String(value); },
    removeItem: function (key) { delete data[key]; }
  };
}

function element(tag) {
  var el = {
    tagName: String(tag).toUpperCase(),
    children: [],
    attrs: {},
    className: '',
    textContent: '',
    innerHTML: '',
    parentNode: null,
    async: false,
    src: '',
    id: '',
    type: '',
    _listeners: {},
    _buttons: null,
    style: {},
    setAttribute: function (key, value) {
      el.attrs[key] = String(value);
      if (key === 'src') el.src = String(value);
      if (key === 'id') el.id = String(value);
    },
    getAttribute: function (key) {
      return Object.prototype.hasOwnProperty.call(el.attrs, key) ? el.attrs[key] : null;
    },
    appendChild: function (child) {
      child.parentNode = el;
      el.children.push(child);
      return child;
    },
    insertBefore: function (child) {
      child.parentNode = el;
      el.children.unshift(child);
      return child;
    },
    removeChild: function (child) {
      el.children = el.children.filter(function (item) { return item !== child; });
      child.parentNode = null;
    },
    addEventListener: function (type, fn) {
      (el._listeners[type] = el._listeners[type] || []).push(fn);
    },
    classList: {
      add: function (name) { el.className += ' ' + name; },
      remove: function (name) { el.className = el.className.split(name).join(''); }
    },
    querySelector: function (sel) {
      if (sel !== '[data-hcos-accept]' && sel !== '[data-hcos-reject]') return null;
      if (!el._buttons) el._buttons = {};
      if (!el._buttons[sel]) el._buttons[sel] = element('button');
      return el._buttons[sel];
    }
  };
  return el;
}

function walk(el, tag, found) {
  if (!el) return;
  if (el.tagName === tag) found.push(el);
  (el.children || []).forEach(function (child) { walk(child, tag, found); });
}

function createEnv(options) {
  options = options || {};
  var store = options.storage || storage();
  var fetchCalls = [];
  var fetchGate = { pending: null };
  var gtagEvents = [];
  var gtmLoads = 0;
  var head = element('head');
  var body = element('body');
  var root = element('html');
  var firstScript = element('script');
  head.appendChild(firstScript);
  root.appendChild(head);
  root.appendChild(body);

  var document = {
    readyState: 'complete',
    head: head,
    body: body,
    documentElement: root,
    referrer: '',
    _listeners: {},
    createElement: function (tag) { return element(tag); },
    getElementById: function () { return null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    getElementsByTagName: function (tag) {
      var found = [];
      walk(root, String(tag).toUpperCase(), found);
      return found;
    },
    addEventListener: function (type, fn) {
      (document._listeners[type] = document._listeners[type] || []).push(fn);
    },
    dispatchEvent: function (event) {
      (document._listeners[event.type] || []).slice().forEach(function (fn) { fn(event); });
      return true;
    }
  };

  var location = {
    pathname: options.pathname || '/contact.html',
    search: options.search || '',
    href: options.href || 'https://www.homecareos.co.uk/contact.html'
  };

  var sandbox = {
    window: null,
    document: document,
    localStorage: store,
    location: location,
    URL: URL,
    URLSearchParams: URLSearchParams,
    Promise: Promise,
    Date: Date,
    Number: Number,
    String: String,
    setTimeout: function () { return 0; },
    clearTimeout: function () {},
    setInterval: function () { return { unref: function () {} }; },
    clearInterval: function () {},
    requestAnimationFrame: function (fn) { fn(); },
    CustomEvent: function CustomEvent(type, params) {
      this.type = type;
      this.detail = params && params.detail;
    },
    console: console,
    fetch: function (url) {
      fetchCalls.push(String(url));
      var gate = {};
      gate.promise = new Promise(function (resolve) { gate.resolve = resolve; });
      fetchGate.pending = gate;
      return gate.promise;
    },
    gtag: function () { gtagEvents.push(Array.prototype.slice.call(arguments)); },
    __loadGTM: function () { gtmLoads += 1; }
  };
  sandbox.window = sandbox;
  sandbox.localStorage = store;
  sandbox.window.localStorage = store;
  sandbox.window.location = location;
  sandbox.window.fetch = sandbox.fetch;
  sandbox.addEventListener = function (type, fn) {
    (sandbox._listeners[type] = sandbox._listeners[type] || []).push(fn);
  };
  sandbox._listeners = {};

  return {
    sandbox: sandbox,
    store: store,
    fetchCalls: fetchCalls,
    fetchGate: fetchGate,
    gtagEvents: gtagEvents,
    gtmLoads: function () { return gtmLoads; },
    scriptSrcs: function () {
      return document.getElementsByTagName('script').map(function (script) { return script.src || ''; }).filter(Boolean);
    },
    thirdPartySrcs: function () {
      return this.scriptSrcs().filter(isMetaOrLinkedIn);
    },
    bannerText: function () {
      return body.children.map(function (child) { return child.innerHTML || ''; }).join('\n');
    },
    clickBanner: function (which) {
      var banner = body.children[body.children.length - 1];
      assert(banner && banner._buttons, 'cookie banner was not built');
      var button = banner._buttons[which === 'reject' ? '[data-hcos-reject]' : '[data-hcos-accept]'];
      assert(button, 'banner button missing');
      var clicks = button._listeners.click || [];
      assert(clicks.length, 'banner button has no click handler');
      clicks[0]();
    },
    fireClick: function (href) {
      var event = {
        preventDefault: function () {},
        target: {
          closest: function (sel) {
            if (sel && sel.indexOf('manage-cookies') !== -1) return null;
            return {
              href: href,
              getAttribute: function () { return href; },
              setAttribute: function () {}
            };
          }
        }
      };
      (document._listeners.click || []).forEach(function (fn) { fn(event); });
    },
    grant: function () {
      store.setItem('hcos_cookie_consent', 'granted');
      document.dispatchEvent({ type: 'hcos:consent', detail: 'granted' });
    },
    deny: function () {
      store.setItem('hcos_cookie_consent', 'denied');
      document.dispatchEvent({ type: 'hcos:consent', detail: 'denied' });
    }
  };
}

function isMetaOrLinkedIn(value) {
  var text = String(value);
  return META_HOSTS.concat(LINKEDIN_HOSTS).some(function (host) { return text.indexOf(host) !== -1; });
}

function run(src, env) {
  vm.runInNewContext(src, env.sandbox, { filename: 'page.js' });
}

function loadPixels(options) {
  var env = createEnv(options);
  if (options && options.consent) env.store.setItem('hcos_cookie_consent', options.consent);
  if (!options || options.track !== false) {
    var calls = 0;
    env.sandbox.hcosTrackDemoRequest = function () { calls += 1; };
    env.demoCalls = function () { return calls; };
  }
  run(PIXEL_SRC, env);
  return env;
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

function queued(fbq) {
  return ((fbq && fbq.queue) || []).map(function (args) {
    return plain(Array.prototype.slice.call(args));
  });
}

function trackNames(fbq) {
  return queued(fbq).filter(function (args) { return args[0] === 'track'; }).map(function (args) { return args[1]; });
}

function linkedInQueue(win) {
  return plain((win.lintrk && win.lintrk.q) || []);
}

async function settle(env, body) {
  assert(env.fetchGate.pending, 'expected a request to /api/tracking-config');
  env.fetchGate.pending.resolve({
    ok: true,
    json: function () { return Promise.resolve(body || {}); }
  });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
}

var tests = [];
function test(name, fn) { tests.push({ name: name, fn: fn }); }

test('config route returns empty strings when env vars are missing or not numeric', function () {
  assert.deepStrictEqual(CONFIG.publicConfig({}), {
    metaPixelId: '',
    linkedInPartnerId: '',
    linkedInConversionDemo: '',
    linkedInConversionContact: ''
  });
  assert.strictEqual(CONFIG.publicConfig({ META_PIXEL_ID: 'nope' }).metaPixelId, '');
  assert.strictEqual(CONFIG.publicConfig({ META_PIXEL_ID: '  123456789012345  ' }).metaPixelId, '123456789012345');
  assert.strictEqual(CONFIG.publicConfig({
    META_PIXEL_ID: 'bad',
    NEXT_PUBLIC_META_PIXEL_ID: '5555666677'
  }).metaPixelId, '5555666677');
  assert.strictEqual(CONFIG.publicConfig({
    META_PIXEL_ID: '1111222233',
    NEXT_PUBLIC_META_PIXEL_ID: '9999888877'
  }).metaPixelId, '1111222233');
  assert.strictEqual(CONFIG.publicConfig({
    LINKEDIN_PARTNER_ID: '',
    NEXT_PUBLIC_LINKEDIN_PARTNER_ID: '445566'
  }).linkedInPartnerId, '445566');
  assert.strictEqual(CONFIG.publicConfig({ LINKEDIN_CONVERSION_DEMO: '778899' }).linkedInConversionDemo, '778899');
  assert.strictEqual(CONFIG.publicConfig({ LINKEDIN_CONVERSION_CONTACT: '101010' }).linkedInConversionContact, '101010');
  var leaked = CONFIG.publicConfig({ SUPER_SECRET: 'do-not-leak', META_PIXEL_ID: '123456' });
  assert.strictEqual(JSON.stringify(leaked).indexOf('do-not-leak'), -1);
  assert.strictEqual(Object.keys(leaked).length, 4);
});

test('config handler answers JSON and does not cache', function () {
  var previous = process.env.META_PIXEL_ID;
  process.env.META_PIXEL_ID = '1234567890';
  var sent = null;
  var headers = {};
  CONFIG({ method: 'GET' }, {
    setHeader: function (key, value) { headers[key] = value; },
    status: function (code) { this.statusCode = code; return this; },
    json: function (body) { sent = body; }
  });
  if (previous == null) delete process.env.META_PIXEL_ID;
  else process.env.META_PIXEL_ID = previous;
  assert.strictEqual(sent.metaPixelId, '1234567890');
  assert.strictEqual(headers['Cache-Control'], 'private, no-store');
  assert.strictEqual(headers['Content-Type'], 'application/json; charset=utf-8');
});

test('no Meta or LinkedIn request before a choice, on reject, or without a fetch', function () {
  var undecided = loadPixels();
  assert.deepStrictEqual(undecided.fetchCalls, []);
  assert.deepStrictEqual(undecided.thirdPartySrcs(), []);

  var rejected = loadPixels({ consent: 'denied' });
  rejected.deny();
  assert.deepStrictEqual(rejected.fetchCalls, []);
  assert.deepStrictEqual(rejected.thirdPartySrcs(), []);
  rejected.sandbox.hcosTrackDemoRequest();
  rejected.fireClick('tel:02079460000');
  assert.deepStrictEqual(rejected.thirdPartySrcs(), []);
});

test('accept with empty config fetches once and loads neither tag', async function () {
  var env = loadPixels();
  env.grant();
  assert.deepStrictEqual(env.fetchCalls, ['/api/tracking-config']);
  await settle(env, {
    metaPixelId: '',
    linkedInPartnerId: '',
    linkedInConversionDemo: '',
    linkedInConversionContact: ''
  });
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
  assert.strictEqual(env.sandbox.fbq, undefined);
  assert.strictEqual(env.sandbox.lintrk, undefined);
  env.sandbox.hcosTrackDemoRequest();
  assert.strictEqual(env.demoCalls(), 1);
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
});

test('invalid IDs are ignored and do not throw', async function () {
  var env = loadPixels({ consent: 'granted' });
  assert.deepStrictEqual(env.fetchCalls, ['/api/tracking-config']);
  await settle(env, {
    metaPixelId: '<script>',
    linkedInPartnerId: 'abc',
    linkedInConversionDemo: '12',
    linkedInConversionContact: 'nope'
  });
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
});

test('accept loads both tags and a booking sends Schedule plus the LinkedIn demo conversion', async function () {
  var env = loadPixels({
    consent: 'granted',
    pathname: '/booking.html',
    href: 'https://www.homecareos.co.uk/booking.html'
  });
  await settle(env, {
    metaPixelId: '123456789012345',
    linkedInPartnerId: '445566',
    linkedInConversionDemo: '778899',
    linkedInConversionContact: '101010'
  });
  assert.deepStrictEqual(env.thirdPartySrcs().sort(), [
    'https://connect.facebook.net/en_US/fbevents.js',
    'https://snap.licdn.com/li.lms-analytics/insight.min.js'
  ]);
  assert.strictEqual(env.sandbox._linkedin_partner_id, '445566');
  var before = queued(env.sandbox.fbq);
  assert.deepStrictEqual(before[0], ['init', '123456789012345']);
  assert.deepStrictEqual(before[1], ['track', 'PageView']);
  env.sandbox.hcosTrackDemoRequest();
  env.sandbox.hcosTrackDemoRequest();
  assert.strictEqual(trackNames(env.sandbox.fbq).join(','), 'PageView,Schedule');
  assert.strictEqual(env.demoCalls(), 2);
  assert.deepStrictEqual(linkedInQueue(env.sandbox), [
    ['track', { conversion_id: 778899 }]
  ]);
});

test('a contact success sends Lead and the LinkedIn contact conversion, not Schedule', async function () {
  var env = loadPixels({ consent: 'granted', pathname: '/contact' });
  await settle(env, {
    metaPixelId: '123456789012345',
    linkedInPartnerId: '445566',
    linkedInConversionDemo: '778899',
    linkedInConversionContact: '101010'
  });
  env.sandbox.hcosTrackDemoRequest();
  var names = trackNames(env.sandbox.fbq);
  assert.ok(names.indexOf('Lead') !== -1);
  assert.ok(names.indexOf('Schedule') === -1);
  assert.deepStrictEqual(linkedInQueue(env.sandbox), [
    ['track', { conversion_id: 101010 }]
  ]);
});

test('LinkedIn page tag loads without conversion IDs and does not send a conversion', async function () {
  var env = loadPixels({ consent: 'granted', pathname: '/booking' });
  await settle(env, { metaPixelId: '', linkedInPartnerId: '445566' });
  assert.deepStrictEqual(env.thirdPartySrcs(), [
    'https://snap.licdn.com/li.lms-analytics/insight.min.js'
  ]);
  env.sandbox.hcosTrackDemoRequest();
  assert.deepStrictEqual(linkedInQueue(env.sandbox), []);
  assert.strictEqual(env.sandbox.fbq, undefined);
});

test('phone and email clicks send Meta Contact without the address', async function () {
  var env = loadPixels({ consent: 'granted' });
  await settle(env, { metaPixelId: '123456789012345', linkedInPartnerId: '445566' });
  env.fireClick('tel:02079460000');
  env.fireClick('mailto:hello@homecareos.co.uk');
  var tracks = queued(env.sandbox.fbq).filter(function (args) { return args[0] === 'track' && args[1] === 'Contact'; });
  assert.strictEqual(tracks.length, 2);
  assert.deepStrictEqual(plain(tracks[0][2]), { content_name: 'phone' });
  assert.deepStrictEqual(plain(tracks[1][2]), { content_name: 'email' });
  var dumped = JSON.stringify(queued(env.sandbox.fbq));
  assert.ok(dumped.indexOf('02079460000') === -1);
  assert.ok(dumped.indexOf('hello@homecareos.co.uk') === -1);
  assert.deepStrictEqual(linkedInQueue(env.sandbox), []);
});

test('a conversion that happens while config is loading is sent after the tags are ready', async function () {
  var env = loadPixels({ consent: 'granted', pathname: '/booking.html' });
  env.sandbox.hcosTrackDemoRequest();
  assert.strictEqual(env.sandbox.fbq, undefined);
  await settle(env, {
    metaPixelId: '123456789012345',
    linkedInPartnerId: '445566',
    linkedInConversionDemo: '778899'
  });
  assert.ok(trackNames(env.sandbox.fbq).indexOf('Schedule') !== -1);
  assert.deepStrictEqual(linkedInQueue(env.sandbox), [
    ['track', { conversion_id: 778899 }]
  ]);
});

test('a conversion before consent is not flushed when the visitor later accepts', async function () {
  var env = loadPixels({ pathname: '/booking.html' });
  env.sandbox.hcosTrackDemoRequest();
  env.grant();
  await settle(env, {
    metaPixelId: '123456789012345',
    linkedInPartnerId: '445566',
    linkedInConversionDemo: '778899'
  });
  assert.strictEqual(trackNames(env.sandbox.fbq).join(','), 'PageView');
  assert.deepStrictEqual(linkedInQueue(env.sandbox), []);
});

test('reject while config is loading does not inject tags, and a later accept does', async function () {
  var env = loadPixels();
  env.grant();
  var first = env.fetchGate.pending;
  env.deny();
  first.resolve({
    ok: true,
    json: function () {
      return Promise.resolve({ metaPixelId: '123456789012345', linkedInPartnerId: '445566' });
    }
  });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
  env.grant();
  assert.strictEqual(env.fetchCalls.length, 2);
  await settle(env, { metaPixelId: '123456789012345', linkedInPartnerId: '445566' });
  assert.strictEqual(env.thirdPartySrcs().length, 2);
});

test('a failed config request does not throw and can be retried from Manage cookies', async function () {
  var env = loadPixels({ consent: 'granted' });
  env.fetchGate.pending.resolve({ ok: false });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
  env.grant();
  assert.strictEqual(env.fetchCalls.length, 2);
  await settle(env, { metaPixelId: '123456789012345' });
  assert.deepStrictEqual(env.thirdPartySrcs(), ['https://connect.facebook.net/en_US/fbevents.js']);
});

test('banner names Meta and LinkedIn, and accept is what loads the tags', async function () {
  var env = createEnv({ pathname: '/booking.html', href: 'https://www.homecareos.co.uk/booking.html' });
  run(CONSENT_SRC, env);
  run(ADS_SRC, env);
  run(PIXEL_SRC, env);
  assert.ok(env.bannerText().indexOf('Meta Pixel') !== -1);
  assert.ok(env.bannerText().indexOf('LinkedIn Insight Tag') !== -1);
  assert.deepStrictEqual(env.fetchCalls, []);
  assert.deepStrictEqual(env.thirdPartySrcs(), []);
  env.clickBanner('reject');
  assert.strictEqual(env.store.getItem('hcos_cookie_consent'), 'denied');
  assert.deepStrictEqual(env.fetchCalls, []);
  env.store.removeItem('hcos_cookie_consent');
  var again = createEnv({ pathname: '/contact.html', href: 'https://www.homecareos.co.uk/contact.html' });
  run(CONSENT_SRC, again);
  run(ADS_SRC, again);
  run(PIXEL_SRC, again);
  again.clickBanner('accept');
  assert.strictEqual(again.store.getItem('hcos_cookie_consent'), 'granted');
  assert.deepStrictEqual(again.fetchCalls, ['/api/tracking-config']);
  await settle(again, {
    metaPixelId: '123456789012345',
    linkedInPartnerId: '445566',
    linkedInConversionContact: '101010'
  });
  assert.strictEqual(again.thirdPartySrcs().length, 2);
  again.sandbox.hcosTrackDemoRequest();
  assert.ok(trackNames(again.sandbox.fbq).indexOf('Lead') !== -1);
  var google = again.gtagEvents.filter(function (args) { return args[0] === 'event' && args[1] === 'conversion'; });
  assert.strictEqual(google.length, 1);
  assert.strictEqual(google[0][2].send_to, 'AW-18012658601/jZp7CNWB954dEKm3jY1D');
  again.fireClick('tel:02079460000');
  var calls = again.gtagEvents.filter(function (args) { return args[1] === 'click_to_call'; });
  assert.strictEqual(calls.length, 1);
});

test('Manage cookies can grant after an earlier reject', async function () {
  var env = createEnv();
  env.store.setItem('hcos_cookie_consent', 'denied');
  run(CONSENT_SRC, env);
  run(PIXEL_SRC, env);
  assert.strictEqual(env.bannerText(), '');
  var opener = (env.sandbox.document._listeners.click || [])[0];
  opener({
    preventDefault: function () {},
    target: { closest: function () { return {}; } }
  });
  env.clickBanner('accept');
  assert.strictEqual(env.store.getItem('hcos_cookie_consent'), 'granted');
  assert.deepStrictEqual(env.fetchCalls, ['/api/tracking-config']);
  await settle(env, { metaPixelId: '123456789012345' });
  assert.deepStrictEqual(env.thirdPartySrcs(), ['https://connect.facebook.net/en_US/fbevents.js']);
});

test('pages, privacy copy, and CSP keep Google tags and allow Meta and LinkedIn', function () {
  var gtag = fs.readFileSync(path.join(ROOT, 'partials/gtag.html'), 'utf8');
  assert.ok(gtag.indexOf("gtag('config', 'G-6GD4NJK9LZ')") !== -1);
  assert.ok(gtag.indexOf("gtag('config', 'AW-18012658601'") !== -1);
  assert.ok(gtag.indexOf('https://www.googletagmanager.com/gtag/js?id=G-6GD4NJK9LZ') !== -1);
  assert.ok(gtag.indexOf('/js/attribution.js?v=20261205a') !== -1);
  assert.ok(gtag.indexOf('/js/ads.js?v=20261205a') !== -1);
  var attrAt = gtag.indexOf('/js/attribution.js?v=20261205a');
  var cookieAt = gtag.indexOf('/cookie-consent.js?v=20261207');
  var adsAt = gtag.indexOf('/js/ads.js?v=20261205a');
  var pixelsAt = gtag.indexOf('/js/marketing-pixels.js?v=20261207');
  assert.ok(attrAt !== -1 && cookieAt > attrAt && adsAt > cookieAt && pixelsAt > adsAt);

  var privacy = fs.readFileSync(path.join(ROOT, 'privacy.html'), 'utf8');
  var cookiesAt = privacy.indexOf('id="cookies"');
  var cookies = privacy.slice(cookiesAt, privacy.indexOf('id="cookies"') + 8000);
  assert.ok(cookies.indexOf('Meta Pixel') !== -1);
  assert.ok(cookies.indexOf('LinkedIn Insight Tag') !== -1);
  assert.ok(cookies.indexOf('only after you accept') !== -1);
  ['free', 'VAT', 'market leader', 'market-leading'].forEach(function (banned) {
    assert.strictEqual(cookies.toLowerCase().indexOf(banned), -1, banned);
  });
  assert.strictEqual(/\bAI\b/.test(cookies), false);

  var vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  var csp = vercel.headers[1].headers.filter(function (header) {
    return header.key === 'Content-Security-Policy';
  })[0].value;
  function directive(name) {
    var match = csp.split(';').map(function (part) { return part.trim(); }).filter(function (part) {
      return part.indexOf(name + ' ') === 0;
    })[0];
    assert(match, name);
    return match;
  }
  ['https://connect.facebook.net', 'https://snap.licdn.com', 'https://*.ads.linkedin.com'].forEach(function (host) {
    assert.ok(directive('script-src').indexOf(host) !== -1, host);
  });
  ['https://www.facebook.com', 'https://*.ads.linkedin.com', 'https://www.linkedin.com'].forEach(function (host) {
    assert.ok(directive('img-src').indexOf(host) !== -1, host);
    assert.ok(directive('connect-src').indexOf(host) !== -1, host);
  });
  assert.ok(directive('frame-src').indexOf('https://www.facebook.com') !== -1);
  assert.ok(directive('form-action').indexOf('https://www.facebook.com') !== -1);
  assert.ok(directive('script-src').indexOf('https://www.googletagmanager.com') !== -1);
  assert.ok(csp.indexOf('G-BTQ05JC7WZ') === -1);

  assert.ok(ADS_SRC.indexOf('connect.facebook.net') === -1);
  assert.ok(ADS_SRC.indexOf('AW-18012658601/jZp7CNWB954dEKm3jY1D') !== -1);

  var stale = [];
  var missing = [];
  function scan(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      if (entry.name === '.git' || entry.name === 'node_modules') return;
      var full = path.join(dir, entry.name);
      if (entry.isDirectory()) scan(full);
      else if (entry.name.endsWith('.html')) {
        var html = fs.readFileSync(full, 'utf8');
        if (html.indexOf('cookie-consent.js') === -1) return;
        if (html.indexOf('cookie-consent.js?v=20261127') !== -1) stale.push(full);
        if (html.indexOf('/js/marketing-pixels.js?v=20261207') === -1) missing.push(full);
        if (html.indexOf('G-6GD4NJK9LZ') === -1 || html.indexOf('AW-18012658601') === -1) {
          missing.push(full + ' (google tag)');
        }
      }
    });
  }
  scan(ROOT);
  assert.deepStrictEqual(stale, []);
  assert.deepStrictEqual(missing, []);
});

async function main() {
  var failures = 0;
  for (var i = 0; i < tests.length; i++) {
    try {
      await tests[i].fn();
      console.log('ok  -', tests[i].name);
    } catch (err) {
      failures += 1;
      console.log('FAIL -', tests[i].name);
      console.log(err && err.stack ? err.stack : err);
    }
  }
  if (failures) {
    console.log(failures + ' failed');
    process.exit(1);
  }
  console.log(tests.length + ' passed');
}

main();
