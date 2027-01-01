(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc;
  var $ = function (s) { return document.querySelector(s); };
  var RESET = { transfer: 1, income: 1, debtNew: 1, jarNew: 1, closeMonth: 1, refundList: 1, accountEdit: 1, fxCharge: 1 };
  var LIVE = { ramount: 1, jtarget: 1, jmonths: 1, jinst: 1, jopen: 1, jdamount: 1, cmactual: 1, cmrate: 1, cmsal: 1, hq: 1, mtext: 1, rq: 1 };

  UI.render = function () {
    var f = S[UI.cur.name]; if (!f) { UI.cur = { name: 'main', p: {} }; f = S.main; }
    $('#app').innerHTML = f(UI.cur.p);
    homeBtn();
    UI.stuck();
    if (UI.cur.base == null) UI.cur.base = snap();
    UI.animNum();
  };
  /* M12: زر «الرئيسية» من المستوى الثاني تحت القائمة وأعمق (القائمة ← الإعدادات ← الميزانية). لا يظهر في شاشات الإدخال والتعديل حتى لا يضيع المكتوب */
  var ENTRY = 'amount entry entryAnnual entryBig entryLines editOp editTr transfer income refundForm loanRepay debtNew debtPay toLoan ocrReview moveBudget jarDeposit jarNew jarEdit fxCharge closeMonth tripNew tripEdit projectNew projectEdit projLine projOpt carNew maintNew maintPaste partNew entityNew entityEdit siteEdit accountNew accountEdit zkPay zkCaseEdit zkImport zkOwners openActual'.split(' ');
  function homeBtn() {
    if (UI.stack.length < 3 || ENTRY.indexOf(UI.cur.name) >= 0) return;
    var top = document.querySelector('#app .top'); if (!top || top.querySelector('.sv')) return;
    var b = document.createElement('button');
    b.className = 'ibtn hm'; b.setAttribute('data-act', 'goHome'); b.setAttribute('aria-label', 'الرئيسية'); b.style.marginInlineStart = 'auto';
    b.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6"/></svg>';
    top.appendChild(b);
  }
  /* M13: حارس التغييرات غير المحفوظة عند «رجوع» و«الرئيسية» في كل صفحة فيها «حفظ» */
  function snap() { var o = {}, D = UI.D || {}; Object.keys(D).sort().forEach(function (k) { if (k !== 'bmAll' && k !== 'bwSaved') o[k] = D[k]; }); return JSON.stringify(o); }
  function hasSave() { return Array.prototype.some.call(document.querySelectorAll('#app [data-act]'), function (b) { return /save/i.test(b.getAttribute('data-act')); }); }
  UI.dirtyNow = function () { return hasSave() && UI.cur.base != null && snap() !== UI.cur.base; };
  /* بعد ضغط «حفظ» ونجاح الكتابة تصير القيم الحالية هي المرجع */
  var saving = null;
  function hookStore() {
    var st = UI.store; if (!st || st.guarded) return; st.guarded = true;
    ['saveColl', 'saveSettings'].forEach(function (n) {
      var f = st[n]; if (!f) return;
      st[n] = function () {
        var pg = saving, r = f.apply(this, arguments);
        if (pg) r.then(function () { setTimeout(function () { if (UI.cur === pg) pg.base = snap(); }, 50); });
        return r;
      };
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    hookStore();
    if (/save|^bwNext$/i.test(t.dataset.act)) { saving = UI.cur; setTimeout(function () { saving = null; }, 1500); }
  }, true);
  var ENTRY1 = ['amount', 'entry', 'entryAnnual', 'entryBig', 'editOp'];
  function mayLeave(toHome) {
    var prev = UI.stack[UI.stack.length - 1];
    /* الرجوع من «الأصناف» إلى صفحة المبلغ لا يضيّع شيئاً */
    var keeps = !toHome && UI.cur.name === 'entryLines' && prev && ENTRY1.indexOf(prev.name) >= 0;
    var lost = !keeps && (UI.dirtyNow() || (toHome && UI.stack.some(function (p) { return p.dirty; })));
    return !lost || confirm('عندك تغييرات ما انحفظت، تطلع بدون حفظ؟');
  }
  UI.stuck = function () { var t = document.querySelector('#app .top'); if (t) t.classList.toggle('stuck', window.scrollY > 2); };
  window.addEventListener('scroll', UI.stuck, { passive: true });
  /* حركة الرقم اليومي: ينزل (أو يصعد) من القيمة السابقة إلى الجديدة */
  UI.animNum = function () {
    var e = document.getElementById('dnum'); if (!e || e.dataset.from == null) return;
    var a = Number(e.dataset.from), b = Number(e.dataset.to), dur = 1100, t0 = null;
    delete e.dataset.from;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { e.textContent = UI.f0(b); return; }
    function step(ts) {
      if (!document.body.contains(e)) return;
      if (t0 == null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur), v = a + (b - a) * (1 - Math.pow(1 - k, 3));
      e.textContent = UI.f0(k >= 1 ? b : v);
      if (k < 1) requestAnimationFrame(step);
    }
    setTimeout(function () { requestAnimationFrame(step); }, 350);
  };
  function rerenderKeep() {
    var a = document.activeElement, id = a && a.id, pos = a && a.selectionStart;
    UI.render();
    if (id) { var n = document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (e) {} } }
  }
  function fail(errs) { UI.cur.err = errs; UI.render(); window.scrollTo(0, document.body.scrollHeight); }
  UI.fail = fail;
  function lastAcc(pot) { var l = UI.st.settings.lastAcc || {}; return l[pot] || UI.st.settings.mainAccount[pot === 'offBudget' ? 'reserve' : 'monthly']; }
  function nv(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  var num = function (id) { var v = UI.pf(nv(id)); return isNaN(v) ? 0 : v; };

  /* ---------- النقرات ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-pick],[data-key],[data-act],[data-tog],[data-hist],[data-hist-m],[data-tmode],[data-dtab],[data-jmode],[data-cmshift]');
    if (!t) return;
    var d = t.dataset, s = UI.st;
    if (d.go) {
      if (RESET[d.go]) UI.D = {};
      var p = d.p ? JSON.parse(d.p) : {};
      if (d.go === 'transfer') { UI.D = {}; if (p.loan) UI.D = { tmode: 'loan', tdate: UI.today() }; }
      if (d.go === 'categories' && !p.annual) UI.D = {};
      return UI.go(d.go, p);
    }
    if (d.pick) {
      var it = E.item(s, d.pick);
      UI.D = { itemId: it.id, amountStr: '', date: UI.today(), accountId: lastAcc(it.pot), note: '' };
      if (UI.entPre) { UI.D.entityId = UI.entPre; UI.entPre = ''; }
      return UI.go('amount');
    }
    if (d.key) {
      var D = UI.D, k = d.key, dg = String(Math.round((UI.pf(D.amountStr) || 0) * 100));
      if (dg === '0') dg = '';
      if (k === '⌫') dg = dg.slice(0, -1); else if (dg.length + k.length <= 9) dg += k;
      dg = dg.replace(/^0+/, '');
      D.amountStr = dg ? (Number(dg) / 100).toFixed(2) : '';
      var disp = document.getElementById('amtdisp'); if (disp) disp.textContent = D.amountStr || '0.00'; if (UI.fxLine) UI.fxLine(); return;
    }
    if (d.tog) { UI.D[d.tog] = !UI.D[d.tog]; if (d.tog === 'onCredit' && UI.D.onCredit) UI.D.documentOnly = false; if (d.tog === 'documentOnly' && UI.D.documentOnly) UI.D.onCredit = false; if (d.tog === 'isExceptional' && UI.D.isExceptional) UI.D.paidMonthly = false; if (d.tog === 'paidMonthly' && UI.D.paidMonthly) UI.D.isExceptional = false; if (d.tog === 'eexc' && UI.D.eexc) UI.D.epm = false; if (d.tog === 'epm' && UI.D.epm) UI.D.eexc = false; return UI.render(); }
    if (d.hist) { UI.H.tab = d.hist; return UI.render(); }
    if (d.histM) { UI.H.month = UI.shiftMonth(UI.H.month, Number(d.histM) * (UI.H.tab === 'annual' ? 12 : 1)); return UI.render(); }
    if (d.tmode) { UI.D.tmode = d.tmode; return UI.render(); }
    if (d.dtab) { UI.D.dtab = d.dtab; return UI.render(); }
    if (d.jmode) { UI.D.jmode = d.jmode; return UI.render(); }
    if (d.cmshift) { UI.D.cmFor = UI.shiftMonth(UI.D.cmFor, Number(d.cmshift)); return UI.render(); }
    if (d.act && A[d.act]) A[d.act](t); else if (d.act && UI.extra && UI.extra[d.act]) UI.extra[d.act](t);
  });

  /* ---------- الحقول ---------- */
  /* لا تُسجَّل حركة مال بتاريخ بعد اليوم (الميثاق 8): تُفسد تسوية الإقفال. مواعيد السداد والاستحقاق والوصول خارج هذا المنع */
  UI.FUTURE = 'التاريخ بعد اليوم. سجّلها يوم ما تصير.';
  UI.isFuture = function (d) { return !!d && d > UI.today(); };
  var noFuture = function (name, at) {
    var base = E[name]; if (!base) return;
    E[name] = function () { var x = arguments[at]; return x && UI.isFuture(x.date) ? { ok: false, errors: [UI.FUTURE] } : base.apply(this, arguments); };
  };
  noFuture('create', 1); noFuture('jarDeposit', 1); noFuture('purchaseFromJar', 1); noFuture('purchaseFromProjectJar', 1); noFuture('editOp', 2);
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el.id) return;
    if (el.id === 'hq') { UI.H.q = el.value.replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 1632; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 1776; }).replace(/٫/g, '.'); return rerenderKeep(); }
    if (el.id === 'entq') { UI.entQ = el.value; return rerenderKeep(); }
    if (el.id === 'vq') { UI.vQ = el.value; return rerenderKeep(); }
    if (el.id === 'pq') { UI.pQ = el.value; return rerenderKeep(); }
    var im = el.getAttribute && el.getAttribute('inputmode'); if ((im === 'decimal' || im === 'numeric') && /[^0-9.\-]/.test(el.value)) { var nn = UI.nd(el.value); if (nn !== el.value) el.value = nn; }
    UI.D[el.id] = el.value;
    var lm = /^(ld|ltx)_(\d+)$/.exec(el.id);
    if (lm && UI.lineSugHtml) { var it0 = E.item(UI.st, UI.D.itemId), box = document.getElementById((lm[1] === 'ld' ? 'lsug_' : 'tsug_') + lm[2]); if (box && it0) box.innerHTML = lm[1] === 'ld' ? UI.lineSugHtml(it0, lm[2], el.value) : UI.tagSugHtml(it0, lm[2], el.value); return; }
    if (el.id === 'supplier') { var box = document.getElementById('supsug'); if (box && UI.supSugHtml) box.innerHTML = UI.supSugHtml(E.item(UI.st, UI.D.itemId), el.value); }
    if (/^cma_/.test(el.id)) UI.cur.err = null;
    if (LIVE[el.id] || /^l[qp]_\d+$/.test(el.id) || /^cma_/.test(el.id)) rerenderKeep();
  });
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el.id) return;
    if (el.id === 'impfile') return importFile(el.files[0]);
    if (el.id === 'dbfile') return UI.extra.dbFile(el.files[0]);
    if (el.id === 'ffile') return UI.extra.formsFile(el.files[0]);
    if (el.tagName === 'SELECT' && el.value === '__new') { var id = UI.askPerson(); UI.D[el.id] = id || ''; return UI.render(); }
    UI.D[el.id] = el.value;
    if (el.id === 'eitem' || el.id === 'itemId') { UI.D.tagIds = []; for (var k in UI.D) if (/^lt_/.test(k)) delete UI.D[k]; }
    if (el.tagName === 'SELECT' || el.type === 'date') UI.render();
  });

  /* ---------- الإجراءات ---------- */
  UI.loadEdit = function (o) {
  var n = (o.details || []).length;
  UI.D = { eamt: String(o.amount), eitem: o.itemId, eacc: o.accountId, edate: o.date, enote: o.note || '', eexc: !!o.isExceptional, epm: !!o.paidMonthly, ecar: o.carId || '', eodo: o.odo ? String(o.odo) : '', nlines: Math.max(1, n), eloaded: o.id, tagIds: (o.tagIds || []).slice() };
  (o.details || []).forEach(function (d, i) { UI.D['ld_' + i] = d.desc || ''; UI.D['lq_' + i] = d.qty ? String(d.qty) : ''; UI.D['lp_' + i] = d.price ? String(d.price) : ''; if (d.tagId) UI.D['lt_' + i] = d.tagId; if (d.att && d.att.length) UI.D['la_' + i] = d.att.slice(); });
};
  /* تنبيه (لا منع): رصيد الحساب مع الحوالات المعلّقة الواردة والصادرة لا يكفي المبلغ */
  UI.lowBalance = function (accId, amount) {
    var s = UI.st, a = accId && E.account(s, accId); if (!a || !(amount > 0)) return null;
    var bal = E.balances(s)[accId]; if (bal == null) return null;
    var pin = 0, pout = 0;
    s.transfers.forEach(function (t) { if (t.status !== 'pending') return; if (t.toAccountId === accId) pin += Math.round(t.amount * 100); if (t.fromAccountId === accId) pout += Math.round(t.amount * 100); });
    var avail = bal + pin - pout, need = Math.round(amount * 100);
    if (avail >= need) return null;
    var f = function (c) { return UI.f2(c / 100); };
    return 'رصيد «' + a.name + '» ' + f(bal) + (pin || pout ? ' (مع التحويلات المعلّقة: ' + f(avail) + ')' : '') + ' أقل من المبلغ ' + f(need) + ' بـ ' + f(need - avail) + '.\nحوّل ' + f(need - avail) + ' إلى «' + a.name + '» قبل الدفع، أو تأكد أن الدفع تم فعلاً.\nمتابعة الحفظ؟';
  };
