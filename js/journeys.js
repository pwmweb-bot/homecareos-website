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
  if(range){
    range.oninput=()=>{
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
      note.textContent=assigned?carer+' is on the example rota for 08:30–09:00.':choice?'Jo is seven minutes closer and has visited once before.':initial;
      go.textContent=assigned?'Reset example ↻':'Choose '+carer+' for this visit →';
    }
    options.forEach((b,i)=>b.onclick=()=>{choice=i;paint()});
    go.onclick=()=>{assigned=!assigned;if(!assigned)choice=0;paint()};
    return;
  }
  const log=one('.jr-log'),original=log.innerHTML,label=go.textContent;
  const steps=root.dataset.topic==='compliance'?[
    ['Action complete','Rota check added to the handover sheet','Closure locked. Record the lesson and share it with the team.','Record and share learning →'],
    ['Learning shared','Coordinators briefed on checking rota changes','All follow-up recorded. The manager can now close the incident.','Close the incident →'],
    ['Closed by Sam Patel','Investigation, action and briefing retained','Evidence ready for review. The timeline shows what changed and who acted.','Replay example ↻']
  ]:[
    ['Second reference checked','Manager recorded the outcome','All checks in this example are complete. The hiring decision stays with your manager.','Record the decision to hire →'],
    ['Hired','Application linked to staff file','Alex’s details and references are on file. The manager can now plan induction.','Replay example ↻']
  ];
  let stage=0;
  go.onclick=()=>{
    if(stage===steps.length){log.innerHTML=original;note.textContent=initial;go.textContent=label;stage=0;return}
    const [title,description,message,action]=steps[stage++];
    const row=document.createElement('li'),detail=document.createElement('small');
    detail.textContent=description;row.append(title,detail);log.append(row);
    note.textContent=message;go.textContent=action;
  };
});