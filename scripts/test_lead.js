const assert = require('node:assert/strict');
const vm = require('node:vm');
const code = require('node:fs').readFileSync(__dirname + '/../js/ads.js','utf8');
for (const pathname of ['/booking.html','/contact.html']) {
  for (const consent of ['granted','denied',null,'blocked']) {
    const calls = [];
    let message;
    const window = {
      location: {pathname},
      addEventListener(name, fn) { if (name === 'message') message = fn; },
      localStorage: {getItem(key) {
        if (consent === 'blocked') throw Error('private');
        return key === 'hcos_cookie_consent' ? consent : null;
      }},
      gtag(...args) { calls.push(args); }
    };
    vm.runInNewContext(code, {window, document:{readyState:'loading',addEventListener(){}}});
    const data = {event:'calendly.event_scheduled'};
    message({origin:'https://example.org', data});
    assert.equal(calls.length,0);
    for (let i=0;i<2;i++) {
      message({origin:'https://calendly.com', data});
      if (pathname === '/contact.html') window.hcosTrackDemoRequest();
    }
    assert.equal(calls.length, consent === 'granted' ? 2 : 1);
    assert.equal(calls[0][1], 'conversion');
    if (consent === 'granted') {
      assert.equal(calls[1][1], 'generate_lead');
      assert.equal(calls[1][2].method, pathname.slice(1,-5));
    }
  }
}
console.log('Lead consent, routing and duplicate checks passed');
