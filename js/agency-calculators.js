'use strict';
function calculate(kind, v) {
  const {hours,rate,cost,fixed,setup,months,target}=v;
  const monthly=hours*52/12;
  const money=x=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'}).format(x);
  if(kind==='startup') return [['Opening budget',money(setup+fixed*months)],['One-off costs',money(setup)],['Cash reserve',money(fixed*months)]];
  const full=cost+fixed/monthly;
  if(kind==='hour') return [['Cost per delivered hour',money(full)],['Overheads per hour',money(fixed/monthly)],['Monthly operating cost',money(full*monthly)]];
  const profit=(rate-cost)*monthly-fixed;
  const margin=(100*profit/(rate*monthly)).toFixed(1)+'%';
  if(kind==='contract') return [['Monthly surplus or shortfall',money(profit)],['Operating margin',margin],['Rate for target margin',money(Math.ceil((full/(1-target/100))*100-1e-8)/100)],['Target met',profit>=rate*monthly*target/100-1e-8?'Yes':'No']];
  return [['Monthly operating profit',money(profit)],['Monthly revenue',money(rate*monthly)],['Operating margin',margin],['Break-even hours per week',rate>cost?Math.ceil(fixed*12/52/(rate-cost)):rate===cost&&fixed===0?'Any volume':'No positive volume']];
}
if(typeof module!=='undefined') module.exports=calculate;
else {
 const form=document.querySelector('#figures'), result=document.querySelector('#answer');
 const update=()=>{
   if(!form.checkValidity()){result.textContent='Complete every field within the limits shown.';return;}
   const values=Object.fromEntries([...form.querySelectorAll('input')].map(x=>[x.id,x.valueAsNumber]));
   result.replaceChildren(...calculate(form.dataset.kind,values).map(([label,value])=>{
     const row=document.createElement('div'), output=document.createElement('strong');
     output.textContent=value; row.append(label,output); return row;
   }));
 };
 form.addEventListener('input',update);
 form.addEventListener('submit',e=>{e.preventDefault();update()});
 form.addEventListener('reset',()=>setTimeout(update,0));
 update();
}
