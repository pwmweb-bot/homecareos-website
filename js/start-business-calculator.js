/* Home care start-up growth calculator for /start-a-home-care-business.html.
   Rough, illustrative estimates only. Plain JS (the site CSP has no 'unsafe-eval').
   The maths lives in model() so it can be tested in Node:
     node -e "const c=require('./js/start-business-calculator.js');console.log(c.model(c.DEFAULTS).rows.at(-1))" */
(function (root) {
  'use strict';

  var WEEKS_PER_MONTH = 52 / 12;
  // Employer costs on an office salary: employer NI at 15% above the £5,000
  // secondary threshold (2025/26 onwards) and the 3% auto-enrolment minimum on
  // qualifying earnings (£6,240 to £50,270). Employment Allowance is ignored.
  function employerCost(salary) {
    if (!salary || salary <= 0) return 0;
    var ni = 0.15 * Math.max(0, salary - 5000);
    var pension = 0.03 * Math.max(0, Math.min(salary, 50270) - 6240);
    return salary + ni + pension;
  }

  var DEFAULTS = {
    start: 2,            // service users in month 1
    newPerMonth: 3,      // new service users each month
    churn: 2,            // % of service users whose care ends each month
    months: 24,
    hoursPerSU: 10,      // average care hours per service user per week
    rate: 25,            // illustrative charge per care hour (user-editable; HCA Minimum Price 2026-27 is £34.42)
    pay: 12.71,          // carer hourly pay (National Living Wage from 1 April 2026)
    travel: 20,          // paid travel and waiting, % of care hours (lean start-up; HCA model is ~40%)
    oncost: 33,          // holiday pay, employer NI, pension, sick pay, training time, % of carer pay
    milesPerHour: 3,     // miles driven per care hour (lean start-up; HCA model is ~5.3)
    mileRate: 0.55,      // £ per mile (HMRC approved rate from 6 April 2026)
    carerHours: 25,      // care hours per carer per week
    rmOn: false,         // founder is the registered manager and takes profit as drawings
    rmSalary: 38000,
    coordOn: false,      // founder covers coordinating unless ticked
    coordSalary: 27000,
    coordEvery: 250,     // one coordinator for every N care hours a week, when coordOn
    adminOn: false,      // founder covers admin unless ticked
    adminSalary: 25000,
    adminEvery: 500,     // one administrator for every N care hours a week, when adminOn
    rent: 750,           // office rent, rates and utilities, per month
    insurance: 200,
    professional: 250,   // accountancy, legal and professional
    marketing: 300,
    otherFixed: 150,
    software: 0.53,      // software, IT and phones, per care hour
    recruitment: 0.42,   // per care hour
    training: 0.38,      // per care hour
    ppe: 0.20,           // per care hour
    cqcFee: true         // CQC annual fee, England community social care formula
  };

  function model(input) {
    var p = {};
    for (var k in DEFAULTS) p[k] = (input && input[k] !== undefined) ? input[k] : DEFAULTS[k];
    var months = Math.max(1, Math.min(60, Math.round(p.months)));
    var rows = [];
    var su = Math.max(0, p.start);
    var cumulative = 0, lowest = 0, breakEven = null;

    for (var m = 1; m <= months; m++) {
      if (m > 1) su = su * (1 - p.churn / 100) + p.newPerMonth;
      if (su < 0) su = 0;
      var weeklyHours = su * p.hoursPerSU;
      var monthlyHours = weeklyHours * WEEKS_PER_MONTH;
      var revenue = monthlyHours * p.rate;

      var carers = weeklyHours > 0 && p.carerHours > 0 ? Math.ceil(weeklyHours / p.carerHours - 1e-9) : 0;
      var carerPay = monthlyHours * p.pay * (1 + p.travel / 100);
      var onCosts = carerPay * p.oncost / 100;
      var mileage = monthlyHours * p.milesPerHour * p.mileRate;
      var careStaff = carerPay + onCosts + mileage;
      var grossMargin = revenue - careStaff;

      var managers = p.rmOn ? 1 : 0;
      var coordinators = (p.coordOn && p.coordEvery > 0) ? Math.floor(weeklyHours / p.coordEvery + 1e-9) : 0;
      var admins = (p.adminOn && p.adminEvery > 0) ? Math.floor(weeklyHours / p.adminEvery + 1e-9) : 0;
      var managerCost = managers * employerCost(p.rmSalary) / 12;
      var coordCost = coordinators * employerCost(p.coordSalary) / 12;
      var adminCost = admins * employerCost(p.adminSalary) / 12;
      var office = managerCost + coordCost + adminCost;

      var fixed = p.rent + p.insurance + p.professional + p.marketing + p.otherFixed;
      var perHour = monthlyHours * (p.software + p.recruitment + p.training + p.ppe);
      var cqc = p.cqcFee ? (239 + 54.305 * su) / 12 : 0;
      var overheads = fixed + perHour + cqc;

      var profit = grossMargin - office - overheads;
      cumulative += profit;
      if (cumulative < lowest) lowest = cumulative;
      if (breakEven === null && profit >= 0 && revenue > 0) breakEven = m;

      rows.push({
        month: m, serviceUsers: su, weeklyHours: weeklyHours, monthlyHours: monthlyHours,
        revenue: revenue, carers: carers,
        carerPay: carerPay, onCosts: onCosts, mileage: mileage, careStaff: careStaff,
        grossMargin: grossMargin,
        managers: managers, coordinators: coordinators, admins: admins,
        managerCost: managerCost, coordCost: coordCost, adminCost: adminCost, office: office,
        rent: p.rent, insurance: p.insurance, professional: p.professional, marketing: p.marketing, otherFixed: p.otherFixed,
        software: monthlyHours * p.software, recruitment: monthlyHours * p.recruitment,
        training: monthlyHours * p.training, ppe: monthlyHours * p.ppe, cqc: cqc,
        overheads: overheads, totalCosts: careStaff + office + overheads,
        profit: profit, cumulative: cumulative
      });
    }
    return { rows: rows, breakEvenMonth: breakEven, lowestCumulative: lowest, params: p };
  }

  var api = { model: model, employerCost: employerCost, DEFAULTS: DEFAULTS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.HCOStartCalc = api;

  /* ---------- Page wiring ---------- */
  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    var form = document.getElementById('sab-calc-form');
    if (!form) return;
    var gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
    var num = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
    var one = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
    function money(v) { return (v < 0 ? '−' : '') + gbp.format(Math.abs(Math.round(v))); }
    function pct(a, b) { return b > 0 ? Math.round(a / b * 100) + '%' : '–'; }
    function $(id) { return document.getElementById(id); }
    function setText(id, v) { var el = $(id); if (el) el.textContent = v; }

    var fields = {
      start: 'sab-start', newPerMonth: 'sab-new', churn: 'sab-churn', months: 'sab-months', hoursPerSU: 'sab-hours-su',
      rate: 'sab-rate', pay: 'sab-pay', travel: 'sab-travel', oncost: 'sab-oncost', milesPerHour: 'sab-miles',
      mileRate: 'sab-mile-rate', carerHours: 'sab-carer-hours',
      rmSalary: 'sab-rm', coordSalary: 'sab-coord', coordEvery: 'sab-coord-every', adminSalary: 'sab-admin', adminEvery: 'sab-admin-every',
      rent: 'sab-rent', insurance: 'sab-insurance', professional: 'sab-prof', marketing: 'sab-marketing', otherFixed: 'sab-other',
      software: 'sab-software', recruitment: 'sab-recruit', training: 'sab-training', ppe: 'sab-ppe'
    };
    var checks = { rmOn: 'sab-rm-on', coordOn: 'sab-coord-on', adminOn: 'sab-admin-on', cqcFee: 'sab-cqc' };
    var monthSlider = $('sab-month');
    var lastResult = null;

    function read() {
      var p = {};
      Object.keys(fields).forEach(function (k) {
        var el = $(fields[k]);
        var v = el ? parseFloat(el.value) : NaN;
        p[k] = isFinite(v) && v >= 0 ? v : DEFAULTS[k];
      });
      Object.keys(checks).forEach(function (k) { var el = $(checks[k]); p[k] = el ? el.checked : DEFAULTS[k]; });
      return p;
    }

    function renderMonth(r) {
      setText('sab-month-label', 'Month ' + r.month);
      setText('sab-out-su', one.format(r.serviceUsers));
      setText('sab-out-hours', num.format(r.weeklyHours));
      setText('sab-out-revenue', money(r.revenue));
      setText('sab-out-carers', num.format(r.carers));
      var officeTeam = r.managers + r.coordinators + r.admins;
      setText('sab-out-office', num.format(officeTeam));
      setText('sab-out-office-note', [r.managers ? '1 manager' : '', r.coordinators ? r.coordinators + ' coordinator' + (r.coordinators > 1 ? 's' : '') : '', r.admins ? r.admins + ' admin' : ''].filter(Boolean).join(', ') || 'Founder-run office');
      setText('sab-out-gm', money(r.grossMargin));
      setText('sab-out-gm-pct', pct(r.grossMargin, r.revenue) + ' of revenue');
      setText('sab-out-profit', money(r.profit));
      setText('sab-out-profit-pct', pct(r.profit, r.revenue) + ' of revenue');
      var pc = $('sab-kpi-profit'); if (pc) pc.classList.toggle('is-negative', r.profit < 0);

      var b = {
        'sab-b-revenue': r.revenue, 'sab-b-carerpay': r.carerPay, 'sab-b-oncosts': r.onCosts, 'sab-b-mileage': r.mileage,
        'sab-b-care': r.careStaff, 'sab-b-gm': r.grossMargin, 'sab-b-rm': r.managerCost, 'sab-b-coord': r.coordCost,
        'sab-b-admin': r.adminCost, 'sab-b-office': r.office, 'sab-b-rent': r.rent, 'sab-b-insurance': r.insurance,
        'sab-b-prof': r.professional, 'sab-b-marketing': r.marketing, 'sab-b-other': r.otherFixed,
        'sab-b-software': r.software, 'sab-b-recruit': r.recruitment, 'sab-b-training': r.training, 'sab-b-ppe': r.ppe,
        'sab-b-cqc': r.cqc, 'sab-b-overheads': r.overheads, 'sab-b-profit': r.profit
      };
      Object.keys(b).forEach(function (id) { setText(id, money(b[id])); });
      setText('sab-b-coord-n', r.coordinators);
      setText('sab-b-admin-n', r.admins);
      setText('sab-b-rm-n', r.managers);
    }

    function renderChart(rows) {
      var svg = $('sab-chart');
      if (!svg) return;
      var W = 640, H = 260, padL = 56, padR = 12, padT = 14, padB = 30;
      var max = 0, min = 0;
      rows.forEach(function (r) { max = Math.max(max, r.revenue, r.totalCosts); min = Math.min(min, r.profit); });
      if (max <= 0) max = 1;
      var span = max - min;
      var x = function (i) { return padL + (i + 0.5) * (W - padL - padR) / rows.length; };
      var y = function (v) { return padT + (max - v) / span * (H - padT - padB); };
      var bw = Math.max(2, (W - padL - padR) / rows.length * 0.62);
      var out = '';
      // grid
      var step = Math.pow(10, Math.floor(Math.log10(span / 4)));
      [1, 2, 5, 10].some(function (f) { if (span / (step * f) <= 5) { step = step * f; return true; } return false; });
      for (var g = Math.ceil(min / step) * step; g <= max + 1e-6; g += step) {
        out += '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(g) + '" y2="' + y(g) + '" class="sab-grid' + (g === 0 ? ' sab-zero' : '') + '"/>';
        out += '<text x="' + (padL - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end" class="sab-axis">' + (g < 0 ? '−' : '') + '£' + num.format(Math.abs(g) / 1000) + 'k</text>';
      }
      var path = '', ppath = '';
      rows.forEach(function (r, i) {
        out += '<rect x="' + (x(i) - bw / 2) + '" y="' + y(r.revenue) + '" width="' + bw + '" height="' + Math.max(0, y(0) - y(r.revenue)) + '" class="sab-bar' + (lastMonth === r.month ? ' is-active' : '') + '"><title>Month ' + r.month + ': revenue ' + money(r.revenue) + ', costs ' + money(r.totalCosts) + ', profit ' + money(r.profit) + '</title></rect>';
        path += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.totalCosts).toFixed(1);
        ppath += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.profit).toFixed(1);
        if (rows.length <= 12 || r.month % (rows.length > 24 ? 6 : 3) === 0 || r.month === 1) {
          out += '<text x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle" class="sab-axis">' + r.month + '</text>';
        }
      });
      out += '<path d="' + path + '" class="sab-line-cost"/>';
      out += '<path d="' + ppath + '" class="sab-line-profit"/>';
      svg.innerHTML = out;
      var last = rows[rows.length - 1];
      svg.setAttribute('aria-label', 'Chart of monthly revenue against total costs over ' + rows.length + ' months. In month ' + last.month + ' revenue is ' + money(last.revenue) + ' and total costs are ' + money(last.totalCosts) + '.');
    }

    function renderTable(rows) {
      var tb = $('sab-table-body');
      if (!tb) return;
      var html = '';
      rows.forEach(function (r) {
        html += '<tr' + (r.month === lastMonth ? ' class="is-active"' : '') + '><th scope="row">' + r.month + '</th><td>' + one.format(r.serviceUsers) + '</td><td>' + num.format(r.weeklyHours) +
          '</td><td>' + r.carers + '</td><td>' + (r.managers + r.coordinators + r.admins) + '</td><td>' + money(r.revenue) +
          '</td><td>' + money(r.careStaff) + '</td><td>' + money(r.office) + '</td><td>' + money(r.overheads) +
          '</td><td class="' + (r.profit < 0 ? 'neg' : 'pos') + '">' + money(r.profit) + '</td><td class="' + (r.cumulative < 0 ? 'neg' : 'pos') + '">' + money(r.cumulative) + '</td></tr>';
      });
      tb.innerHTML = html;
    }

    var lastMonth = null;
    function update() {
      var p = read();
      var res = model(p);
      lastResult = res;
      var n = res.rows.length;
      monthSlider.max = n;
      if (lastMonth === null || lastMonth > n || monthSlider.dataset.follow === '1') lastMonth = n;
      monthSlider.value = lastMonth;
      monthSlider.setAttribute('aria-valuemax', n);
      monthSlider.setAttribute('aria-valuenow', lastMonth);
      renderMonth(res.rows[lastMonth - 1]);
      renderChart(res.rows);
      renderTable(res.rows);
      setText('sab-breakeven', res.breakEvenMonth ? 'Month ' + res.breakEvenMonth : 'Not within ' + n + ' months');
      setText('sab-lowest', res.lowestCumulative < 0 ? money(res.lowestCumulative) : '£0');
      var finalRow = res.rows[n - 1];
      setText('sab-cum-final', money(finalRow.cumulative));
    }

    form.addEventListener('input', function (e) {
      if (e.target === monthSlider) {
        lastMonth = parseInt(monthSlider.value, 10);
        monthSlider.dataset.follow = lastMonth === parseInt(monthSlider.max, 10) ? '1' : '0';
        monthSlider.setAttribute('aria-valuenow', lastMonth);
        renderMonth(lastResult.rows[lastMonth - 1]);
        renderChart(lastResult.rows);
        renderTable(lastResult.rows);
        return;
      }
      update();
    });
    form.addEventListener('change', update);
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var reset = $('sab-reset');
    if (reset) reset.addEventListener('click', function () {
      setTimeout(function () { monthSlider.dataset.follow = '1'; update(); }, 0);
    });
    monthSlider.dataset.follow = '1';
    update();
  });
})(typeof window !== 'undefined' ? window : this);
