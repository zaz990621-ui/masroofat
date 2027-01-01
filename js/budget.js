/* ميزانية السنة: إعداد، اعتماد وقفل، نقل بين البنود، وتفعيل السنة الجديدة (الميثاق، القسم 2) */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  UI.extra = UI.extra || {};
  function set() { return UI.st.settings; }
  function metaAll() { var s = set(); s.yearMeta = s.yearMeta || {}; return s.yearMeta; }
  function budAll() { var s = set(); s.yearBudgets = s.yearBudgets || {}; return s.yearBudgets; }
  function sysYear() { return Number(String(set().systemStart || '').slice(0, 4)) || 0; }
  function curYear() { return E.yearOf(UI.today()); }
  function annualItems() { return UI.st.items.filter(function (i) { return i.pot === 'annual' && !i.archived; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); }
  function el(id) { var n = document.getElementById(id); return n ? n.value : ''; }
  function fail(errs) { UI.cur.err = errs; UI.render(); window.scrollTo(0, document.body.scrollHeight); }
  /* السنة مقفلة إن اعتُمدت صراحة، أو كانت سنة بدء التسجيل (2026: ميزانيتها محددة قبل التطبيق) */
  UI.budgetLocked = function (y) { var m = metaAll()[y]; return !!(m && m.locked) || y === sysYear(); };
  UI.budgetTarget = function () { var y = curYear(); return UI.budgetLocked(y) ? y + 1 : y; };
  /* يجمّد ميزانيات سنة كما هي في البنود الآن، إن لم تكن مجمّدة */
  function freeze(y) {
    var yb = budAll(), mm = metaAll();
    if (!yb[y]) { yb[y] = {}; UI.st.items.forEach(function (i) { if (i.pot === 'annual') yb[y][i.id] = i.annualBudget || 0; }); }
    if (!mm[y]) mm[y] = { locked: true, lockedAt: UI.today(), installment: set().annualTransfer || 0, moves: [], bridged: true };
    mm[y].moves = mm[y].moves || [];
  }
  /* عند دخول سنة معتمدة: القسط وأرقام البنود تصبح هي الحالية */
  UI.activateYears = function () {
    var y = curYear(), m = metaAll()[y], yb = budAll()[y], s = set();
    if (!m || !m.locked || !yb || y <= sysYear() || s.activatedYear === y) return false;
    s.annualTransfer = m.installment || s.annualTransfer; s.annualBudgetTotal = UI.annualTotal(); s.budgetYear = y; s.activatedYear = y;
    UI.st.items.forEach(function (i) { if (i.pot === 'annual' && yb[i.id] != null) i.annualBudget = yb[i.id]; });
    UI.save({ items: 1, settings: 1 }); return true;
  };
  function draft(T) {
    var s = set(); if (!s.budgetDraft || s.budgetDraft.year !== T) s.budgetDraft = { year: T, items: {}, installment: '', inventory: {} };
    return s.budgetDraft;
  }
  /* الجرد السنوي: كل وعاء عدا الشهري (له إقفال الشهر). حسابات العملة تُعرض ولا تُجرد بالريال. */
  function isFx(a) { return !!(a.cur && a.cur !== 'SAR'); }
  function yearAccounts() { return UI.st.accounts.filter(function (a) { return !a.archived && ['annual', 'reserve', 'jars', 'future', 'loans'].indexOf(a.pot) >= 0; }); }
  function invAccounts() { return yearAccounts().filter(function (a) { return !isFx(a); }); }
  var POT = { annual: 'السنوي', reserve: 'الاحتياط', jars: 'الحصالات', future: 'المستقبل', loans: 'السلف' };
  /* السلف المفتوحة على الناس: لا تُجرد (ليست رصيداً في حساب)، تُعرض لتنتقل كما هي للسنة التالية */
  function receivables() { var s = UI.st, l = []; (s.people || []).forEach(function (p) { var c = E.loanOutstanding(s, p.id); if (c > 0) l.push({ name: p.name, v: E.riyal(c) }); }); return l; }
  function invRec(T) { var s = set(); return (s.yearInv || {})[T] || null; }
  function lockedMeta(T) { var m = metaAll()[T]; return m && m.locked ? m : null; }
  function eveOf(T) { return (T - 1) + '-12-31'; }
  /* السنة التي تُجهَّز الآن: من ديسمبر، وتبقى في يناير حتى يُقفل ديسمبر وتُنفَّذ تحويلات الراتب؛ أو سنة حالية لم تُعتمد */
  UI.yearSetup = function () {
    var t = UI.today(), y = curYear(), mo = t.slice(5, 7);
    if (!UI.budgetLocked(y)) return y;
    if (mo === '12') return y + 1;
    if (mo === '01' && y > sysYear() && (!E.closeOf(UI.st, (y - 1) + '-12') || salaryPending(y))) return y;
    return null;
  };
  function salaryPending(T) { return (UI.st.transfers || []).filter(function (t) { return t.status === 'pending' && t.reason === 'salary' && t.forMonth === T + '-01'; }).length; }
  function inputDraftSum(T) { var D = draft(T), t = 0; annualItems().forEach(function (i) { var v = UI.pf(D.items[i.id]); t += isNaN(v) ? 0 : v; }); return t; }
  function draftInst(T) { var D = draft(T); return D.installment !== '' ? D.installment : String(set().annualTransfer || ''); }

  function stepRow(n, title, sub, state, go, p) {
    var c = state === 'done' ? '#1f8f5a' : state === 'now' ? '#1557b0' : '#b6bdca';
    var dot = '<span style="flex:none;width:28px;height:28px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;' + (state === 'wait' ? 'border:2px solid ' + c + ';color:' + c : 'background:' + c + ';color:#fff') + '">' + (state === 'done' ? '✓' : n) + '</span>';
    var inner = '<span style="display:flex;gap:12px;align-items:center">' + dot + '<span>' + title + '<div class="s">' + sub + '</div></span></span>';
    return go ? '<button class="item" data-go="' + go + '" data-p=\'' + JSON.stringify(p || {}) + '\'>' + inner + UI.ic('chev', 18) + '</button>' : '<div class="item" style="opacity:.6">' + inner + '</div>';
  }
  function setupCard(T) {
    var rec = invRec(T), lk = !!lockedMeta(T), ym = (T - 1) + '-12', cl = E.closeOf(UI.st, ym), t = UI.today();
    var ready = t >= eveOf(T), sum = inputDraftSum(T), pend = E.pendingTransfers(UI.st).filter(function (x) { return x.reason !== 'salary'; }).length;
    var needClose = ym >= E.monthOf(set().systemStart), sp = salaryPending(T);
    var h = '<div class="sect">تجهيز ' + T + '</div>';
    if (pend && !lk) h += '<button class="item" data-go="transfers" style="border:1px solid #e0a020"><span>تحويلات معلّقة: ' + UI.ar(pend) + '<div class="s">نفّذها في البنك وعلّمها «تم» قبل الجرد</div></span>' + UI.ic('chev', 18) + '</button>';
    h += stepRow(1, 'جرد 31 ديسمبر', rec ? 'معتمد · ' + UI.ar(rec.rows.filter(function (r) { return r.diff; }).length) + ' تسوية' : ready ? 'اكتب الأرصدة الفعلية واعتمد' : 'يُعتمد يوم 31، بعد آخر عملية', rec ? 'done' : lk ? 'done' : 'now', 'yearInv', { t: T });
    h += stepRow(2, 'البنود والقسط', lk ? 'مقفلة' : sum > 0 ? 'المسودة: ' + f0(sum) + ' من ' + f0((UI.pf(draftInst(T)) || 0) * 12) : 'اكتب ميزانية كل بند', lk || sum > 0 ? 'done' : 'now', lk ? 'yearLock' : 'yearItems', { t: T });
    h += stepRow(3, 'الاعتماد والقفل', lk ? 'معتمدة ومقفلة' : rec ? 'راجع ثم اقفل' : 'بعد اعتماد الجرد', lk ? 'done' : rec && sum > 0 ? 'now' : 'wait', lk || (rec && sum > 0) ? 'yearLock' : null, { t: T });
    if (needClose) {
      h += stepRow(4, 'إقفال ديسمبر', cl ? 'مُقفل' : !lk ? 'بعد قفل الميزانية' : ready ? 'الموجود فعلاً ويومية يناير' : 'يوم 31', cl ? 'done' : lk && ready ? 'now' : 'wait', cl || (lk && ready) ? 'closeMonth' : null, { m: ym });
      h += stepRow(5, 'تحويلات الراتب', !cl ? 'بعد الإقفال' : sp ? 'باقي ' + UI.ar(sp) : 'تمت', !cl ? 'wait' : sp ? 'now' : 'done', cl ? 'closeTransfers' : null, { m: ym });
    }
    return h;
  }
  function yearView(Y) {
    var s = UI.st, tb = 0, tu = 0, rows = '';
    annualItems().forEach(function (i) {
      var a = E.annualRemaining(s, i.id, Y) || { budget: 0, used: 0, remaining: 0 };
      tb += a.budget; tu += a.used;
      if (!a.budget && !a.used) return;
      var over = a.used > a.budget + 0.005, w = a.budget ? Math.max(0, Math.min(100, a.used / a.budget * 100)) : 100;
      rows += '<div style="padding:10px 4px;border-bottom:1px solid #e6e8ee"><div style="display:flex;justify-content:space-between"><span>' + esc(i.name) + '</span><b style="color:' + (over ? '#b3261e' : 'inherit') + '">' + (over ? 'تجاوز ' + f0(a.used - a.budget) : 'باقي ' + f0(a.remaining)) + '</b></div><div class="bar" style="margin:6px 0 4px"><i style="width:' + w + '%' + (over ? ';background:#b3261e' : '') + '"></i></div><div style="font-size:12.5px;color:#5b6475">صُرف ' + f0(a.used) + ' من ' + f0(a.budget) + '</div></div>';
    });
    var h = '<div class="card"><div style="font-size:14px;color:#5b6475">المتبقي من ميزانية ' + Y + '</div><div class="amount" style="padding:0;font-size:36px">' + f0(tb - tu) + '</div><div class="bar"><i style="width:' + (tb ? Math.max(0, Math.min(100, tu / tb * 100)) : 0) + '%"></i></div><div style="font-size:13px;color:#5b6475;text-align:center">صُرف ' + f0(tu) + ' من ' + f0(tb) + '</div></div>';
    return { card: h, rows: rows || '<div class="empty">لا ميزانيات بنود بعد</div>' };
  }

  S.budgetWindow = function () {
    var Y = curYear(), T = UI.yearSetup(), h = UI.err();
    if (T) h += setupCard(T);
    if (UI.budgetLocked(Y)) {
      var v = yearView(Y);
      h += '<div class="sect">السنة الحالية ' + Y + '</div>' + v.card + v.rows;
      h += '<button class="item" data-go="moveBudget"><span>نقل ميزانية بين بنود<div class="s">دون تغيير الإجمالي</div></span>' + UI.ic('chev', 18) + '</button>';
    }
    Object.keys(set().yearInv || {}).sort().reverse().forEach(function (k) {
      if (Number(k) === T) return;
      h += '<button class="item" data-go="yearInv" data-p=\'{"t":' + Number(k) + '}\'><span>جرد 31 ديسمبر ' + (k - 1) + '<div class="s">السجل</div></span>' + UI.ic('chev', 18) + '</button>';
    });
    return UI.page('ميزانية السنة', h);
  };

  S.yearInv = function (p) {
    var s = UI.st, T = p.t, h = UI.err(), rec = invRec(T), b = E.balances(s);
    if (rec) {
      h += '<div class="card"><b>معتمد بتاريخ ' + esc(rec.date) + '</b><div style="font-size:13px;color:#5b6475">الفروق سُجّلت عمليات «تسوية» ظاهرة.</div></div>';
      rec.rows.forEach(function (r) { h += '<div class="row"><span class="l">' + esc(r.name) + '<small>الدفتر ' + f2(r.app) + (r.diff ? ' · تسوية ' + (r.diff > 0 ? '+' : '') + f2(r.diff) : ' · مطابق') + '</small></span><span class="v">' + f2(r.actual) + '</span></div>'; });
      return UI.page('جرد ' + (T - 1), h, lockedMeta(T) ? '' : '<button class="cta sec" data-act="yearInvUndo" data-t="' + T + '">تراجع عن الجرد</button>');
    }
    if (lockedMeta(T)) return UI.page('جرد ' + (T - 1), h + '<div class="empty">قُفلت الميزانية بلا سجل جرد</div>');
    var D = draft(T), nDiff = 0, nEnt = 0;
    h += '<div style="font-size:13px;color:#5b6475;margin:0 0 8px">اكتب الرصيد الفعلي كما هو الآن في البنك أو الكاش لكل حساب، ولو كان صفراً. يُحفظ وأنت تكتب.</div>';
    var mon = s.accounts.filter(function (a) { return !a.archived && a.pot === 'monthly'; }).map(function (a) { return a.name; });
    if (mon.length) h += '<div class="card" style="font-size:13px;color:#5b6475;margin-bottom:8px">' + esc(mon.join('، ')) + ': ما تنجرد هنا، تنجرد في «إقفال ديسمبر».</div>';
    h += '<div class="row"><span class="l">تاريخ الجرد</span><span class="v">31 ديسمبر ' + (T - 1) + '</span></div>';
    invAccounts().forEach(function (a) {
      var app = E.riyal(b[a.id] || 0), val = D.inventory[a.id] != null ? D.inventory[a.id] : '', d = val === '' ? null : E.riyal(E.cents(UI.pf(val)) - (b[a.id] || 0));
      if (d != null && !isNaN(d)) { nEnt++; if (Math.abs(d) > 0.004) nDiff++; }
      h += '<div class="row"><span class="l">' + esc(a.name) + '<small>' + (POT[a.pot] || '') + ' · في التطبيق ' + f2(app) + '<span id="bn_' + a.id + '">' + diffNote(d) + '</span></small></span><input class="inl" id="bi_' + a.id + '" inputmode="decimal" style="direction:ltr;width:38%" value="' + esc(val) + '" placeholder="الفعلي"></div>';
    });
    yearAccounts().filter(isFx).forEach(function (a) { h += '<div class="row"><span class="l">' + esc(a.name) + '<small>حساب بعملة · يُراجع من كشفه ولا يُسوّى هنا</small></span><span class="v"><bdi dir="ltr">' + f2(E.fxState(s, a.id).units) + ' ' + esc(a.cur) + '</bdi></span></div>'; });
    var rc = receivables();
    if (rc.length) h += '<div class="card" style="font-size:14px;margin-top:10px"><b>مستحق على الناس: ' + f2(rc.reduce(function (t, r) { return t + r.v; }, 0)) + '</b><div style="color:#5b6475">لا يُجرد، وينتقل للسنة التالية كما هو.</div></div>';
    return UI.page('جرد ' + (T - 1), h, '<div id="bw_act">' + invAction(T, nDiff, nEnt) + '</div>');
  };

  S.yearItems = function (p) {
    var s = UI.st, T = p.t, P = T - 1, h = UI.err(), D = draft(T);
    if (lockedMeta(T)) return S.yearLock(p);
    var inst = draftInst(T), ann = Math.round((UI.pf(inst) || 0) * 12 * 100) / 100, sum = inputDraftSum(T);
    h += '<div class="card" style="position:sticky;top:0;z-index:2" id="bw_tot">' + totals(ann, sum) + '</div>';
    h += UI.rowText('القسط الشهري للسنوي', 'bd_inst', inst, 'مثال: 8000', '', 'decimal');
    h += '<button class="item" data-act="bwCopy"><span style="color:#1557b0">نسخ ميزانيات ' + P + '</span></button>';
    annualItems().forEach(function (i) {
      var ar = E.annualRemaining(s, i.id, P), pv = D.items[i.id] != null ? D.items[i.id] : '';
      h += '<div class="row"><span class="l">' + esc(i.name) + '<small>' + P + ': ميزانية ' + f0(ar ? ar.budget : 0) + ' · صُرف ' + f0(ar ? ar.used : 0) + '</small></span><input class="inl" id="bd_' + i.id + '" inputmode="decimal" style="direction:ltr;width:30%" value="' + esc(pv) + '" placeholder="0"></div>';
    });
    return UI.page('بنود ' + T, h, UI.D.bwSaved === T ? '<button class="cta" data-act="bwNext" data-t="' + T + '">' + (invRec(T) ? 'التالي: الاعتماد والقفل' : 'التالي: جرد 31 ديسمبر') + '</button><button class="cta sec" data-act="bwSave">حفظ المسودة</button>' : '<button class="cta" data-act="bwSave">حفظ المسودة</button>');
  };
  function totals(ann, sum) {
    var left = Math.round((ann - sum) * 100) / 100;
    return '<div style="display:flex;justify-content:space-between"><span>السنوية = القسط × 12</span><b>' + f0(ann) + '</b></div><div style="display:flex;justify-content:space-between"><span>مجموع البنود</span><b>' + f0(sum) + '</b></div><div style="display:flex;justify-content:space-between;color:' + (left < -0.99 ? '#b3261e' : left > 0.99 ? '#9a6a00' : '#1f8f5a') + '"><span>' + (left < -0.99 ? 'تجاوز' : 'غير موزَّع') + '</span><b>' + f0(Math.abs(left)) + '</b></div>';
  }

  S.yearLock = function (p) {
    var s = UI.st, T = p.t, h = UI.err(), m = lockedMeta(T);
    if (m) {
      var yb = budAll()[T] || {}, tot = 0;
      h += '<div class="card"><b>ميزانية ' + T + ' معتمدة ومقفلة</b><div style="font-size:13px;color:#5b6475">منذ ' + esc(m.lockedAt || '') + ' · القسط ' + f0(m.installment || 0) + ' شهرياً.</div></div>';
      annualItems().forEach(function (i) { var v = E.annualBudgetOf(s, i, T); tot += v; h += '<div class="row"><span class="l">' + esc(i.name) + '</span><span class="v">' + f0(v) + '</span></div>'; });
      h += '<div class="row"><span class="l"><b>المجموع</b></span><span class="v"><b>' + f0(tot) + '</b></span></div>';
      return UI.page('ميزانية ' + T, h);
    }
    var D = draft(T), ann = Math.round((UI.pf(draftInst(T)) || 0) * 12 * 100) / 100, sum = inputDraftSum(T), zero = [];
    h += '<div class="card">' + totals(ann, sum) + '<div style="font-size:13px;color:#5b6475;margin-top:6px">راجع الأرقام. بعد القفل لا تُعدَّل، ويبقى النقل بين البنود.</div></div>';
    annualItems().forEach(function (i) { var v = UI.pf(D.items[i.id]); if (isNaN(v) || !v) { zero.push(i.name); return; } h += '<div class="row"><span class="l">' + esc(i.name) + '</span><span class="v">' + f0(v) + '</span></div>'; });
    if (zero.length) h += '<div class="card" style="font-size:13px;color:#9a6a00">بلا ميزانية: ' + esc(zero.join('، ')) + '</div>';
    return UI.page('اعتماد ' + T, h, invRec(T) ? '<button class="cta" data-act="bwLock" data-t="' + T + '">اعتماد وقفل ميزانية ' + T + '</button>' : '<div class="err">اعتمد الجرد أولاً.</div>');
  };

  function diffNote(d) { return d == null || isNaN(d) ? '' : (Math.abs(d) < 0.005 ? ' · مطابق' : ' · الفرق ' + f2(d)); }
  function invAction(T, nDiff, nEnt) {
    var n = invAccounts().length;
    if (UI.today() < eveOf(T)) return '<div style="font-size:13px;color:#9a6a00;text-align:center;padding:6px">الاعتماد يفتح يوم 31 ديسمبر.</div>';
    if (nEnt < n) return '<div style="font-size:13px;color:#5b6475;text-align:center;padding:6px">أدخلت ' + UI.ar(nEnt) + ' من ' + UI.ar(n) + '</div>';
    return '<button class="cta" data-act="bwInv" data-t="' + T + '">' + (nDiff ? 'اعتماد الجرد وتسوية ' + UI.ar(nDiff) + (nDiff === 1 ? ' فرق' : ' فروق') : 'اعتماد الجرد (الكل مطابق)') + '</button>';
  }
  function setupT() { return (UI.cur && UI.cur.p && UI.cur.p.t) || UI.yearSetup() || UI.budgetTarget(); }
  /* ما يُكتب يدخل المسودة فوراً، ويظهر أثره أثناء الكتابة */
  function liveDraft(e) {
    var id = e.target && e.target.id; if (!id || !/^(bi_|bd_)/.test(id)) return;
    var T = setupT(), D = readDraft(T), b = E.balances(UI.st), nDiff = 0, nEnt = 0;
    invAccounts().forEach(function (a) {
      var v = D.inventory[a.id], d = v == null || v === '' ? null : E.riyal(E.cents(UI.pf(v)) - (b[a.id] || 0)), n = document.getElementById('bn_' + a.id);
      if (d != null && !isNaN(d)) { nEnt++; if (Math.abs(d) > 0.004) nDiff++; }
      if (n) n.textContent = diffNote(d);
    });
    /* لا يُعاد رسم الزر إن لم يتغير: استبداله لحظة الضغط (حدث change) يبتلع اللمسة */
    var box = document.getElementById('bw_act'); if (box) { var nh = invAction(T, nDiff, nEnt); if (box._h !== nh) { box._h = nh; box.innerHTML = nh; } }
    var tot = document.getElementById('bw_tot'); if (tot) tot.innerHTML = totals(Math.round((UI.pf(draftInst(T)) || 0) * 12 * 100) / 100, inputDraftSum(T));
    UI.save({ settings: 1 });
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('input', liveDraft, true); document.addEventListener('change', liveDraft, true);
    /* دخول السنة والتطبيق مفتوح في الخلفية: يُفعَّل القسط الجديد عند الرجوع إليه */
    document.addEventListener('visibilitychange', function () { if (!document.hidden && UI.st && UI.activateYears()) UI.render(); });
  }
  function readDraft(T) {
    var D = draft(T), n0 = document.getElementById('bd_inst'); if (n0) D.installment = n0.value.trim();
    annualItems().forEach(function (i) { var n = document.getElementById('bd_' + i.id); if (n) D.items[i.id] = n.value.trim(); });
    invAccounts().forEach(function (a) { var n = document.getElementById('bi_' + a.id); if (n) D.inventory[a.id] = n.value.trim() === '' ? null : n.value.trim(); });
    return D;
  }
  UI.extra.bwSave = function () { readDraft(setupT()); UI.save({ settings: 1 }).then(function () { UI.D.bwSaved = setupT(); UI.toast('حُفظت المسودة'); UI.render(); }); };
  UI.extra.bwNext = function (t) { var T = Number(t.dataset.t); readDraft(T); UI.save({ settings: 1 }).then(function () { UI.go(invRec(T) ? 'yearLock' : 'yearInv', { t: T }); }); };
  UI.extra.bwCopy = function () {
    var T = setupT(), D = readDraft(T);
    if (!confirm('استبدال أرقام المسودة بميزانيات ' + (T - 1) + '؟')) return;
    annualItems().forEach(function (i) { D.items[i.id] = String(E.annualBudgetOf(UI.st, i, T - 1) || ''); });
    UI.save({ settings: 1 }).then(function () { UI.render(); });
  };
  /* اعتماد الجرد: كل فرق بين الدفتر والفعلي يصبح عملية «تسوية» بتاريخ 31 ديسمبر، ويُحفظ سجل الجرد (الميثاق 6) */
  UI.extra.bwInv = function (t) {
    var T = Number(t.dataset.t), D = readDraft(T), s = UI.st, date = eveOf(T), b = E.balances(s), rows = [], errs = [];
    if (invRec(T)) return fail(['الجرد معتمد سابقاً.']);
    if (UI.today() < date) errs.push('الاعتماد يفتح يوم 31 ديسمبر.');
    invAccounts().forEach(function (a) {
      var v = D.inventory[a.id]; if (v == null || v === '') { errs.push('لم تكتب رصيد: ' + a.name); return; }
      var n = UI.pf(v); if (isNaN(n)) { errs.push('رقم غير صحيح: ' + a.name); return; }
      rows.push({ id: a.id, name: a.name, app: E.riyal(b[a.id] || 0), actual: n, diff: E.riyal(E.cents(n) - (b[a.id] || 0)) });
    });
    if (errs.length) return fail(errs);
    var dif = rows.filter(function (r) { return Math.abs(r.diff) >= 0.005; }), pend = E.pendingTransfers(s).filter(function (x) { return x.reason !== 'salary'; }).length;
    if (!confirm('اعتماد جرد ' + (T - 1) + '؟\n' + (dif.length ? dif.map(function (r) { return r.name + ': ' + (r.diff > 0 ? '+' : '') + f2(r.diff); }).join('\n') : 'كل الحسابات مطابقة') + (pend ? '\nتنبيه: فيه ' + pend + ' تحويل معلّق. إن كان منفّذاً في البنك فألغِ الآن وعلّمه «تم».' : ''))) return;
    var now = new Date().toISOString(), ops = dif.map(function (r) {
      var o = { id: E.newId('op'), kind: 'settlement', inv: true, amount: Math.abs(r.diff), sign: r.diff > 0 ? 1 : -1, date: date, accountId: r.id, note: 'تسوية جرد ' + date, createdAt: now, updatedAt: now, uploadedAt: '' };
      s.ops.push(o); r.opId = o.id; return o;
    });
    set().yearInv = set().yearInv || {}; set().yearInv[T] = { date: date, at: now, rows: rows, seal: E.makeSeal(s, 'y' + T, date, rows.map(function (r) { return r.id; }), true, now) };
    UI.sortOps(); UI.save({ ops: ops, settings: 1 }).then(function () { UI.toast('اعتُمد الجرد'); UI.cur.err = null; UI.render(); });
  };
  UI.extra.yearInvUndo = function (t) {
    var T = Number(t.dataset.t), rec = invRec(T), s = UI.st, changed = [];
    if (!rec || lockedMeta(T)) return;
    if (!confirm('التراجع عن الجرد؟ تُلغى تسوياته وترجع الأرقام المكتوبة للمسودة.')) return;
    var D = draft(T);
    rec.rows.forEach(function (r) { D.inventory[r.id] = String(r.actual); var o = r.opId && E.op(s, r.opId); if (o && !o.voided) { var x = E.voidOp(s, o.id); if (x.ok) changed.push(o); } });
    delete set().yearInv[T];
    UI.save({ ops: changed, settings: 1 }).then(function () { UI.toast('أُلغي الجرد'); UI.render(); });
  };
  UI.extra.bwLock = function (t) {
    var T = Number(t.dataset.t), D = readDraft(T), s = UI.st, inst = UI.pf(draftInst(T)), errs = [], tot = 0, items = {}, rec = invRec(T);
    if (lockedMeta(T)) return;
    if (!rec) errs.push('اعتمد الجرد أولاً.');
    if (isNaN(inst) || inst <= 0) errs.push('اكتب القسط الشهري للسنوي.');
    annualItems().forEach(function (i) { var v = UI.pf(D.items[i.id]); v = isNaN(v) ? 0 : v; if (v < 0) errs.push('ميزانية سالبة: ' + i.name); items[i.id] = v; tot += v; });
    var ann = Math.round(inst * 12 * 100) / 100;
    if (!isNaN(inst) && tot > ann + 0.99) errs.push('مجموع البنود ' + f0(tot) + ' يتجاوز الميزانية السنوية ' + f0(ann) + ' بـ ' + f0(tot - ann) + '.');
    if (tot <= 0) errs.push('لم تكتب ميزانية لأي بند.');
    if (errs.length) return fail(errs);
    if (!confirm('اعتماد ميزانية ' + T + ' وقفلها؟\nمجموع البنود ' + f0(tot) + '، والقسط ' + f0(inst) + ' (السنوية ' + f0(ann) + ').' + (ann - tot > 0.99 ? '\nغير موزَّع: ' + f0(ann - tot) : '') + '\nبعد القفل لا تُعدَّل.')) return;
    freeze(T - 1);
    var inv = {}; rec.rows.forEach(function (r) { inv[r.id] = { app: r.app, actual: r.actual }; });
    var yb = budAll(); yb[T] = items;
    metaAll()[T] = { locked: true, lockedAt: UI.today(), installment: inst, inventory: inv, moves: [] };
    delete set().budgetDraft;
    UI.activateYears();
    UI.save({ settings: 1, items: 1 }).then(function () { UI.toast('اعتُمدت ميزانية ' + T); UI.back(); });
  };

  /* ---------- نقل ميزانية بين بنود (السنة الحالية المقفلة) ---------- */
  S.moveBudget = function () {
    var s = UI.st, D = UI.D, Y = curYear(), h = UI.err(), its = annualItems();
    if (!its.length) return UI.page('نقل ميزانية', '<div class="empty">لا بنود سنوية</div>');
    var opts = its.map(function (i) { var a = E.annualRemaining(s, i.id, Y); return { v: i.id, t: i.name + ' · متبقي ' + f0(a ? a.remaining : 0) }; });
    if (!D.mvfrom) D.mvfrom = its[0].id; if (!D.mvto) D.mvto = (its[1] || its[0]).id;
    h += '<div class="card" style="font-size:14px;color:#5b6475">لا يتغير إجمالي ' + Y + ' ولا القسط. يُنقل المبلغ من متبقي بند إلى بند آخر (مثل تمويل بند جديد)، ويُسجَّل بتاريخه، وتبقى الميزانية الأصلية محفوظة.</div>';
    h += UI.rowSel('من بند', 'mvfrom', opts, D.mvfrom) + UI.rowSel('إلى بند', 'mvto', opts, D.mvto) + UI.rowText('المبلغ', 'mvamt', D.mvamt, '', '', 'decimal') + UI.rowText('ملاحظة', 'mvnote', D.mvnote, 'اختياري');
    var mv = (metaAll()[Y] && metaAll()[Y].moves) || [];
    if (mv.length) { h += '<div class="sect">نقولات ' + Y + '</div>'; mv.slice().reverse().forEach(function (x) { h += '<div class="row"><span class="l">' + esc(UI.itemName(x.from)) + ' ← ' + esc(UI.itemName(x.to)) + '<small>' + esc(x.date) + (x.note ? ' · ' + esc(x.note) : '') + '</small></span><span class="v">' + f2(x.amount) + '</span></div>'; }); }
    return UI.page('نقل ميزانية بين بنود', h, '<button class="cta" data-act="mvGo">نقل</button>');
  };
  UI.extra.mvGo = function () {
    var s = UI.st, Y = curYear(), from = el('mvfrom'), to = el('mvto'), amt = UI.pf(el('mvamt')), note = el('mvnote').trim();
    if (!from || !to || from === to) return fail(['اختر بندين مختلفين.']);
    if (isNaN(amt) || amt <= 0) return fail(['اكتب مبلغاً صحيحاً.']);
    freeze(Y);
    var a = E.annualRemaining(s, from, Y);
    if (!a || amt > a.remaining + 0.005) return fail(['المبلغ أكبر من المتبقي في البند (' + f2(a ? a.remaining : 0) + ').']);
    if (!confirm('نقل ' + f2(amt) + ' من «' + UI.itemName(from) + '» إلى «' + UI.itemName(to) + '»؟')) return;
    metaAll()[Y].moves.push({ id: E.newId('mv'), date: UI.today(), from: from, to: to, amount: amt, note: note });
    UI.D = {}; UI.save({ settings: 1 }).then(function () { UI.toast('تم النقل'); UI.render(); });
  };
})();
