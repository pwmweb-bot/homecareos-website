/* Gate the home care business plan downloads behind the contact form.
   Posts to the same /api/contact endpoint as contact.html. File URLs are
   attached only after a successful submit (or a same-session unlock). */
(function () {
  'use strict';
  var KEY = 'hcos-business-plan-unlock';
  var DOCX = '/guides/home-care-business-plan-template.docx';
  var PDF = '/guides/home-care-business-plan-template.pdf';
  var STAGES = {
    exploring: 'Just exploring the idea',
    planning: 'Writing my business plan',
    applying: 'Applying to register',
    registered: 'Registered, not yet trading',
    trading: 'Already trading'
  };

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function unlock() {
    var form = document.getElementById('sab-plan-form');
    var box = document.getElementById('sab-plan-downloads');
    var docx = document.getElementById('sab-plan-docx');
    var pdf = document.getElementById('sab-plan-pdf');
    if (docx) { docx.href = DOCX; docx.setAttribute('download', 'home-care-business-plan-template.docx'); }
    if (pdf) pdf.href = PDF;
    if (box) box.hidden = false;
    document.body.classList.add('is-plan-unlocked');
    if (form) form.setAttribute('hidden', 'hidden');
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
  }

  ready(function () {
    var form = document.getElementById('sab-plan-form');
    if (!form) return;
    var statusEl = document.getElementById('sab-plan-status');
    var btn = document.getElementById('sab-plan-submit');
    var btnHtml = btn ? btn.innerHTML : '';
    function val(id) { return (document.getElementById(id) && document.getElementById(id).value || '').trim(); }
    function showStatus(msg, ok) {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.style.display = 'block';
      statusEl.style.background = ok ? '#e7f4ee' : '#fbecdd';
      statusEl.style.color = ok ? '#166a49' : '#a8480a';
      statusEl.style.border = '1px solid ' + (ok ? '#b7e0cd' : '#f0cfa8');
    }
    try { if (sessionStorage.getItem(KEY) === '1') unlock(); } catch (e) {}

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (statusEl) statusEl.style.display = 'none';
      if (!form.checkValidity()) { form.reportValidity(); return; }
      var stage = document.getElementById('sab-plan-stage').value;
      var note = val('sab-plan-message');
      var data = {
        name: val('sab-plan-name'),
        email: val('sab-plan-email'),
        phone: val('sab-plan-phone'),
        subject: 'business-plan',
        message: 'Requested the home care business plan template. Agency stage: ' + (STAGES[stage] || stage) + '.' + (note ? ' Notes: ' + note : ''),
        _website: (document.getElementById('sab-plan-hp') && document.getElementById('sab-plan-hp').value) || ''
      };
      if (btn) { btn.disabled = true; btn.innerHTML = 'Sending...'; }
      fetch(form.action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (out) { return { res: res, out: out }; });
      }).then(function (x) {
        if (x.res.ok && x.out.success) {
          unlock();
          if (window.hcosTrackDemoRequest) window.hcosTrackDemoRequest();
        } else {
          showStatus(x.out.error || 'Something went wrong. Please email hello@homecareos.co.uk and we will send the template.', false);
        }
      }).catch(function () {
        showStatus('We could not reach the server. Please email hello@homecareos.co.uk and we will send the template.', false);
      }).finally(function () {
        if (btn) { btn.disabled = false; btn.innerHTML = btnHtml; }
      });
    });
  });
})();
