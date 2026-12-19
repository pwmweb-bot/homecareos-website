const a=require('node:assert/strict'),calc=require('../js/agency-calculators');
const v={hours:1000,rate:25,cost:16,fixed:15000,target:10};
a.deepEqual(calc('profit',v).map(r=>r[1]),['£24,000.00','£108,333.33','22.2%',385]);
a.equal(calc('hour',v)[0][1],'£19.46');
a.equal(calc('contract',v)[2][1],'£21.63');
a.equal(calc('contract',{...v,rate:15})[3][1],'No');
a.equal(calc('profit',{...v,rate:16})[3][1],'No positive volume');
a.equal(calc('startup',{setup:5000,fixed:15000,months:3})[0][1],'£50,000.00');
console.log('Calculator checks passed');