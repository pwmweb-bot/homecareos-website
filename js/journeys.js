document.querySelectorAll('.jr').forEach(root=>{
  const one=s=>root.querySelector(s);
  const [film,zoom]=root.querySelectorAll('dialog');
  const video=one('video');
  one('.jr-watch').onclick=()=>{
    if(!video.hasAttribute('src')) video.src=video.dataset.media;
    film.showModal();
    video.play().catch(()=>{});
  };
  film.onclose=()=>video.pause();
  one('.jr-picture').onclick=()=>{
    const img=one('.jr-picture img').cloneNode();
    img.loading='eager';
    one('.jr-zoom').replaceChildren(img);
    zoom.showModal();
  };
  const note=one('.jr-note'), go=one('.jr-go'), range=one('input');
  const rule=one('[data-band]');
  if(range && rule){
    const count=one('[data-count]').parentElement.querySelector('input');
    const money=value=>'£'+value.toLocaleString('en-GB',{minimumFractionDigits:2,maximumFractionDigits:2});
    function calculate(){
      const minutes=Number(range.value), visits=Number(count.value);
      const band=minutes===45||minutes===60?minutes:
        rule.value==='up'||(rule.value==='nearest'&&minutes>=53)?60:45;
      const invoice=band===60?30:23, pay=minutes/4, left=invoice-pay;
      one('output').textContent=minutes+' min';
      one('[data-count]').textContent=visits;
      one('[data-minutes]').textContent=band+'-minute band';
      one('[data-bill]').textContent=money(invoice);
      one('[data-pay]').textContent=money(pay);
      one('.jr-bars i:first-child').style.width=invoice/30*100+'%';
      one('.jr-bars i:last-child').style.width=pay/30*100+'%';
      note.textContent='Invoice '+money(invoice)+' less '+money(pay)+' direct pay leaves '+money(left)+'.';
      one('.jr-impact').textContent=money(left*visits)+' after direct pay for '+visits+(visits===1?' visit':' visits');
    }
    rule.onchange=range.oninput=count.oninput=calculate;
    calculate();
    return;
  }
  if(range){
    const count=one('[aria-label="Visits like this per month"]');
    range.oninput=count.oninput=()=>{
      const visits=Number(count.value);
      one('[data-count]').textContent=visits;
      const extra=(Number(range.value)-60)*visits/4;
      one('.jr-impact').textContent='£'+extra.toFixed(2)+' extra pay across '+visits+(visits===1?' visit':' visits');
      const minutes=Number(range.value),cost=minutes/4;
      one('output').textContent=minutes+' min';
      one('[data-pay]').textContent='£'+cost.toFixed(2);
      one('.jr-bars i:last-child').style.width=cost/30*100+'%';
      note.textContent='£'+(30-cost).toFixed(2)+' left after direct pay. '+(minutes===60?'On plan.':'£'+(cost-15).toFixed(2)+' less than planned.');
    };
    return;
  }
  const options=[...root.querySelectorAll('.jr-options button')];
  const initial=note.textContent;
  if(options.length){
    let choice=0,assigned=false;
    function paint(){
      const carer=choice?'Jo':'Asha';
      options.forEach((button,i)=>{button.disabled=assigned;button.setAttribute('aria-pressed',String(choice===i))});
      note.textContent=assigned?(choice?'Joan keeps her 08:30 breakfast with Jo. The drive takes 5 minutes instead of 12.':'Joan keeps her 08:30 breakfast with Asha, her most frequent carer. Allow 12 minutes for travel.'):choice?'Jo knows Joan’s routine and can keep the 08:30 start. That saves seven minutes on this journey.':initial;
      const slot=one('.jr-slot');
      slot.classList.toggle('covered',assigned);
      slot.lastElementChild.textContent=(assigned?'With '+carer:'Preferred time')+' · 08:30–09:00';
      go.textContent=assigned?'Reset example ↻':'Choose '+carer+' for this visit →';
    }
    options.forEach((b,i)=>b.onclick=()=>{choice=i;paint()});
    go.onclick=()=>{assigned=!assigned;if(!assigned)choice=0;paint()};
    return;
  }

  const pair=one('.hc-pair');
  if(pair){
    const story=[
      [initial,go.textContent],
      ['Alex discusses morning rounds at interview. Joan explains that she likes breakfast at 08:30.','Review checks and care plan →'],
      ['The manager reviews Alex’s references and checks. Joan agrees a care plan that keeps her breakfast routine.','See the carer match →'],
      ['Alex completes induction. With Joan’s agreement, the coordinator pairs Alex with Jo, an experienced colleague.','Show the first visit →'],
      ['Monday, 08:30. Alex shadows Jo at Joan’s first breakfast visit. Joan chooses how she wants to be supported.','Replay both journeys ↻']
    ];
    let stage=0;
    function show(){
      pair.querySelectorAll('.hc-lane').forEach(lane=>lane.querySelectorAll('.hc-step').forEach((step,i)=>step.toggleAttribute('data-pending',i>stage)));
      pair.querySelector('.hc-meet').toggleAttribute('data-pending',stage<4);
      note.textContent=story[stage][0];
      go.textContent=story[stage][1];
    }
    go.onclick=()=>{stage=(stage+1)%story.length;show()};
    show();
    return;
  }
  const rows=[...root.querySelectorAll('.jr-log li')];
  const steps=root.dataset.topic==='compliance'?[
    [initial,go.textContent],
    ['Recruitment checks were complete on 3 May. Now compare training dates with the first visit.','Show training records →','3 May · Checks and references recorded.'],
    ['Induction finished three days before the visit. Who agreed Alex was ready to work alone?','Show manager sign-off →','9 May · Training and induction complete.'],
    ['Alex’s records show checks, training and approval before the first solo visit on 12 May.','Replay inspection ↻','10 May · Sam Patel approved solo visits.']
  ]:[
    [initial,go.textContent],
    ['All checks in this example are complete. The manager makes the hiring decision.','Record the decision to hire →','Manager reviewed the second reference.'],
    ['Alex’s application and references are on file. The manager can now record induction.','Mark induction complete →','Hired. Application linked to the staff file.'],
    ['Induction recorded. Alex can now shadow Jo on Monday morning.','Plan the first shadow shift →','Manager recorded Alex’s induction.'],
    ['Monday, 08:00. Alex joins Jo for a first shift. Their recruitment records are on the staff file.','Replay example ↻','Monday, 08:00 · Shadowing Jo.']
  ];
  const details=rows.map(row=>row.querySelector('small').textContent);
  let stage=0;
  function render(){
    rows.forEach((row,i)=>{
      row.dataset.state=i<=stage?'done':i===stage+1?'next':'due';
      row.querySelector('strong').textContent=i<=stage?'Done':i===stage+1?'Next':'Due';
      row.querySelector('small').textContent=i && i<=stage?steps[i][2]:details[i];
    });
    note.textContent=steps[stage][0];
    go.textContent=steps[stage][1];
  }
  go.onclick=()=>{stage=(stage+1)%steps.length;render()};
  render();
});
