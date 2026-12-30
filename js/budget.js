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
  function invAccounts() { return UI.st.accounts.filter(function (a) { return !a.archived && (a.pot === 'annual' || a.pot === 'reserve' || a.pot === 'jars' || a.pot === 'loans'); }); }
  var POT = { annual: 'السنوي', reserve: 'الاحتياط', jars: 'الحصالات', loans: 'السلف' };
  /* السلف المفتوحة على الناس: لا تُجرد (ليست رصيداً في حساب)، تُعرض لتنتقل كما هي للسنة التالية */
  function receivables() { var s = UI.st, l = []; (s.people || []).forEach(function (p) { var c = E.loanOutstanding(s, p.id); if (c > 0) l.push({ name: p.name, v: E.riyal(c) }); }); return l; }

  S.budgetWindow = function () {
    var s = UI.st, T = UI.budgetTarget(), P = T - 1, h = UI.err(), m = metaAll()[T], b = E.balances(s);
    if (m && m.locked) {
      var yb = budAll()[T] || {}, tot = 0;
      h += '<div class="card"><b>ميزانية ' + T + ' معتمدة ومقفلة</b><div style="font-size:13px;color:#5b6475">منذ ' + esc(m.lockedAt || '') + ' · القسط ' + f0(m.installment || 0) + ' شهرياً. لا تُعدَّل. لنقل مبلغ بين بنود: «نقل ميزانية بين بنود».</div></div>';
      annualItems().forEach(function (i) { var v = E.annualBudgetOf(s, i, T); tot += v; h += '<div class="row"><span class="l">' + esc(i.name) + '</span><span class="v">' + f0(v) + '</span></div>'; });
      h += '<div class="row"><span class="l"><b>المجموع</b></span><span class="v"><b>' + f0(tot) + '</b></span></div>';
      return UI.page('ميزانية ' + T, h + moveRow());
    }
    var D = draft(T), inst = D.installment !== '' ? D.installment : (set().annualTransfer || '');
    h += '<div class="card" style="font-size:14px;color:#5b6475">الخطوات: (1) وثّق موجودات الأوعية، (2) اكتب ميزانية كل بند والقسط، (3) اعتمد وأقفل. بعد القفل لا تُعدَّل، وتبقى ميزانيات ' + P + ' ومصروفها محفوظة للمقارنة.</div>';
    var eve = P + '-12-31', invDate = D.invDate || (UI.today() > eve ? eve : UI.today()), nDiff = 0, nEnt = 0;
    h += '<div class="sect">1 · جرد الأوعية</div><div style="font-size:13px;color:#5b6475;margin:0 0 6px">اكتب الرصيد الفعلي لكل حساب. «اعتماد الجرد» يسجّل كل فرق عملية تسوية ظاهرة بتاريخ الجرد، فيطابق الدفتر الواقع وتبدأ السنة التالية من أرصدة حقيقية. التسوية ليست مصروفاً ولا تدخل الميزانية ولا رقم اليوم.</div>';
    h += UI.rowDate('تاريخ الجرد', 'bi_date', invDate);
    invAccounts().forEach(function (a) {
      var app = E.riyal(b[a.id] || 0), val = D.inventory[a.id] != null ? D.inventory[a.id] : '', d = val === '' ? null : E.riyal(E.cents(val) - E.cents(app));
      if (d != null) { nEnt++; if (Math.abs(d) > 0.004) nDiff++; }
      h += '<div class="row"><span class="l">' + esc(a.name) + '<small>' + (POT[a.pot] || '') + ' · في التطبيق ' + f2(app) + '<span id="bn_' + a.id + '">' + diffNote(d) + '</span></small></span><input class="inl" id="bi_' + a.id + '" inputmode="decimal" style="direction:ltr;width:38%" value="' + esc(val) + '" placeholder="الفعلي"></div>';
    });
    var rc = receivables();
    if (rc.length) h += '<div class="card" style="font-size:14px"><b>مستحق على الناس: ' + f2(rc.reduce(function (t, r) { return t + r.v; }, 0)) + '</b><div style="color:#5b6475;margin-top:4px">' + rc.map(function (r) { return esc(r.name) + ' ' + f2(r.v); }).join(' · ') + '</div><div style="font-size:12.5px;color:#5b6475;margin-top:4px">لا يُجرد: ينتقل للسنة التالية كما هو، وما خرج من «وعاء السلف» ظاهر في رصيده أعلاه.</div></div>';
    if (D.invDone) h += '<div class="card" style="font-size:14px"><b>اعتُمد الجرد بتاريخ ' + esc(D.invDone.date) + '</b><div style="color:#5b6475;margin-top:4px">' + D.invDone.rows.map(function (r) { return esc(r.name) + ' ' + (r.diff > 0 ? '+' : '') + f2(r.diff); }).join(' · ') + '</div></div>';
    h += '<div id="bw_act">' + invAction(nDiff, nEnt) + '</div>';
    h += '<div class="sect">2 · ميزانية ' + T + '</div>' + UI.rowText('القسط الشهري للسنوي', 'bd_inst', inst, 'مثال: 8000', '', 'decimal');
    var itot = 0; annualItems().forEach(function (i) { var v = UI.pf(D.items[i.id]); itot += isNaN(v) ? 0 : v; });
    var ann = Math.round(UI.pf(inst) * 12 * 100) / 100; if (isNaN(ann)) ann = 0;
    h += '<div class="card" style="display:flex;justify-content:space-between"><span>الميزانية السنوية = القسط × 12</span><b>' + f0(ann) + '</b></div>';
    h += '<button class="item" data-act="bwCopy"><span style="color:#1557b0">نسخ ميزانيات ' + P + ' كمسودة</span></button>';
    annualItems().forEach(function (i) {
      var ar = E.annualRemaining(s, i.id, P), pv = D.items[i.id] != null ? D.items[i.id] : '';
      h += '<div class="row"><span class="l">' + esc(i.name) + '<small>' + P + ': ميزانية ' + f0(ar ? ar.budget : 0) + ' · صُرف ' + f0(ar ? ar.used : 0) + '</small></span><input class="inl" id="bd_' + i.id + '" inputmode="decimal" style="direction:ltr;width:30%" value="' + esc(pv) + '" placeholder="0"></div>';
    });
    h += '<div class="card" style="display:flex;justify-content:space-between;margin-top:10px"><span>مجموع البنود (في المسودة المحفوظة)</span><b>' + f0(itot) + ' / ' + f0(ann) + '</b></div>' + (itot > ann + 0.99 ? '<div class="err">المجموع يتجاوز الميزانية السنوية بـ ' + f0(itot - ann) + '.</div>' : (ann - itot > 0.99 ? '<div style="font-size:13px;color:#5b6475">غير موزَّع: ' + f0(ann - itot) + '</div>' : ''));
    h += moveRow();
    return UI.page('إعداد ميزانية ' + T, h, '<button class="cta sec" data-act="bwSave">حفظ المسودة</button><button class="cta" data-act="bwLock">اعتماد وقفل ميزانية ' + T + '</button>');
  };
  function diffNote(d) { return d == null || isNaN(d) ? '' : (Math.abs(d) < 0.005 ? ' · مطابق' : ' · الفرق ' + f2(d)); }
  function invAction(nDiff, nEnt) {
    if (nDiff) return '<button class="cta sec" data-act="bwInv">اعتماد الجرد وتسوية ' + nDiff + (nDiff === 1 ? ' فرق' : ' فروق') + '</button>';
    return nEnt ? '<div style="font-size:13px;color:#1a8f5a;margin:6px 0">الدفتر يطابق الفعلي في كل ما أدخلت.</div>' : '';
  }
  /* ما يُكتب في نافذة الميزانية يدخل المسودة فوراً، فلا يضيع بتغيير التاريخ أو الخروج، ويظهر الفرق وزر الاعتماد أثناء الكتابة.
     التقاط (capture) ليسبق إعادة الرسم عند تغيير التاريخ. */
  function liveDraft(e) {
    var id = e.target && e.target.id; if (!id || !/^(bi_|bd_)/.test(id) || !document.getElementById('bi_date')) return;
    var T = UI.budgetTarget(), D = readDraft(T), b = E.balances(UI.st), nDiff = 0, nEnt = 0;
    invAccounts().forEach(function (a) {
      var v = D.inventory[a.id], d = v == null || v === '' ? null : E.riyal(E.cents(UI.pf(v)) - (b[a.id] || 0)), n = document.getElementById('bn_' + a.id);
      if (d != null && !isNaN(d)) { nEnt++; if (Math.abs(d) > 0.004) nDiff++; }
      if (n) n.textContent = diffNote(d);
    });
    var box = document.getElementById('bw_act'); if (box) box.innerHTML = invAction(nDiff, nEnt);
    if (e.type === 'change') UI.save({ settings: 1 });
  }
  if (typeof document !== 'undefined' && document.addEventListener) { document.addEventListener('input', liveDraft, true); document.addEventListener('change', liveDraft, true); }
  function readDraft(T) {
    var D = draft(T);
    D.installment = el('bd_inst').trim();
    if (el('bi_date')) D.invDate = el('bi_date');
    annualItems().forEach(function (i) { var n = document.getElementById('bd_' + i.id); if (n) D.items[i.id] = n.value.trim(); });
    invAccounts().forEach(function (a) { var n = document.getElementById('bi_' + a.id); if (n) D.inventory[a.id] = n.value.trim() === '' ? null : n.value.trim(); });
    return D;
  }
  UI.extra.bwSave = function () { readDraft(UI.budgetTarget()); UI.save({ settings: 1 }).then(function () { UI.toast('حُفظت المسودة'); UI.render(); }); };
  UI.extra.bwCopy = function () {
    var T = UI.budgetTarget(), D = readDraft(T);
    if (!confirm('استبدال أرقام المسودة بميزانيات ' + (T - 1) + '؟')) return;
    annualItems().forEach(function (i) { D.items[i.id] = String(E.annualBudgetOf(UI.st, i, T - 1) || ''); });
    UI.save({ settings: 1 }).then(function () { UI.render(); });
  };
  /* اعتماد الجرد: كل فرق بين الدفتر والفعلي يصبح عملية «تسوية» بتاريخ الجرد (الميثاق 6) */
  UI.extra.bwInv = function () {
    var T = UI.budgetTarget(), D = readDraft(T), s = UI.st, date = D.invDate || UI.today(), b = E.balances(s), rows = [], errs = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errs.push('اختر تاريخ الجرد.'); else if (date > UI.today()) errs.push('تاريخ الجرد لا يكون في المستقبل.');
    invAccounts().forEach(function (a) {
      var v = D.inventory[a.id]; if (v == null || v === '') return;
      var n = UI.pf(v); if (isNaN(n)) { errs.push('رقم غير صحيح: ' + a.name); return; }
      var d = E.riyal(E.cents(n) - (b[a.id] || 0)); if (Math.abs(d) >= 0.005) rows.push({ id: a.id, name: a.name, diff: d });
    });
    if (errs.length) return fail(errs);
    if (!rows.length) return fail(['لا فروق لتسويتها.']);
    if (!confirm('اعتماد الجرد بتاريخ ' + date + '؟\n' + rows.map(function (r) { return r.name + ': ' + (r.diff > 0 ? '+' : '') + f2(r.diff); }).join('\n') + '\nتُسجَّل تسويات ظاهرة، ولا تدخل الميزانية ولا رقم اليوم.')) return;
    var now = new Date().toISOString(), ops = rows.map(function (r) {
      var o = { id: E.newId('op'), kind: 'settlement', inv: true, amount: Math.abs(r.diff), sign: r.diff > 0 ? 1 : -1, date: date, accountId: r.id, note: 'تسوية جرد ' + date, createdAt: now, updatedAt: now, uploadedAt: '' };
      s.ops.push(o); return o;
    });
    D.invDone = { date: date, rows: rows.map(function (r) { return { name: r.name, diff: r.diff }; }) };
    UI.save({ ops: ops, settings: 1 }).then(function () { UI.toast('اعتُمد الجرد: ' + rows.length + (rows.length === 1 ? ' تسوية' : ' تسويات')); UI.render(); });
  };
  UI.extra.bwLock = function () {
    var T = UI.budgetTarget(), D = readDraft(T), s = UI.st, inst = UI.pf(D.installment), errs = [], tot = 0, items = {};
    if (isNaN(inst) || inst <= 0) errs.push('اكتب القسط الشهري للسنوي.');
    annualItems().forEach(function (i) { var v = UI.pf(D.items[i.id]); v = isNaN(v) ? 0 : v; if (v < 0) errs.push('ميزانية سالبة: ' + i.name); items[i.id] = v; tot += v; });
    var ann = Math.round(inst * 12 * 100) / 100;
    if (!isNaN(inst) && tot > ann + 0.99) errs.push('مجموع البنود ' + f0(tot) + ' يتجاوز الميزانية السنوية ' + f0(ann) + ' بـ ' + f0(tot - ann) + '.');
    if (tot <= 0) errs.push('لم تكتب ميزانية لأي بند.');
    if (errs.length) return fail(errs);
    if (!confirm('اعتماد ميزانية ' + T + ' وقفلها؟\nمجموع البنود ' + f0(tot) + '، والقسط ' + f0(inst) + ' (السنوية ' + f0(ann) + ').\nبعد القفل لا تُعدَّل، وتُثبَّت ميزانيات ' + (T - 1) + ' كما هي.')) return;
    freeze(T - 1);
    var inv = {}; invAccounts().forEach(function (a) { var v = D.inventory[a.id]; if (v != null && v !== '') { var n = UI.pf(v); if (!isNaN(n)) inv[a.id] = { app: E.riyal(E.balances(s)[a.id] || 0), actual: n }; } });
    var yb = budAll(); yb[T] = items;
    metaAll()[T] = { locked: true, lockedAt: UI.today(), installment: inst, inventory: inv, moves: [] };
    delete set().budgetDraft;
    UI.activateYears();
    UI.save({ settings: 1, items: 1 }).then(function () { UI.toast('اعتُمدت ميزانية ' + T); UI.cur.err = null; UI.render(); });
  };

  function moveRow() {
    var Y = curYear();
    return UI.budgetLocked(Y) ? '<div class="sect">السنة الحالية ' + Y + '</div><button class="item" data-go="moveBudget"><span>نقل ميزانية بين بنود<div class="s">يموّل بنداً من متبقي بند آخر دون تغيير الإجمالي</div></span>' + UI.ic('chev', 18) + '</button>' : '';
  }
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
