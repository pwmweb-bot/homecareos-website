#!/usr/bin/env node
'use strict';

var assert = require('assert');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var SOURCE = fs.readFileSync(path.resolve(__dirname, '../js/attribution.js'), 'utf8');

function mockSessionStorage() {
  var data = Object.create(null);
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; }
  };
}

function load(options) {
  options = options || {};
  var href = options.href || 'https://www.homecareos.co.uk/pricing.html?utm_source=resend&utm_medium=email&utm_campaign=prospect-email-1&utm_content=cta-primary';
  var url = new URL(href);
  var store = options.sessionStorage || mockSessionStorage();
  var events = [];
  var demoRequests = 0;
  var gtmLoads = 0;
  var listeners = [];
  var sandbox = {
    window: null,
    location: { pathname: url.pathname, search: url.search, href: href },
    document: { referrer: options.referrer || 'https://mail.example.com/', readyState: 'complete', querySelectorAll: function () { return []; } },
    sessionStorage: store,
    URL: URL,
    URLSearchParams: URLSearchParams,
    Date: Date,
    addEventListener: function (type, fn) { listeners.push({ type: type, fn: fn }); },
    gtag: function () { events.push(Array.prototype.slice.call(arguments)); },
    hcosTrackDemoRequest: function () { demoRequests += 1; },
    __loadGTM: function () { gtmLoads += 1; },
    module: { exports: {} },
    exports: {},
    console: console
  };
  sandbox.window = sandbox;
  sandbox.global = sandbox;
  sandbox.root = sandbox;
  vm.runInNewContext(SOURCE, sandbox, { filename: 'attribution.js' });
  return {
    api: sandbox.hcosAttribution || sandbox.module.exports,
    events: events,
    demoRequests: function () { return demoRequests; },
    gtmLoads: function () { return gtmLoads; },
    listeners: listeners,
    store: store,
    sandbox: sandbox
  };
}

var failures = 0;
function test(name, fn) {
  try {
    fn();
    console.log('ok  -', name);
  } catch (err) {
    failures += 1;
    console.log('FAIL -', name);
    console.log('     ', err.message);
  }
}

test('captures first-touch UTMs, landing page and referrer', function () {
  var ctx = load();
  var touch = ctx.api.getFirstTouch();
  assert.strictEqual(touch.landing_page, '/pricing.html');
  assert.strictEqual(touch.utm_source, 'resend');
  assert.strictEqual(touch.utm_medium, 'email');
  assert.strictEqual(touch.utm_campaign, 'prospect-email-1');
  assert.strictEqual(touch.utm_content, 'cta-primary');
  assert.strictEqual(touch.referrer, 'https://mail.example.com/');
});

test('does not overwrite first-touch on a later page', function () {
  var store = mockSessionStorage();
  load({ sessionStorage: store });
  var ctx2 = load({
    href: 'https://www.homecareos.co.uk/booking.html',
    sessionStorage: store,
    referrer: 'https://www.homecareos.co.uk/pricing.html'
  });
  var touch = ctx2.api.getFirstTouch();
  assert.strictEqual(touch.landing_page, '/pricing.html', 'landing should stay the first page');
  assert.strictEqual(touch.utm_campaign, 'prospect-email-1');
  assert.strictEqual(touch.utm_content, 'cta-primary');
});

test('puts landing page in utm_content when it is empty', function () {
  var ctx = load({
    href: 'https://www.homecareos.co.uk/compare-access.html?utm_source=google&utm_medium=organic'
  });
  var url = new URL(ctx.api.calendlyUrl());
  assert.strictEqual(url.searchParams.get('utm_source'), 'google');
  assert.strictEqual(url.searchParams.get('utm_medium'), 'organic');
  assert.strictEqual(url.searchParams.get('utm_content'), '/compare-access.html');
  assert.strictEqual(url.searchParams.get('salesforce_uuid'), null);
});

test('keeps utm_content and puts landing page in salesforce_uuid when content is taken', function () {
  var ctx = load();
  var url = new URL(ctx.api.calendlyUrl());
  assert.strictEqual(url.searchParams.get('utm_source'), 'resend');
  assert.strictEqual(url.searchParams.get('utm_campaign'), 'prospect-email-1');
  assert.strictEqual(url.searchParams.get('utm_content'), 'cta-primary');
  assert.strictEqual(url.searchParams.get('salesforce_uuid'), 'lp:/pricing.html');
});

test('calendly.event_scheduled fires demo_booked and the Ads conversion', function () {
  var ctx = load();
  var result = ctx.api.onCalendlyMessage({
    origin: 'https://calendly.com',
    data: { event: 'calendly.event_scheduled' }
  });
  assert.ok(result);
  assert.strictEqual(result.landing_page, '/pricing.html');
  assert.strictEqual(result.utm_content, 'cta-primary');
  assert.strictEqual(result.referrer, 'https://mail.example.com/');
  assert.ok(result.page_location.indexOf('/pricing.html') !== -1);
  assert.strictEqual(ctx.events.length, 1);
  assert.strictEqual(ctx.events[0][0], 'event');
  assert.strictEqual(ctx.events[0][1], 'demo_booked');
  assert.strictEqual(ctx.events[0][2].landing_page, '/pricing.html');
  assert.strictEqual(ctx.events[0][2].utm_campaign, 'prospect-email-1');
  assert.strictEqual(ctx.demoRequests(), 1);
  assert.strictEqual(ctx.gtmLoads(), 1);
});

test('ignores postMessages that are not a completed booking', function () {
  var ctx = load();
  assert.strictEqual(ctx.api.onCalendlyMessage({ origin: 'https://evil.example', data: { event: 'calendly.event_scheduled' } }), false);
  assert.strictEqual(ctx.api.onCalendlyMessage({ origin: 'https://calendly.com', data: { event: 'calendly.profile_page_viewed' } }), false);
  assert.strictEqual(ctx.events.length, 0);
  assert.strictEqual(ctx.demoRequests(), 0);
});

test('debounces a duplicate calendly.event_scheduled within 3 seconds', function () {
  var ctx = load();
  assert.ok(ctx.api.onCalendlyMessage({ origin: 'https://calendly.com', data: { event: 'calendly.event_scheduled' } }));
  assert.strictEqual(ctx.api.onCalendlyMessage({ origin: 'https://calendly.com', data: { event: 'calendly.event_scheduled' } }), false);
  assert.strictEqual(ctx.events.length, 1);
  assert.strictEqual(ctx.demoRequests(), 1);
});

console.log(failures ? '\n' + failures + ' failed' : '\nall tests passed');
process.exit(failures ? 1 : 0);