var A = {
    back: function () { if (mayLeave()) UI.back(); },
    goHome: function () { if (mayLeave(true)) UI.home(); },
    home: function () { if (mayLeave(true)) UI.home(); },
    aitem: function (el) { UI.H.aitem = el.dataset.i || ''; UI.render(); },
    sscope: function (el) { UI.H.scope = el.dataset.s; UI.H.sopen = {}; UI.render(); },
    sopen: function (el) { var o = UI.H.sopen = UI.H.sopen || {}, m = el.dataset.m; if (o[m]) delete o[m]; else o[m] = 1; UI.render(); },
    amonth: function (el) { var o = UI.H.aopen = UI.H.aopen || {}, m = el.dataset.m; if (o[m]) delete o[m]; else o[m] = 1; UI.render(); },
    rebuildNow: function () { var n = UI.rebuildCloses(); UI.save({ settings: 1 }).then(function () { UI.toast('أُعيد بناء ' + UI.ar(n) + ' يوماً'); UI.render(); }); },
    toggleSearch: function () { UI.H.search = !UI.H.search; UI.render(); if (UI.H.search) { var q = document.getElementById('hq'); if (q) q.focus(); } },
    amountNext: function () {
      var D = UI.D, v = UI.pf(D.amountStr);
      if (!(v > 0) && !(UI.carMode && UI.carMode(D) === 'shop')) { return fail(['اكتب المبلغ أولاً']); }
      UI.cur.err = null;
      var it = E.item(UI.st, D.itemId);
      UI.go('entryLines');
    },
    quickSave: function () {
      var D = UI.D, v = UI.pf(D.amountStr);
      if (UI.carMode && UI.carMode(D)) return A.amountNext();
      if (!(v > 0)) return fail(['اكتب المبلغ أولاً']);
      UI.cur.err = null;
      if (UI.projNeedsEntry && UI.projNeedsEntry()) return A.amountNext();
      A.saveExpense();
    },
    toggleGapAll: function () { UI.D.showGapAll = !UI.D.showGapAll; UI.render(); },
    toggleGap: function () { UI.D.showGap = !UI.D.showGap; UI.render(); },
    toggleLines: function () { UI.D.showLines = !UI.D.showLines; UI.render(); },
    toggleTag: function (t) { var a = UI.D.tagIds = UI.D.tagIds || [], i = a.indexOf(t.dataset.id); if (i >= 0) a.splice(i, 1); else a.push(t.dataset.id); UI.render(); },
    newTag: function () {
      var it = E.item(UI.st, UI.cur.name === 'editOp' ? UI.D.eitem : UI.D.itemId), n = prompt('اسم الوسم الجديد'); if (!n || !n.trim()) return; n = n.trim();
      it.tags = it.tags || []; var ex = it.tags.filter(function (x) { return x.name === n; })[0];
      if (!ex) { ex = { id: E.newId('tg'), name: n }; it.tags.push(ex); } else ex.archived = false;
      var a = UI.D.tagIds = UI.D.tagIds || []; if (a.indexOf(ex.id) < 0) a.push(ex.id);
      UI.save({ items: 1 }).then(function () { UI.render(); });
    },
    pickRecip: function (t) { UI.D.supplier = t.dataset.name; UI.render(); },
    newRecip: function () { var n = prompt('اسم فرد العائلة'); if (!n || !n.trim()) return; var p = UI.personFromName(n); p.isFamily = true; UI.D.supplier = p.name; UI.save({ people: true }); UI.render(); },
    editTrAcc: function (t) {
      var s = UI.st, tr = E.byId(s.transfers, t.dataset.id), pot = E.potOfAccount(s, tr.toAccountId), l = s.accounts.filter(function (a) { return !a.archived && a.pot === pot; });
      var v = prompt('إلى أي حساب وصل التحويل فعلاً؟ اكتب الرقم:\n' + l.map(function (a, i) { return (i + 1) + ' - ' + a.name + (a.id === tr.toAccountId ? ' (الحالي)' : ''); }).join('\n'), ''); if (!v) return;
      var a = l[Number(UI.pf(v)) - 1]; if (!a) return UI.toast('رقم غير صحيح');
      tr.toAccountId = a.id; UI.save({ transfers: 1 }).then(function () { UI.toast('تم التعديل'); UI.render(); });
    },
    addLine: function () { UI.D.nlines = (UI.D.nlines || 1) + 1; UI.render(); },
    toggleOpts: function () { UI.D.showOpts = !UI.D.showOpts; UI.render(); },
    logCharity: function () { var it = UI.st.items.filter(function (i) { return i.key === 'charity'; })[0]; UI.D = { itemId: it.id, amountStr: '', date: UI.today(), accountId: lastAcc('monthly'), note: '' }; UI.go('amount'); },
    dismiss: function (t) { var s = UI.st.settings; s.dismissed = s.dismissed || {}; s.dismissed[t.dataset.rkey] = 1; UI.save({ settings: true }); UI.render(); },
    saveExpense: function () {
      if (UI.D && UI.D.editId && UI.saveEditEntry) return UI.saveEditEntry();
      var s = UI.st, madeTag = UI.ensureLineTags ? UI.ensureLineTags() : false, input = UI.buildExpense(), created = false;
      var cm = UI.carMode ? UI.carMode(UI.D) : '';
      if (cm === 'shop' && !(input.amount > 0)) {
        /* المبلغ الفاضي = مجموع السطور المسعّرة، وإن لم تكن فقيد بلا دفع */
        var sum = (input.details || []).reduce(function (t, d) { return t + Math.round((d.qty || 1) * (d.price || 0) * 100) / 100; }, 0);
        if (sum > 0) { input.amount = Math.round(sum * 100) / 100; UI.D.amountStr = String(input.amount); } else return UI.carRecordOnly(input, UI.D);
      }
      if (UI.carFields) { var ce = UI.carFields(input, UI.D); if (ce.length) return fail(ce); }
      var fi = E.item(s, input.itemId); if (fi && UI.FAMILY_ITEMS.indexOf(fi.name) >= 0 && fi.name !== 'العطاء' && (UI.D.supplier || '').trim() && !input.onCredit) { var fp = UI.personFromName(UI.D.supplier); if (fp && !fp.isFamily) { fp.isFamily = true; } created = true; }
      if (input.personId === '__pending') { input.personId = UI.personFromName(UI.D.supplier).id; created = true; }
      if (!input.pjarId && !input.jarId && !input.onCredit && !input.documentOnly && !input.paidMonthly && input.kind === 'expense') { var lw = UI.lowBalance(input.accountId, input.amount); if (lw && !confirm(lw)) return; }
      var pjOk = UI.projPrepare ? UI.projPrepare(input) : true; if (pjOk === false) return;
      var r = input.pjarId ? E.purchaseFromProjectJar(s, input) : input.jarId ? E.purchaseFromJar(s, input) : E.create(s, input);
      if (!r.ok) { if (created) { /* الشخص يبقى، لا ضرر */ } return fail(r.errors); }
      if (UI.attAfter) UI.attAfter(r.ops[0]);
      if (!input.jarId && !input.pjarId) E.commit(s, r);
      var linkedProj = UI.projAfterSave ? UI.projAfterSave(r.ops[0].id) : false;
      if (UI.carAfterSave) UI.carAfterSave(input);
      var it = E.item(s, input.itemId); s.settings.lastAcc = s.settings.lastAcc || {}; if (input.accountId) s.settings.lastAcc[it.pot === 'monthly' ? 'monthly' : it.pot === 'offBudget' ? 'offBudget' : 'annual'] = input.accountId;
      if (UI.D.childOf) { var lk = E.linkOp(s, r.ops[0].id, UI.D.childOf); if (!lk.ok) setTimeout(function () { UI.toast('حُفظت بلا ربط: ' + lk.errors[0]); }, 900); }
      UI.sortOps();
      UI.lastSaved = { id: r.ops[0].id, at: Date.now() };
      UI.save({ ops: r.ops, transfers: 1, jars: 1, people: created, settings: 1, files: linkedProj, items: madeTag }).then(function () { UI.toast('تم الحفظ'); UI.home(); });
    },
    voidOp: function (t) {
      var id = t.dataset.id, r = E.voidOp(UI.st, id); if (!r.ok) return fail(r.errors);
      var extra = UI.cur.name === 'editOp';
      UI.save({ ops: r.changed, transfers: 1 }).then(function () {
        if (extra) UI.stack.pop();
        UI.stack.pop(); UI.cur = UI.stack.pop() || { name: 'main', p: {} }; UI.render(); UI.restore();
        UI.toast('أُلغيت العملية', function () { A.unvoidOp({ dataset: { id: id } }, true); });
      });
    },
    editOpOpen: function (t) { if (UI.openEditEntry) return UI.openEditEntry(E.op(UI.st, t.dataset.id)); UI.loadEdit(E.op(UI.st, t.dataset.id)); UI.go('editOp', { id: t.dataset.id }); },
    saveEditOp: function (t) {
      var D = UI.D, amt = UI.pf(D.eamt), det = [], n = D.nlines || 1;
      for (var i = 0; i < n; i++) { var d = (D['ld_' + i] || '').trim(), q = UI.pf(D['lq_' + i]), pr = UI.pf(D['lp_' + i]); var la = D['la_' + i] || []; if (d || pr > 0 || la.length) det.push({ desc: d, qty: q > 0 ? q : 1, price: pr > 0 ? pr : 0, tagId: D['lt_' + i] || undefined, att: la.length ? la : undefined }); }
      var patch = { amount: isNaN(amt) ? 0 : amt, date: D.edate, itemId: D.eitem, accountId: D.eacc, note: (D.enote || '').trim() || undefined, isExceptional: !!D.eexc, paidMonthly: !!D.epm, details: det.length ? det : undefined, tagIds: (D.tagIds || []).length ? D.tagIds.slice() : undefined };
      if (UI.cars && UI.cars().length) { patch.carId = D.ecar || undefined; var od = UI.pf(D.eodo); patch.odo = od > 0 ? od : undefined; }
      var r = E.editOp(UI.st, t.dataset.id, patch); if (!r.ok) return fail(r.errors);
      if (!r.changed.length) return UI.back();
      if (UI.carAfterSave && patch.carId && patch.odo) UI.carAfterSave({ carId: patch.carId, odo: patch.odo, date: patch.date });
      UI.sortOps();
      UI.save({ ops: r.changed, transfers: 1, settings: 1 }).then(function () { return UI.store.deleteIds('transfers', r.removed); }).then(function () { UI.toast('تم التعديل'); UI.back(); });
    },
    toLoanSave: function (t) {
      var D = UI.D, id = t.dataset.id; if (!D.lperson) return fail(['اختر الشخص']);
      var o = E.op(UI.st, id), nm = UI.personName(D.lperson);
      if (!confirm('تحويل «' + (o ? UI.opTitle(o) : '') + '» ' + (o ? o.amount : '') + ' إلى سلفة على «' + nm + '»؟\nلا يتغير أي رصيد، وتخرج من المصروفات.')) return;
      var r = E.expenseToLoan(UI.st, id, D.lperson); if (!r.ok) return fail(r.errors);
      UI.sortOps(); UI.save({ ops: r.changed, transfers: 1 }).then(function () { UI.toast('صارت سلفة'); UI.stack.pop(); UI.stack.pop(); UI.cur = UI.stack.pop() || { name: 'main', p: {} }; UI.render(); UI.restore(); });
    },
    unvoidOp: function (t, quiet) {
      var r = E.unvoidOp(UI.st, t.dataset.id); if (!r.ok) return quiet ? UI.toast(r.errors[0]) : fail(r.errors);
      UI.save({ ops: r.changed, transfers: 1 }).then(function () { UI.toast('أُرجعت العملية'); UI.render(); });
    },
    jarPurge: function (t) {
      var j = E.byId(UI.st.jars, t.dataset.id); if (!j) return;
      if (!confirm('حذف الحصالة «' + j.name + '» نهائياً مع إيداعاتها وتحويلاتها المرتبطة؟ لا يمكن التراجع.')) return;
      var r = E.jarPurge(UI.st, j.id); if (!r.ok) return fail(r.errors);
      Promise.all([UI.store.deleteIds('jars', [j.id]), UI.store.deleteIds('ops', r.opIds), UI.store.deleteIds('transfers', r.transferIds), UI.save({ files: 1 })]).then(function () { UI.toast('حُذفت الحصالة'); UI.render(); });
    },
    trPurge: function (t) {
      if (!confirm('حذف هذا التحويل الملغى نهائياً؟')) return;
      var id = t.dataset.id, r = E.trPurge(UI.st, id); if (!r.ok) return fail(r.errors);
      UI.store.deleteIds('transfers', [id]).then(function () { UI.toast('حُذف'); UI.stack.pop(); UI.cur = UI.stack.pop() || { name: 'main', p: {} }; UI.render(); UI.restore(); });
    },
    deleteOp: function (t) {
      if (!confirm('حذف العملية نهائياً؟ لا يمكن التراجع عن الحذف.')) return;
      var r = E.deleteOp(UI.st, t.dataset.id); if (!r.ok) return fail(r.errors);
      Promise.all([UI.store.deleteIds('ops', r.opIds), UI.store.deleteIds('transfers', r.transferIds)]).then(function () {
        UI.toast('حُذفت نهائياً'); UI.stack.pop(); UI.cur = UI.stack.pop() || { name: 'main', p: {} }; UI.render(); UI.restore();
      });
    },
    toastUndo: function () { var f = UI.undoFn; UI.undoFn = null; document.getElementById('toast').hidden = true; if (f) f(); },
    toggleVoided: function () { UI.H.showVoid = !UI.H.showVoid; UI.render(); },
    saveRefund: function (t) {
      var D = UI.D, s = UI.st, rr = UI.refundRet ? UI.refundRet(t.dataset.id) : { ret: [], errs: [] };
      if (rr.errs.length) return fail(rr.errs);
      var inp = { kind: 'refund', amount: UI.pf(D.ramount), date: D.rdate, originalOpId: t.dataset.id, accountId: D.raccount };
      if (rr.ret.length) inp.ret = rr.ret;
      var r = E.create(s, inp);
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops, transfers: 1 }).then(function () { UI.toast('تم المرتجع'); UI.home(); });
    },
    saveTransfer: function () {
      var D = UI.D, s = UI.st, input;
      if (D.tmode === 'loan') input = { kind: 'loan', amount: UI.pf(D.tamount), date: D.tdate, personId: D.tperson, accountId: s.settings.mainAccount.loans, note: D.tnote || undefined };
      else input = { kind: 'transfer', amount: UI.pf(D.tamount), date: D.tdate, fromAccountId: D.tfrom, toAccountId: D.tto, note: D.tnote || undefined };
      if (input.kind === 'transfer') { var lw2 = UI.lowBalance(input.fromAccountId, input.amount); if (lw2 && !confirm(lw2)) return; }
      var r = E.create(s, input); if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops, transfers: 1 }).then(function () { UI.toast('تم الحفظ'); UI.home(); });
    },
    saveIncome: function () {
      var D = UI.D, s = UI.st, r = E.create(s, { kind: 'income', amount: UI.pf(D.iamount), date: D.idate, accountId: D.iacc, note: D.inote || undefined });
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops }).then(function () { UI.toast('تم الحفظ'); UI.home(); });
    },
    done: function (t) { if (UI.isFuture(UI.D['trd_' + t.dataset.id])) return UI.toast(UI.FUTURE); var tr = E.byId(UI.st.transfers, t.dataset.id), dv = UI.D['tto_' + t.dataset.id], fv = UI.D['tfr_' + t.dataset.id]; if (tr && dv) tr.toAccountId = dv; if (tr && fv && tr.fromAccountId) tr.fromAccountId = fv; E.markDone(UI.st, t.dataset.id, UI.D['trd_' + t.dataset.id] || UI.today()); UI.save({ transfers: 1, jars: 1 }).then(function () { UI.toast('تم'); UI.render(); }); },
    saveDebt: function () {
      var D = UI.D, s = UI.st, r = E.create(s, { kind: 'debt', debtKind: 'cash', amount: UI.pf(D.damount), date: D.ddate, personId: D.dperson, accountId: D.dacc, dueDate: D.ddue || '', note: D.dnote || undefined });
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops, transfers: 1 }).then(function () { UI.toast('تم الحفظ'); UI.home(); });
    },
    savePay: function (t) {
      var D = UI.D, s = UI.st, r = E.create(s, { kind: 'debtPayment', amount: UI.pf(D.pamount), date: D.pdate, originalOpId: t.dataset.id, accountId: D.pacc });
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops, transfers: 1 }).then(function () { UI.toast('تم السداد'); UI.home(); });
    },
    forgive: function (t) {
      if (!confirm('إسقاط الدين نهائياً يحرر المبلغ المحجوز. متأكد؟')) return;
      var s = UI.st, d = E.op(s, t.dataset.id), r = E.create(s, { kind: 'debtForgive', amount: E.riyal(E.debtOutstanding(s, d)), date: UI.today(), originalOpId: d.id });
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.save({ ops: r.ops }).then(function () { UI.toast('أُسقط'); UI.home(); });
    },
    saveLoanRepay: function (t) {
      var D = UI.D, s = UI.st, r = E.create(s, { kind: 'loanRepayment', amount: UI.pf(D.lamount), date: D.ldate, personId: t.dataset.id, accountId: D.lacc });
      if (!r.ok) return fail(r.errors);
      E.commit(s, r); UI.sortOps(); UI.save({ ops: r.ops }).then(function () { UI.toast('تم'); UI.home(); });
    },
    fam: function (t) { var p = E.byId(UI.st.people, t.dataset.id); p.isFamily = !p.isFamily; UI.save({ people: 1 }); UI.render(); },
    renamePerson: function (t) {
      var p = E.byId(UI.st.people, t.dataset.id); if (!p) return;
      var n = prompt('الاسم الجديد (تبقى كل عملياته مرتبطة به)', p.name); if (n == null) return; n = n.trim(); if (!n || n === p.name) return;
      if (UI.st.people.some(function (x) { return x.id !== p.id && x.name === n; })) { UI.toast('الاسم موجود لشخص آخر'); return; }
      UI.partyRename(p, n); UI.toast('تم تغيير الاسم'); UI.render();
    },
    addPerson: function () { if (UI.askPerson()) UI.render(); },
    saveJar: function () {
      var D = UI.D, t = UI.pf(D.jtarget), open = UI.pf(D.jopen) || 0, inst;
      if (!(D.jname || '').trim()) return fail(['اكتب اسم الحصالة']); if (!(t > 0)) return fail(['اكتب الهدف']);
      if (D.jmode === 'months') { var m = UI.pf(D.jmonths); if (!(m > 0)) return fail(['اكتب عدد الأشهر']); inst = Math.ceil((t - open) / m); } else { inst = UI.pf(D.jinst); if (!(inst > 0)) return fail(['اكتب القسط الشهري']); }
      var newJar = E.jarCreate(UI.st, { name: D.jname.trim(), target: t, opening: open, installment: Math.max(0, inst) });
      if (UI.projJarDone && UI.projJarDone(newJar)) return;
      UI.save({ jars: 1 }).then(function () { UI.toast('أُنشئت'); UI.toList('jars'); });
    },
    saveJarDeposit: function (t) {
      var D = UI.D, r = E.jarDeposit(UI.st, { jarId: t.dataset.id, amount: UI.pf(D.jdamount), fromAccountId: D.jdfrom, date: D.jddate });
      if (!r.ok) return fail(r.errors); UI.sortOps(); UI.save({ ops: r.ops, jars: 1 }).then(function () { UI.toast('تم الإيداع'); UI.toList('jars'); });
    },
    jarBuy: function (t) { UI.D = { itemId: 'big', jarId: t.dataset.id, amountStr: '', date: UI.today(), accountId: UI.st.settings.mainAccount.monthly, note: '' }; UI.go('amount'); },
    jarCancel: function (t) {
      if (!confirm('إلغاء الحصالة؟ يرجع رصيدها للاحتياط بتحويل معلّق.')) return;
      E.jarCancel(UI.st, t.dataset.id); UI.save({ jars: 1, transfers: 1 }).then(function () { UI.render(); });
    },
    doClose: function () {
      var D = UI.D, s = UI.st; if (!(UI.pf(D.cmsal) > 0)) return fail(['اكتب الراتب النازل.']);
      if (UI.cmBy(s).short) return fail(['رصيد الجاري أقل من الراتب. راجع الرقم أو ألغِ «يشمل الراتب».']);
      if (D.cmactual === '' || D.cmactual == null) return fail(['اكتب الموجود فعلاً في كل حساب (الفاضي 0)']);
      if (UI.today() < D.cmFor + '-' + String(E.daysInMonth(D.cmFor)).padStart(2, '0')) return fail(['لا يُقفل الشهر قبل آخر يوم فيه.']);
      var by = UI.cmBy(s).map, pv = E.closePreview(s, D.cmFor, by, UI.pf(D.cmrate) || 0);
      if (pv.salaryPending.length) return fail(['فيه تحويل راتب للشهري ما انضغط عليه «تم». نفّذه أولاً ثم أقفل.']);
      if (!confirm('إقفال ' + UI.monthName(D.cmFor) + '؟\nتسوية ' + pv.settlement + ' · تحويل الشهري ' + pv.monthlyTransfer + '\nلا يُعاد فتح الشهر بعد الإقفال.')) return;
      var sal = UI.pf(D.cmsal);
      var r = E.closeMonth(s, D.cmFor, by, UI.pf(D.cmrate), sal); if (!r.ok) return fail(r.errors);
      UI.sortOps(); UI.save({ ops: r.ops, transfers: 1, closes: 1, settings: 1 }).then(function () { UI.go('closeTransfers', { m: D.cmFor }); });
    },
    saveMoney: function () {
      var set = UI.st.settings; set.dailyRates = set.dailyRates || {};
      document.querySelectorAll('[id^=rate_]').forEach(function (i) { var m = i.id.slice(5), v = UI.pf(i.value); if (v > 0) set.dailyRates[m] = v; else delete set.dailyRates[m]; });
      ['salary', 'annualTransfer', 'reserveCap'].forEach(function (k) { var v = UI.pf(nv('set_' + k)); set[k] = isNaN(v) ? 0 : v; });
      set.annualBudgetTotal = UI.annualTotal();
      if (nv('set_systemStart')) set.systemStart = nv('set_systemStart');
      UI.save({ settings: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); });
    },
    saveAccounts: function (quiet) {
      UI.st.accounts.forEach(function (a) { if (a.locked || UI.sealedBy(a)) return; var v = UI.pf(nv('open_' + a.id)); a.opening = isNaN(v) ? 0 : v; });
      return UI.save({ accounts: 1 }).then(function () { if (quiet !== true) { UI.toast('تم الحفظ'); UI.render(); } });
    },
    lockAccounts: function () {
      if (!confirm('اعتماد الأرصدة الافتتاحية وقفلها؟ بعد القفل لا تُعدَّل إلا بتأكيد صريح.')) return;
      A.saveAccounts(true).then(function () { UI.st.accounts.forEach(function (a) { a.locked = true; }); return UI.save({ accounts: 1 }); }).then(function () { UI.toast('تم القفل'); UI.render(); });
    },
    unlockOpen: function (t) { if (prompt('تعديل الرصيد الافتتاحي يغيّر كل الأرصدة اللاحقة. اكتب كلمة: تعديل') !== 'تعديل') return; E.byId(UI.st.accounts, t.dataset.id).locked = false; UI.save({ accounts: 1 }); UI.render(); },
    togglePay: function (t) { var a = E.byId(UI.st.accounts, t.dataset.id); a.payment = !UI.isPay(a); UI.save({ accounts: 1 }); UI.render(); },
    archiveAcc: function (t) { var a = E.byId(UI.st.accounts, t.dataset.id); a.archived = !a.archived; UI.save({ accounts: 1 }); UI.render(); },
    saveAccountNew: function () {
      var D = UI.D, n = (D.acname || '').trim(); if (!n) return fail(['اكتب اسم الحساب']);
      var v = UI.pf(D.acopen); UI.st.accounts.push({ id: E.newId('acc'), name: n, pot: D.acpot, payment: !!D.acpay, opening: isNaN(v) ? 0 : v });
      UI.save({ accounts: 1 }).then(function () { UI.toast('أُضيف'); UI.D = {}; UI.back(); });
    },
    saveItems: function () {
      var its = UI.st.items, tot = 0, lk = UI.budgetLocked(E.yearOf(UI.today()));
      if (!lk) its.forEach(function (i) { if (i.pot === 'annual' && !i.archived) { var b = UI.pf(nv('ibud_' + i.id)); tot += isNaN(b) ? 0 : b; } });
      if (!lk && tot > UI.annualTotal() + 0.99) return fail(['مجموع البنود السنوية ' + UI.f0(tot) + ' يتجاوز الميزانية المعتمدة ' + UI.f0(UI.annualTotal()) + ' بـ ' + UI.f0(tot - UI.annualTotal()) + '. خفّض بنداً آخر ليموّل الزيادة (الإجمالي والقسط مقفلان).']);
      its.forEach(function (i) { var n = nv('iname_' + i.id).trim(); if (n) i.name = n; if (i.pot === 'annual' && !lk) { var b = UI.pf(nv('ibud_' + i.id)); i.annualBudget = isNaN(b) ? 0 : b; } });
      UI.save({ items: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); });
    },
    archiveTag: function (t) { var it = E.item(UI.st, t.dataset.item), g = it.tags.filter(function (x) { return x.id === t.dataset.id; })[0]; g.archived = !g.archived; UI.save({ items: 1 }); UI.render(); },
    addTagTo: function (t) { var it = E.item(UI.st, t.dataset.id), n = prompt('اسم الوسم'); if (!n || !n.trim()) return; it.tags = it.tags || []; if (!it.tags.some(function (x) { return x.name === n.trim(); })) it.tags.push({ id: E.newId('tg'), name: n.trim() }); UI.save({ items: 1 }).then(function () { UI.render(); }); },
    saveTags: function (t) { var it = E.item(UI.st, t.dataset.id); (it.tags || []).forEach(function (g) { var v = nv('tg_' + g.id).trim(); if (v) g.name = v; }); UI.save({ items: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); }); },
    archiveItem: function (t) { var i = E.item(UI.st, t.dataset.id); i.archived = !i.archived; UI.save({ items: 1 }); UI.render(); },
    addItem: function (t) {
      var n = prompt('اسم البند الجديد'); if (!n || !n.trim()) return; var items = UI.st.items;
      items.push({ id: E.newId('it'), name: n.trim(), pot: t.dataset.pot, order: items.reduce(function (m, i) { return Math.max(m, i.order === 99 ? 0 : i.order || 0); }, 0) + 1, annualBudget: 0 });
      UI.save({ items: 1 }).then(function () { UI.render(); });
    },
    exportDownload: function () {
      var json = UI.store.exportJSON(), name = 'masroofat-' + UI.today() + '.json';
      var u = URL.createObjectURL(new Blob([json], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      UI.st.settings.lastExport = new Date().toISOString(); UI.save({ settings: 1 }); UI.toast('تم التنزيل: ' + Math.round(json.length / 1024) + ' ك.ب'); UI.render();
    },
    export: function () {
      var json = UI.store.exportJSON(), name = 'masroofat-' + UI.today() + '.json', done = function () { UI.st.settings.lastExport = new Date().toISOString(); UI.save({ settings: 1 }); UI.toast('تم التصدير'); UI.render(); };
      var file; try { file = new File([json], name, { type: 'application/json' }); } catch (e) {}
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).then(done).catch(function () {}); return; }
      var u = URL.createObjectURL(new Blob([json], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); done();
    },
    pickImport: function () { var f = document.getElementById('impfile'); if (f) f.click(); },
    update: function () {
      if (!navigator.serviceWorker) return UI.toast('غير مدعوم');
      navigator.serviceWorker.getRegistration().then(function (r) { if (!r) return UI.toast('لا تحديث'); var go = function (w) { w.postMessage('skip'); UI.toast('جارٍ التحديث…'); setTimeout(function () { location.reload(); }, 800); };
        return r.update().then(function () {
          if (r.waiting) return go(r.waiting);
          var w = r.installing; if (!w) return UI.toast('أنت على أحدث إصدار');
          UI.toast('جارٍ تنزيل التحديث… انتظر ثوانٍ');
          w.addEventListener('statechange', function () { if (w.state === 'installed') go(w); else if (w.state === 'redundant') UI.toast('تعذّر تنزيل التحديث: ملف ناقص في GitHub'); });
        }); });
    },
    reset: function () {
      if (prompt('هذا يمسح كل بياناتك من هذا الجوال. اكتب كلمة: مسح') !== 'مسح') return;
      UI.store.importData({}).then(function () { location.reload(); });
    }
  };
  function importFile(f) {
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var j = JSON.parse(rd.result); if (j.app !== 'masroofat' || !j.data) throw new Error('x');
        if (j.schema > Storage.SCHEMA) return fail(['هذه النسخة أحدث من التطبيق؛ حدّث التطبيق أولاً']);
        if (!confirm('سيُستبدل كل ما في التطبيق الآن بمحتوى الملف (' + (j.data.ops || []).length + ' عملية). متابعة؟')) return;
        UI.store.importData(j.data).then(function () { location.reload(); });
      } catch (e) { fail(['الملف غير صالح']); }
    };
    rd.readAsText(f);
  }

  /* ---------- الإقلاع ---------- */

  /* إغلاق الأيام: رقم نهاية اليوم يُحفظ ولا يتغير بما بعده.
     asOf: حالة التعويضات والإلغاءات عند نهاية اليوم (بتوقيت الرياض). كل العمليات المؤرخة حتى اليوم تُحسب مهما كان وقت إدخالها:
     إدخال عملية قديمة لاحقاً (استيراد مثلاً) لا يعني أنها لم تحدث ذلك اليوم. التعديل لا يحتفظ بقيمته القديمة. */
  UI.asOf = function (d) {
    var cut = new Date(d + 'T23:59:59.999+03:00').toISOString(), ids = {};
    var ops = UI.st.ops.map(function (o) {
      if (o.voided && o.voidedAt && o.voidedAt > cut) { var c = Object.assign({}, o); c.voided = false; ids[o.id] = c; return c; }
      ids[o.id] = o; return o;
    });
    var trs = UI.st.transfers.filter(function (t) { return !t.sourceOpId || ids[t.sourceOpId]; }).map(function (t) {
      var st = t.status;
      if (st === 'done' && t.doneDate && t.doneDate > d) st = 'pending';
      else if (st === 'void' && t.sourceOpId && ids[t.sourceOpId] && !ids[t.sourceOpId].voided) st = 'pending';
      return st === t.status ? t : Object.assign({}, t, { status: st });
    });
    return Object.assign({}, UI.st, { ops: ops, transfers: trs });
  };
  UI.rebuildCloses = function () {
    var set = UI.st.settings, dc = set.dayClose = {}, start = set.systemStart, t = UI.today(), d = start, n = 0;
    if (!start) return 0;
    while (d < t) { var x = E.isTravelDay(UI.st, d) ? { ok: false } : E.dailyNumber(UI.asOf(d), d); if (x.ok) { dc[d] = { n: x.number, r: x.rate, rb: 1 }; n++; } d = UI.addDays(d, 1); }
    set.dayCloseV = 3; return n;
  };
  UI.freezeDays = function () {
    var set = UI.st.settings, start = set.systemStart; if (!start) return 0;
    if (set.dayCloseV !== 3) return UI.rebuildCloses();
    var dc = set.dayClose = set.dayClose || {}, t = UI.today(), d = start, n = 0;
    while (d < t) {
      if (!dc[d] && !E.isTravelDay(UI.st, d)) { var x = E.dailyNumber(UI.asOf(d), d); if (x.ok) { dc[d] = { n: x.number, r: x.rate }; n++; } }
      d = UI.addDays(d, 1);
    }
    return n;
  };
  /* رقم نهاية اليوم يتبع بياناته: أي عملية جديدة أو معدّلة أو ملغاة بتاريخ يوم مضى (أو كان تاريخها كذلك قبل التعديل)
     تُعيد حفظ أرقام ذلك اليوم وما بعده في شهره تلقائياً. الشهر الجديد يبدأ من الصفر فلا يتأثر بشهر سابق. */
  UI.refreshCloses = function (ops) {
    var set = UI.st.settings, t = UI.today(), dc = set.dayClose = set.dayClose || {}, from = {}, n = 0;
    (ops || []).forEach(function (o) {
      var ds = [o.date]; (o.edits || []).forEach(function (e) { if (e.before && e.before.date) ds.push(e.before.date); });
      ds.forEach(function (d) { if (d && d < t) { var m = d.slice(0, 7); if (!from[m] || d < from[m]) from[m] = d; } });
    });
    Object.keys(from).forEach(function (m) {
      var d = from[m];
      while (d < t && d.slice(0, 7) === m) {
        if (!E.isTravelDay(UI.st, d)) { var x = E.dailyNumber(UI.asOf(d), d); if (x.ok) { dc[d] = { n: x.number, r: x.rate }; n++; } else delete dc[d]; }
        d = UI.addDays(d, 1);
      }
    });
    return n;
  };
  var baseSave = UI.save, asking = null;
  function afterSeal(opts) {
    if (opts.ops || opts.transfers || opts.accounts || opts.all) {
      try {
        var adj = E.reseal(UI.st);
        if (adj.length) { opts.ops = (opts.ops || []).concat(adj); UI.sortOps(); setTimeout(function () { UI.toast('الشهر مجرود: تعدّلت التسوية ورصيد الجرد ثابت'); }, 900); }
      } catch (e) { console.error(e); }
    }
    if (opts.ops && opts.ops.length) { try { if (UI.refreshCloses(opts.ops) > 0) opts.settings = 1; } catch (e) { } }
    return baseSave.call(UI, opts);
  }
  /* «قبل الجرد/بعده»: زران واضحان والأبرز «بعده»، ولا يُغلق السؤال بلا جواب */
  function askSeal(q) {
    return new Promise(function (done) {
      var what = q.seal.inv ? 'الجرد' : 'إقفال ' + UI.monthName(q.seal.date.slice(0, 7));
      var box = document.createElement('div');
      box.id = 'sealask';
      box.setAttribute('role', 'dialog');
      box.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(10,20,40,.55);display:flex;align-items:flex-end';
      box.innerHTML = '<div style="background:#fff;color:#14213d;width:100%;border-radius:22px 22px 0 0;padding:20px 18px calc(18px + env(safe-area-inset-bottom))">' +
        '<div style="font-size:18px;font-weight:700">' + (q.transfer ? 'تحويل ' : 'حركة ') + '<bdi>' + esc(String(q.amount)) + '</bdi>' + (q.label ? ' · ' + esc(q.label) : '') + '</div>' +
        '<div style="font-size:16px;margin:6px 0 14px">متى ' + (q.transfer ? 'نفّذتها في البنك' : 'صارت') + '؟ قبل ما تكتب رصيد ' + esc(what) + ' ولا بعده؟</div>' +
        '<button class="cta" data-seal="0">بعده<span style="font-size:13px;font-weight:400;margin-inline-start:8px">رصيد الحساب يتغير بمبلغها</span></button>' +
        '<button class="cta sec" data-seal="1" style="margin-top:10px">قبله<span style="font-size:13px;font-weight:400;margin-inline-start:8px">الرصيد ما يتغير، محسوبة فيه</span></button></div>';
      box.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var b = ev.target.closest('[data-seal]'); if (!b) return;
        box.remove(); done(b.getAttribute('data-seal') === '1');
      });
      document.body.appendChild(box);
    });
  }
  function askAll() {
    var q = E.sealQuestions(UI.st)[0]; if (!q) return Promise.resolve();
    return askSeal(q).then(function (before) { E.sealAnswer(q, before); return askAll(); });
  }
  UI.save = function (opts) {
    opts = opts || {};
    if (opts.ops || opts.transfers || opts.accounts || opts.all) {
      var need = false; try { need = !!E.sealQuestions(UI.st).length; } catch (e) { console.error(e); }
      if (need || asking) {
        /* تُحفظ الحركة أولاً حتى لا تضيع لو أُغلق التطبيق والسؤال مفتوح */
        var first = baseSave.call(this, Object.assign({}, opts));
        asking = (asking || first).then(askAll).then(function () { opts.settings = 1; opts.closes = 1; return afterSeal(opts); }).then(function () { asking = null; UI.render(); }, function (e) { asking = null; throw e; });
        return asking;
      }
    }
    return afterSeal(opts);
  };
  UI.closeOf = function (d) {
    if (E.isTravelDay(UI.st, d)) return null;
    var f = (UI.st.settings.dayClose || {})[d], x = E.dailyNumber(UI.st, d);
    if (!f) return x.ok ? { n: x.number, rate: x.rate, frozen: false, moved: false } : null;
    return { n: f.n, rate: f.r, frozen: true, rebuilt: !!f.rb, moved: x.ok && Math.abs(x.number - f.n) > 0.004, now: x.ok ? x.number : null };
  };
  UI.store = new Storage.Store(typeof indexedDB !== 'undefined' ? Storage.idbAdapter('masroofat') : Storage.memoryAdapter());
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  UI.store.load().then(function (s) {
    UI.st = s; try { if (UI.carBoot) UI.carBoot(); } catch (x) {} try { UI.forMigrate(); } catch (x) {} try { UI.activateYears(); } catch (x) {} try { if (E.upgradeSeals(UI.st)) UI.save({ settings: 1, closes: 1 }); } catch (x) { console.error(x); } try { if (UI.freezeDays() > 0) UI.save({ settings: 1 }); } catch (x) {} UI.render();
    try { var au = E.audit(s).filter(function (r) { return r.level === 'err'; }); if (au.length) setTimeout(function () { UI.toast('تنبيه: ' + UI.ar(au.length) + ' خطأ في البيانات، افتح الإعدادات ← فحص السلامة'); }, 800); } catch (e) { }
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  }).catch(function (err) { $('#app').innerHTML = '<div class="err" style="margin:20px">تعذر فتح التخزين: ' + esc(err && err.message) + '</div>'; });
  window.__app = { get state() { return UI.st; }, UI: UI };
})();
