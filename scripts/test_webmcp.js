// Run with node scripts/test_webmcp.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(__dirname + '/../' + file, 'utf8');
async function page(doc, nav) {
  const scope = vm.createContext({document: doc, navigator: nav, console});
  scope.window = scope;
  vm.runInContext(read('js/pricing.js'), scope);
  await vm.runInContext(read('js/quote-webmcp.js'), scope);
  return scope.HomecareOSPricing;
}
(async () => {
  for (const file of ['index.html','pricing.html']) {
    const html = read(file);
    const entities = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .flatMap(match => { const item = JSON.parse(match[1]); return item['@graph'] || item; });
    const offer = entities.find(item => item['@type'] === 'SoftwareApplication').offers[0];
    assert.equal(offer.priceSpecification.billingDuration, 'P1M');
    assert.equal(offer.priceSpecification.price, offer.price);
    assert.equal(offer.priceSpecification.valueAddedTaxIncluded, false);
    assert.match(html, /src="\/js\/pricing\.js[^"]+"[^>]*><\/script>\s*<script defer src="\/js\/quote-webmcp\.js/);
  }
  const fallback = await page({}, {});
  assert.equal(fallback.quote({carers:35}).monthly,399);
  for (const legacy of [false, true]) {
    const tools = [];
    const api = {modelContext: {registerTool(t){ tools.push(t); }}};
    const pricing = await page(legacy ? {} : api, api);
    assert.equal(tools.length, 7);
    const byName = Object.fromEntries(tools.map(t => [t.name, t]));
    const estimate = byName.estimate_homecareos_return.execute;
    const inputs = {carers:35, currentMonthlyGBP:499, switchingGBP:300};
    const result = estimate(inputs);
    assert.equal(result.monthlyGBP,399);
    assert.equal(result.firstYearNetGBP,900);
    assert.equal(result.returnOnSwitchingCostPercent,300);
    assert.equal(result.paybackMonths,3);
    const higher = estimate({...inputs,currentMonthlyGBP:300,switchingGBP:0});
    assert.equal(higher.firstYearNetGBP,-1188);
    assert.equal(higher.returnOnSwitchingCostPercent,null);
    assert.equal(higher.paybackMonths,null);
    for (const invalid of [null, {}, {carers:0}, {switchingGBP:-1}, {currentMonthlyGBP:1.2}, {extra:1}]) {
      assert.throws(() => estimate(invalid && Object.keys(invalid).length ? {...inputs,...invalid} : invalid), /positive carer/);
    }
    const tool = byName.quote_homecareos;
    const docs = read('llms.txt');
    for (const [name, key] of Object.entries({
      assess_homecareos_fit: 'setting', plan_homecareos_migration: 'stage',
      find_homecareos_feature: 'topic', homecareos_compliance: 'nation', compare_homecareos: 'provider'
    })) {
      const lookup = byName[name];
      assert.equal(lookup.annotations.readOnlyHint, true);
      for (const value of lookup.inputSchema.properties[key].enum) {
        const result = await lookup.execute({[key]: value});
        assert.equal(result[key], value);
        assert.ok(docs.includes(result.source), result.source);
        assert.throws(() => lookup.execute({[key]: value, extra: 1}), /Supply one listed/);
      }
      for (const value of [null, {}, [], 'constructor', '__proto__', 'unknown']) {
        assert.throws(() => lookup.execute({[key]: value}), /Supply one listed/);
      }
    }
    assert.equal(byName.homecareos_compliance.execute({nation:'Scotland'}).regulator, 'Care Inspectorate');
    assert.ok(byName.compare_homecareos.execute({provider:'Birdie'}).source.endsWith('/compare-birdie.html'));
    assert.equal(tool.name, 'quote_homecareos');
    assert.equal(tool.annotations.readOnlyHint,true);
    for (const [carers,monthly,annual] of [[1,99,950.4],[5,99,950.4],[6,109,1046.4],[35,399,3830.4],[201,2059,19766.4]]) {
      const result = await tool.execute({carers});
      assert.equal(result.monthly,monthly);
      assert.equal(result.monthly,pricing.quote({carers}).monthly);
      assert.equal(result.annualPaidUpfront,annual);
      assert.equal(result.currency,'GBP');
    }
    for(const value of [null,{}, {carers:5,extra:1}, ...[0,-1,3.2,'5',NaN,Infinity,Number.MAX_SAFE_INTEGER].map(carers=>({carers}))]){
      assert.throws(()=>tool.execute(value),/positive whole/);
    }
  }
  const surviving = [];
  await page({modelContext: {async registerTool(tool) {
    if (tool.name === 'homecareos_compliance') throw new Error('Unavailable');
    surviving.push(tool.name);
  }}}, {});
  assert.equal(surviving.length, 6);
  assert.ok(surviving.includes('quote_homecareos'));
  console.log('WebMCP pricing and discovery checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
