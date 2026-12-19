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
    assert.match(html, /src="\/js\/pricing\.js[^"]+"[^>]*><\/script>\s*<script defer src="\/js\/quote-webmcp\.js/);
  }
  const fallback = await page({}, {});
  assert.equal(fallback.quote({carers:35}).monthly,399);
  for (const legacy of [false, true]) {
    const tools = [];
    const api = {modelContext: {registerTool(t){ tools.push(t); }}};
    const pricing = await page(legacy ? {} : api, api);
    assert.equal(tools.length, 1);
    const tool = tools[0];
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
  console.log('WebMCP pricing checks passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
