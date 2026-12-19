// Run with node scripts/test_pricing_guide.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(__dirname + '/../' + file, 'utf8');
const scope = {};
scope.window = scope;
vm.runInNewContext(read('js/pricing.js'), scope);
const guide = read('blog/per-carer-pricing-home-care-software.html');
const rows = [...guide.matchAll(/<th scope="row">(\d+) \+ (\d+)<\/th><td>£(\d+)<\/td><td>£(\d+)<\/td>/g)];
assert.equal(rows.length, 3);
for (const row of rows) {
  const [carers, office, monthly, loginBill] = row.slice(1).map(Number);
  assert.equal(monthly, scope.HomecareOSPricing.quote({carers}).monthly);
  assert.equal(loginBill, 10 * (carers + office));
}
const schemas = [...guide.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  .map(m => JSON.parse(m[1]));
for (const q of schemas.find(s => s['@type'] === 'FAQPage').mainEntity) {
  assert(guide.includes('<h3>' + q.name + '</h3>'));
  assert(guide.includes('<p>' + q.acceptedAnswer.text + '</p>'));
}
assert(read('blog/birdie-alternatives-uk-home-care-software.html').includes('id="rota-cost"'));
console.log('Pricing examples, FAQ parity and rota link passed');
