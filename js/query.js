/* L5 «كشف وتصفية» وL6 «المؤشرات»: قراءة فقط، لا تغيّر أي بيانات. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  var KN = { expense: 'مصروف', refund: 'مرتجع', income: 'دخل', transfer: 'تحويل', loan: 'سلفة', loanRepayment: 'سداد سلفة', debt: 'دين', debtPayment: 'سداد دين', debtForgive: 'إسقاط دين', settlement: 'تسوية', jarDeposit: 'إيداع حصالة' };
  var PERS = [['month', 'هذا الشهر'], ['m3', '3 أشهر'], ['year', 'السنة'], ['all', 'الكل'], ['custom', 'مخصص']];
  var blank = function () { return { per: 'month', from: '', to: '', kinds: 'spend', item: '', ctx: '', tag: '', supplier: '', person: '', acc: '', ent: '', open: false, max: 100 }; };
  UI.Q = UI.Q || blank();

  function range(Q) {
    var t = UI.today(), ym = E.monthOf(t);
    if (Q.per === 'month') return [ym + '-01', ym + '-31'];
    if (Q.per === 'm3') return [UI.shiftMonth(ym, -2) + '-01', ym + '-31'];
    if (Q.per === 'year') return [t.slice(0, 4) + '-01-01', t.slice(0, 4) + '-12-31'];
    if (Q.per === 'custom') return [Q.from || '0000-00-00', Q.to || '9999-99-99'];
    return ['0000-00-00', '9999-99-99'];
  }
  function tagsOf(src) {
    var it = E.item(UI.st, src.itemId), m = {};
    ((src.details || []).length ? (src.details || []).map(function (d) { return d.tagId; }) : (src.tagIds || [])).forEach(function (id) {
      var g = id && it && (it.tags || []).filter(function (x) { return x.id === id; })[0]; if (g) m[g.name] = 1;
    });
    return Object.keys(m);
  }
  function entName(src) {
    if (src.entityId && UI.entName) return UI.entName(src.entityId);
    var c = src.carId && (UI.cars ? UI.cars() : []).filter(function (x) { return x.id === src.carId; })[0];
    return c ? c.name : '';
  }
  /* المرتجع يأخذ بند ومورّد ووسوم مصروفه الأصلي */
  function srcOf(o, byId) { return o.kind === 'refund' && byId[o.originalOpId] ? byId[o.originalOpId] : o; }
  function personOf(o, byId) { return o.personId || (o.originalOpId && byId[o.originalOpId] ? byId[o.originalOpId].personId : ''); }
  /* حصة الوسم من العملية: مجموع أسطره إن كانت مفصّلة، وإلا المبلغ مقسوماً على وسومها */
  function tagShare(o, src, tag) {
    var sh = UI.lineShares({ details: src.details, amount: o.amount }), it = E.item(UI.st, src.itemId);
    var nm = function (id) { var g = it && (it.tags || []).filter(function (x) { return x.id === id; })[0]; return g ? g.name : ''; };
    if (sh) return sh.reduce(function (a, x) { return a + (nm(x.d.tagId) === tag ? x.amt : 0); }, 0);
    var ids = src.tagIds || [], hit = ids.filter(function (id) { return nm(id) === tag; }).length;
    return hit ? o.amount * hit / ids.length : 0;
  }
  var otherFilters = function (Q) { return !!(Q.item || Q.ctx || Q.tag || Q.supplier || Q.person || Q.ent); };

  function run(Q) {
    var s = UI.st, r = range(Q), byId = {}, rows = [], all = Q.kinds === 'all';
    s.ops.forEach(function (o) { byId[o.id] = o; });
    var match = function (o, src) {
      if (Q.item && !(src.itemId && E.chargeItemId(s, src) === Q.item)) return false;
      if (Q.supplier && (src.supplier || '').trim() !== Q.supplier) return false;
      if (Q.person && personOf(o, byId) !== Q.person && src.personId !== Q.person && !UI.forOp(o, byId)[Q.person]) return false;
      if (Q.ent && entName(src) !== Q.ent) return false;
      if (Q.tag && tagsOf(src).indexOf(Q.tag) < 0) return false;
      if (Q.ctx && src.ctx !== Q.ctx) return false;
      return true;
    };
    var push = function (o, src, amt, extra) {
      var sup = (src.supplier || '').trim(), pid = personOf(o, byId) || src.personId;
      var bi = src.itemId && E.item(s, src.itemId), fromRes = !!(bi && (bi.pot === 'monthly' || bi.pot === 'annual') && !src.documentOnly && E.burdenPot(s, src) === 'reserve');
      rows.push(Object.assign({ date: o.date, at: o.createdAt || '', id: o.id, kind: KN[o.kind] || o.kind, item: src.itemId ? UI.itemName(src.itemId) : '', supplier: sup,
        person: pid && pid !== '__pending' ? UI.personName(pid) : UI.forNames(UI.forAll(src)), acc: o.accountId ? UI.accName(o.accountId) : (o.fromAccountId ? UI.accName(o.fromAccountId) + ' ← ' + UI.accName(o.toAccountId) : ''),
        tags: (src.ctx ? [src.ctx] : []).concat(tagsOf(src)), note: o.note || '', desc: (src.details || []).map(function (d) { return (d.desc || '').trim(); }).filter(Boolean).join('، '), doc: !!src.documentOnly, fromRes: fromRes, amt: amt }, extra || {}));
    };
    if (Q.acc && all) {
      /* كل حركات حساب واحد: من كشف الحساب نفسه، فيطابق الرصيد */
      var L = UI.ledger(s, Q.acc);
      L.rows.forEach(function (x) {
        if ((x.date || '') < r[0] || (x.date || '') > r[1]) return;
        var ex = { amt: E.riyal(x.d), bal: E.riyal(x.bal), fx: L.fx ? x.u : 0, fxBal: L.fx ? x.units : null, cur: L.a.cur };
        if (x.op) { var src = srcOf(x.op, byId); if (match(x.op, src)) push(x.op, src, ex.amt, ex); return; }
        var t = x.tr, so = t.sourceOpId ? byId[t.sourceOpId] : null;
        if (otherFilters(Q) && !(so && match(so, so))) return;
        rows.push(Object.assign({ date: x.date, at: x.at, id: so ? so.id : '', kind: t.reason === 'reimburse' ? 'تعويض' : 'تحويل', item: so && so.itemId ? UI.itemName(so.itemId) : '', supplier: so ? (so.supplier || '') : '', person: '',
          acc: (t.fromAccountId ? UI.accName(t.fromAccountId) : 'البنك') + ' ← ' + UI.accName(t.toAccountId), tags: [], note: t.label || '', desc: '', doc: false }, ex));
      });
    } else {
      s.ops.forEach(function (o) {
        if (o.voided || o.date < r[0] || o.date > r[1]) return;
        if (!all && o.kind !== 'expense' && o.kind !== 'refund') return;
        var src = srcOf(o, byId);
        if (!all && src.documentOnly) return;
        if (Q.acc && o.accountId !== Q.acc) return;
        if (!match(o, src)) return;
        var a = !all && o.kind === 'refund' ? -o.amount : o.amount;
        if (Q.tag && (o.kind === 'expense' || o.kind === 'refund')) a = R2(tagShare(o, src, Q.tag)) * (!all && o.kind === 'refund' ? -1 : 1);
        /* تصفية بالشخص: حصته فقط من العملية المشتركة */
        if (Q.person && !all) { var mine = UI.forOp(o, byId)[Q.person]; if (mine !== undefined) a = Q.tag && o.amount ? R2(a * Math.abs(mine) / o.amount) : mine; }
        push(o, src, a);
      });
      if (all && !Q.acc && !otherFilters(Q)) s.transfers.forEach(function (t) {
        var d = t.doneDate || t.date || ''; if (t.status !== 'done' || d < r[0] || d > r[1]) return;
        rows.push({ date: d, at: t.createdAt || '', id: '', kind: t.reason === 'reimburse' ? 'تعويض' : 'تحويل', item: '', supplier: '', person: '', acc: (t.fromAccountId ? UI.accName(t.fromAccountId) : 'البنك') + ' ← ' + UI.accName(t.toAccountId), tags: [], note: t.label || '', desc: '', doc: false, amt: t.amount });
      });
    }
    rows.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.at < b.at ? 1 : -1); });
    var out = { rows: rows, showBal: !!(Q.acc && all && !otherFilters(Q)), total: null, inn: null, out: null };
    if (!all) out.total = R2(rows.reduce(function (t, x) { return t + x.amt; }, 0));
    if (!all) out.res = R2(rows.reduce(function (t, x) { return t + (x.fromRes ? x.amt : 0); }, 0));
    else if (Q.acc) { out.inn = R2(rows.reduce(function (t, x) { return t + (x.amt > 0 ? x.amt : 0); }, 0)); out.out = R2(rows.reduce(function (t, x) { return t + (x.amt < 0 ? -x.amt : 0); }, 0)); }
    return out;
  }
  UI.queryRun = run;

  /* ---------- CSV ---------- */
  function csv(res) {
    var cell = function (v) { if (v === null || v === undefined) return ''; var t = String(v); if (typeof v === 'string' && /^[=+@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    var hasFx = res.rows.some(function (x) { return x.fx; });
    var head = ['التاريخ', 'النوع', 'البند', 'المورّد', 'الشخص أو الجهة', 'الحساب', 'الوسوم', 'الوصف', 'الملاحظة', 'المبلغ'].concat(res.showBal ? ['الرصيد'] : [], hasFx ? ['المبلغ بالعملة', 'العملة'] : []);
    var lines = res.rows.slice().reverse().map(function (x) {
      return [x.date, x.kind + (x.doc ? ' (توثيق)' : ''), x.item, x.supplier, x.person, x.acc, x.tags.join('، '), x.desc, x.note, x.amt].concat(res.showBal ? [x.bal] : [], hasFx ? [x.fx || '', x.fx ? x.cur : ''] : []);
    });
    return '\uFEFF' + [head].concat(lines).map(function (l) { return l.map(cell).join(','); }).join('\r\n') + '\r\n';
  }
  UI.queryCsv = csv;
  UI.extra.qCsv = function () {
    var res = run(UI.Q); if (!res.rows.length) return UI.toast('لا شيء للتصدير');
    var name = 'statement-' + UI.today() + '.csv', text = csv(res), f = null;
    try { f = new File([text], name, { type: 'text/csv' }); } catch (e) {}
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function () {}); return; }
    var u = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  };

  /* ---------- شاشة الكشف ---------- */
  function uniq(list) { var m = {}; list.forEach(function (x) { if (x) m[x] = 1; }); return Object.keys(m).sort(function (a, b) { return a.localeCompare(b, 'ar'); }); }
  function options() {
    var s = UI.st, ex = s.ops.filter(function (o) { return !o.voided; }), same = function (l) { return l.map(function (x) { return { v: x, t: x }; }); };
    var used = {}; ex.forEach(function (o) { if (o.itemId) used[E.chargeItemId(s, o)] = 1; });
    var tags = []; ex.forEach(function (o) { tags = tags.concat(tagsOf(o)); });
    return {
      item: s.items.filter(function (i) { return used[i.id]; }).map(function (i) { return { v: i.id, t: i.name }; }),
      ctx: same(uniq(ex.map(function (o) { return o.ctx; }))),
      tag: same(uniq(tags)),
      supplier: same(uniq(ex.map(function (o) { return (o.supplier || '').trim(); }))),
      person: (s.people || []).map(function (p) { return { v: p.id, t: p.name }; }),
      acc: s.accounts.filter(function (a) { return !a.archived || ex.some(function (o) { return o.accountId === a.id; }); }).map(function (a) { return { v: a.id, t: a.name }; }),
      ent: same(uniq(ex.map(entName)))
    };
  }
  var FL = [['item', 'البند'], ['ctx', 'مع من'], ['tag', 'الوسم'], ['supplier', 'المورّد'], ['person', 'الشخص أو الجهة'], ['acc', 'الحساب أو المحفظة'], ['ent', 'الغرض أو الخدمة']];
  UI.querySwitch = function (on) {
    return '<div class="seg">' + [['q', 'كشف وتصفية'], ['g', 'تجميع']].map(function (x) { return '<button class="' + (on === x[0] ? 'on' : '') + '" data-act="rpMode" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
  };
  function queryPage() {
    var Q = UI.Q, res = run(Q), op = options(), h = UI.querySwitch('q');
    h += '<div class="chips sc qper">' + PERS.map(function (p) { return '<button class="chip' + (Q.per === p[0] ? ' on' : '') + '" data-act="qPer" data-v="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</div>';
    if (Q.per === 'custom') h += '<div class="qdates"><label>من<input type="date" id="q_from" value="' + Q.from + '"></label><label>إلى<input type="date" id="q_to" value="' + Q.to + '"></label></div>';
    var act = FL.filter(function (f) { return Q[f[0]]; });
    h += '<div class="chips"><button class="chip' + (Q.open ? ' on' : '') + '" data-act="qOpen" aria-expanded="' + Q.open + '">تصفية' + (act.length ? ' (' + UI.ar(act.length) + ')' : '') + '</button>' +
      act.map(function (f) { var t = (op[f[0]].filter(function (o) { return o.v === Q[f[0]]; })[0] || { t: '؟' }).t; return '<button class="chip qon" data-act="qDrop" data-v="' + f[0] + '" aria-label="إزالة ' + f[1] + '">' + esc(t) + ' ✕</button>'; }).join('') + '</div>';
    if (Q.open) {
      h += '<div class="card qpanel">' + FL.map(function (f) { return UI.rowSel(f[1], 'q_' + f[0], [{ v: '', t: 'الكل' }].concat(op[f[0]]), Q[f[0]]); }).join('') +
        UI.rowSel('نوع الحركات', 'q_kinds', [{ v: 'spend', t: 'الصرف والمرتجع' }, { v: 'all', t: 'كل الحركات' }], Q.kinds) +
        '<button class="mini" data-act="qClear">مسح التصفية</button></div>';
    }
    var tile = function (l, v) { return '<div><span>' + l + '</span><b>' + v + '</b></div>'; };
    h += '<div class="qsum">' + (res.total != null ? tile('المجموع', f2(res.total)) : '') + (res.inn != null ? tile('داخل', f2(res.inn)) + tile('خارج', f2(res.out)) : '') + tile('العمليات', UI.ar(res.rows.length)) + '</div>';
    if (res.res > 0) h += '<div class="s" style="font-size:13px;color:#5b6475;margin:0 4px 8px">منها من الاحتياط ' + f2(res.res) + '</div>';
    if (Q.acc && Q.kinds === 'all' && !res.showBal) h += '<div class="qnote">عمود الرصيد يظهر عند اختيار الحساب وحده مع الفترة.</div>';
    var last = '';
    res.rows.slice(0, Q.max).forEach(function (x) {
      if (x.date !== last) { last = x.date; h += '<div class="qday">' + (x.date ? UI.dateLong(x.date) + (x.date.slice(0, 4) !== UI.today().slice(0, 4) ? ' ' + UI.ar(x.date.slice(0, 4)) : '') : '—') + '</div>'; }
      var title = x.item || x.kind, sub = [x.item ? (x.kind !== 'مصروف' ? x.kind : '') : '', x.supplier, x.person, Q.acc ? '' : x.acc, x.tags.join('، '), x.desc, x.note, x.doc ? 'توثيق' : ''].filter(Boolean).map(esc).join(' · ');
      var amt = '<span class="qamt"><b dir="ltr">' + f2(x.amt) + '</b>' + (x.fx ? '<small dir="ltr">' + f2(x.fx) + ' ' + esc(x.cur) + '</small>' : '') + (res.showBal ? '<small>الرصيد ' + (x.fxBal != null ? '<bdi dir="ltr">' + f2(x.fxBal) + ' ' + esc(x.cur) + '</bdi>' : f2(x.bal)) + '</small>' : '') + '</span>';
      var body = '<span>' + esc(title) + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + amt;
      h += x.id ? '<button class="item" data-go="opDetail" data-p=\'{"id":"' + x.id + '"}\'>' + body + '</button>' : '<div class="item">' + body + '</div>';
    });
    if (res.rows.length > Q.max) h += '<button class="cta sec" data-act="qMore">اعرض الباقي (' + UI.ar(res.rows.length - Q.max) + ')</button>';
    if (!res.rows.length) h += '<div class="empty">لا عمليات مطابقة</div>';
    h += '<div class="qnote">من عمليات التطبيق، والأرشيف القديم غير داخل هنا.</div>';
    return UI.page('تقارير', h, '<button class="cta" data-act="qCsv">تصدير CSV</button>');
  }
  var grouping = S.reports;
  S.reports = function (p) {
    if (p && p.g) { UI.RP.mode = 'g'; delete p.g; }
    if ((UI.RP.mode || 'q') === 'q') return queryPage();
    return grouping().replace('<div class="body">', '<div class="body">' + UI.querySwitch('g'));
  };
  UI.extra.rpMode = function (t) { UI.RP.mode = t.dataset.v; UI.render(); };
  var redo = function () { UI.Q.max = 100; UI.render(); };
  UI.extra.qPer = function (t) { UI.Q.per = t.dataset.v; redo(); };
  UI.extra.qOpen = function () { UI.Q.open = !UI.Q.open; UI.render(); };
  UI.extra.qDrop = function (t) { UI.Q[t.dataset.v] = ''; redo(); };
  UI.extra.qClear = function () { UI.Q = blank(); redo(); };
  UI.extra.qMore = function () { UI.Q.max += 200; UI.render(); };
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el.id || el.id.indexOf('q_') !== 0) return;
    var k = el.id.slice(2); UI.Q[k] = el.value;
    if (k === 'person' && el.value) UI.Q.kinds = 'all'; /* سلف الشخص وديونه ليست «صرفاً» */
    redo();
  });

  /* ---------- L6 المؤشرات ---------- */
  UI.IN = UI.IN || { mode: 'month', ym: '', year: 0 };
  function indicators(mode, ym, year) {
    var s = UI.st, key = mode === 'month' ? ym : String(year), by = {}, pots = { monthly: 0, annual: 0, reserve: 0 }, months = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], arcUsed = false;
    var byId = {}; s.ops.forEach(function (o) { byId[o.id] = o; });
    var add = function (name, id, amt, m, live) {
      if (String(m.y) === String(year)) months[m.m - 1] += amt;
      var x = by[name] = by[name] || { name: name, id: id, total: 0 }; if (id) x.id = id; if (live) x.live = true; x.total += amt;
    };
    s.ops.forEach(function (o) {
      if (o.voided || (o.kind !== 'expense' && o.kind !== 'refund')) return;
      var src = srcOf(o, byId); if (src.documentOnly) return;
      var inP = o.date.indexOf(key) === 0, inY = mode === 'year' && inP; if (!inP && !inY) return;
      var sign = o.kind === 'refund' ? -1 : 1, id = E.chargeItemId(s, src), bp = E.burdenPot(s, o.kind === 'refund' ? src : o);
      add(UI.itemName(id), id, sign * o.amount, { y: o.date.slice(0, 4), m: Number(o.date.slice(5, 7)) }, true);
      var ci = E.item(s, id); if (bp === 'reserve' && ci && (ci.pot === 'monthly' || ci.pot === 'annual')) { var bx = by[UI.itemName(id)]; bx.res = R2((bx.res || 0) + sign * o.amount); }
      if (bp in pots) pots[bp] += sign * o.amount;
    });
    (s.archive || []).forEach(function (o) {
      var sign = o.kind === 'مصروف' ? 1 : o.kind === 'استرداد' ? -1 : 0; if (!sign || !o.date || o.date.indexOf(key) !== 0) return;
      var name = o.item || 'غير مصنّف', it = s.items.filter(function (i) { return i.name === name; })[0]; arcUsed = true;
      add(name, it ? it.id : '', sign * o.amount, { y: o.date.slice(0, 4), m: Number(o.date.slice(5, 7)) });
    });
    var list = Object.keys(by).map(function (k) { by[k].total = R2(by[k].total); return by[k]; }).filter(function (x) { return x.total; }).sort(function (a, b) { return b.total - a.total; });
    var yr = mode === 'month' ? Number(ym.slice(0, 4)) : year;
    list.forEach(function (x) {
      var it = x.id && E.item(s, x.id); x.pot = it ? it.pot : '';
      if (it && it.pot === 'annual') { var ar = E.annualRemaining(s, it.id, yr); if (ar && ar.budget > 0) { x.budget = ar.budget; x.used = ar.used; x.pct = Math.round(ar.used / ar.budget * 100); } }
    });
    var total = R2(list.reduce(function (t, x) { return t + x.total; }, 0)), ceil = null;
    if (mode === 'month') { var rate = (s.settings.dailyRates || {})[ym]; if (rate > 0) ceil = R2(rate * E.daysInMonth(ym)); }
    return { list: list, total: total, pots: pots, ceil: ceil, months: months.map(R2), archive: arcUsed, year: yr };
  }
  UI.indicators = indicators;
  S.indicators = function () {
    var IN = UI.IN, t = UI.today(); if (!IN.ym) IN.ym = E.monthOf(t); if (!IN.year) IN.year = E.yearOf(t);
    var M = IN.mode === 'month', d = indicators(IN.mode, IN.ym, IN.year);
    var h = '<div class="seg">' + [['month', 'شهر'], ['year', 'سنة']].map(function (x) { return '<button class="' + (IN.mode === x[0] ? 'on' : '') + '" data-act="inMode" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="innav"><button class="ibtn" data-act="inShift" data-v="-1" aria-label="السابق">' + UI.ic('back', 22) + '</button><b>' + (M ? UI.monthName(IN.ym) : UI.ar(IN.year)) + '</b><button class="ibtn" data-act="inShift" data-v="1" aria-label="التالي">' + UI.ic('chev', 22) + '</button></div>';
    if (!d.list.length) return UI.page('المؤشرات', h + '<div class="empty">لا صرف في هذه الفترة</div>');
    var top = d.list[0], share = function (v) { return d.total > 0 ? Math.round(v / d.total * 100) : 0; };
    h += '<div class="intop"><span>أكبر بند</span><b>' + esc(top.name) + '</b><span>' + f2(top.total) + ' · ' + UI.ar(share(top.total)) + '% من الصرف</span></div>';
    h += '<div class="qsum"><div><span>مجموع الصرف</span><b>' + f2(d.total) + '</b></div>' + (M && d.ceil ? '<div><span>الشهري من سقفه</span><b' + (d.pots.monthly > d.ceil ? ' class="over"' : '') + '>' + UI.ar(Math.round(d.pots.monthly / d.ceil * 100)) + '%</b><span>' + f0(d.pots.monthly) + ' من ' + f0(d.ceil) + '</span></div>' : '') + '</div>';
    if (!M) {
      var mx = Math.max.apply(null, d.months.map(Math.abs)) || 1;
      h += '<div class="sect">الصرف حسب الشهر</div><div class="rpcols">' + d.months.map(function (v, i) { return '<button data-act="inMonth" data-v="' + (i + 1) + '" aria-label="' + (i + 1) + ': ' + f0(v) + '"><i style="height:' + Math.max(v ? 4 : 0, Math.round(Math.abs(v) / mx * 70)) + 'px"></i><span>' + UI.ar(i + 1) + '</span></button>'; }).join('') + '</div>';
    }
    var big = Math.max.apply(null, d.list.map(function (x) { return x.total; })) || 1;
    h += '<div class="sect">البنود من الأكبر</div>' + d.list.map(function (x) {
      var over = x.pct > 100;
      var sub = x.budget ? (over ? '⚠ تجاوز · ' : '') + 'استُهلك ' + UI.ar(x.pct) + '% من ميزانية ' + UI.ar(d.year) + ' (' + f0(x.used) + ' من ' + f0(x.budget) + ')' : UI.ar(share(x.total)) + '% من الصرف';
      if (x.res > 0) sub += ' · منها من الاحتياط ' + f2(x.res);
      var inner = '<div class="inhd"><span>' + esc(x.name) + '</span><b>' + f2(x.total) + '</b></div><div class="inbar"><i class="' + (over ? 'over' : '') + '" style="width:' + Math.max(x.total > 0 ? 2 : 0, Math.round(x.total / big * 100)) + '%"></i></div><div class="s' + (over ? ' over' : '') + '">' + sub + '</div>';
      return x.id && x.live ? '<button class="inrow" data-act="inOpen" data-v="' + x.id + '">' + inner + '</button>' : '<div class="inrow">' + inner + '</div>';
    }).join('');
    if (d.archive) h += '<div class="qnote">تشمل مبالغ الأرشيف القديم. الضغط على البند يعرض عمليات التطبيق فقط.</div>';
    return UI.page('المؤشرات', h);
  };
  UI.extra.inMode = function (t) { UI.IN.mode = t.dataset.v; UI.render(); };
  UI.extra.inShift = function (t) { if (UI.IN.mode === 'month') UI.IN.ym = UI.shiftMonth(UI.IN.ym, Number(t.dataset.v)); else UI.IN.year += Number(t.dataset.v); UI.render(); };
  UI.extra.inMonth = function (t) { var m = Number(t.dataset.v); UI.IN.mode = 'month'; UI.IN.ym = UI.IN.year + '-' + (m < 10 ? '0' : '') + m; UI.render(); };
  UI.extra.inOpen = function (t) {
    var IN = UI.IN, Q = blank(); Q.item = t.dataset.v; Q.per = 'custom';
    Q.from = IN.mode === 'month' ? IN.ym + '-01' : IN.year + '-01-01'; Q.to = IN.mode === 'month' ? IN.ym + '-31' : IN.year + '-12-31';
    UI.Q = Q; UI.RP.mode = 'q'; UI.go('reports', {}); window.scrollTo(0, 0);
  };
})();
