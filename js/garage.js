/* L3b الورش وقطع الغيار (الميثاق 8 و14). المال يدخل بعملية عادية على بند «السيارات»،
   وما عداه (المخزن، الزيارة، العطل) يُحفظ مع بطاقة السيارة في الإعدادات فيدخل النسخ والاستعادة.
   رصيد المخزن يُحسب ولا يُخزَّن: الكمية ناقص المركّب في الزيارات القائمة. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  var X = UI.extra = UI.extra || {};
  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  var car = function (id) { return UI.cars().filter(function (c) { return c.id === id; })[0]; };
  var by = function (l, id) { return (l || []).filter(function (x) { return x.id === id; })[0]; };
  var opOf = function (id) { return id ? E.op(UI.st, id) : null; };
  var liveOp = function (id) { var o = opOf(id); return !!(o && !o.voided); };
  var liveVisit = function (v) { return !v.opId || liveOp(v.opId); };
  var livePart = function (p) { return !p.opId || liveOp(p.opId); };
  var fail = function (errs) { UI.cur.err = errs; UI.render(); window.scrollTo(0, document.body.scrollHeight); };
  var num = function (v) { var n = UI.pf(v); return isNaN(n) ? 0 : n; };
  var carItem = function () { return UI.st.items.filter(function (i) { return i.name === 'السيارات' && !i.archived; })[0]; };
  var KT = [{ v: 'part', t: 'قطعة' }, { v: 'labor', t: 'شغل يد' }, { v: 'acc', t: 'ملحقات' }];
  var KTN = { part: 'قطعة', labor: 'شغل يد', acc: 'ملحقات' };

  function usedQty(c, partId) { return (c.visits || []).filter(liveVisit).reduce(function (t, v) { return t + (v.used || []).reduce(function (a, u) { return a + (u.partId === partId ? u.qty : 0); }, 0); }, 0); }
  function avail(c, p) { return R2(p.qty - usedQty(c, p.id)); }
  function visitCost(v) { var o = opOf(v.opId); return o && !o.voided ? o.amount : 0; }
  function extrasOf(c, buyOpId) { return (c.extras || []).filter(function (x) { return x.buyOpId === buyOpId && liveOp(x.opId); }); }
  UI.garage = { avail: avail };
  UI.isGarageOp = function (id) {
    return UI.cars().some(function (c) { return (c.visits || []).some(function (v) { return v.opId === id; }) || (c.parts || []).some(function (p) { return p.opId === id; }) || (c.extras || []).some(function (x) { return x.opId === id; }); });
  };

  /* إن أُلغيت عملية الزيارة من السجل يرجع موعد الصيانة، وإن استُرجعت يُعاد */
  function applyVisit(c, v) {
    (v.maint || []).forEach(function (x) { var m = by(c.maint, x.id); if (!m) return; x.prevOdo = m.lastOdo; x.prevDate = m.lastDate; m.log = m.log || []; m.log.push({ date: v.date, odo: v.odo, visitId: v.id }); if (v.odo >= m.lastOdo) { m.lastOdo = v.odo; m.lastDate = v.date; } });
    v.applied = true;
  }
  function revertVisit(c, v) {
    (v.maint || []).forEach(function (x) { var m = by(c.maint, x.id); if (!m) return; m.log = (m.log || []).filter(function (l) { return l.visitId !== v.id; }); if (m.lastOdo === v.odo) { m.lastOdo = x.prevOdo; m.lastDate = x.prevDate; } });
    v.applied = false;
  }
  function sync() {
    var dirty = false;
    UI.cars().forEach(function (c) { (c.visits || []).forEach(function (v) { var live = liveVisit(v); if (live !== !!v.applied) { if (live) applyVisit(c, v); else revertVisit(c, v); dirty = true; } }); });
    if (dirty) UI.save({ settings: 1 });
  }

  /* ---------- قسم الورشة في بطاقة السيارة ---------- */
  var baseCar = S.car, baseCars = S.cars;
  S.cars = function (p) { sync(); return baseCars(p); };
  S.car = function (p) {
    sync();
    var c = car(p.id); if (!c) return baseCar(p);
    var go = function (name, extra) { return 'data-go="' + name + '" data-p=\'' + JSON.stringify(Object.assign({ car: c.id }, extra || {})) + '\''; };
    var h = '<button class="cta" data-act="gvOpen" data-car="' + c.id + '">＋ زيارة ورشة</button>';
    var parts = (c.parts || []).filter(function (x) { return livePart(x) && avail(c, x) > 0; });
    h += '<div class="sect">مخزن قطع الغيار</div>' + parts.map(function (x) {
      return '<button class="item" ' + go('partView', { id: x.id }) + '><span>' + esc(x.name) + '<div class="s">' + (x.opId ? 'اشتُريت ' + UI.dateShort(x.date) : 'عندي من قبل') + (x.price > 0 ? ' · ' + f2(x.price) + ' للوحدة' : '') + ' · أصلها ' + f0(x.qty) + '</div></span><span class="amt">' + f0(avail(c, x)) + '</span></button>';
    }).join('') + '<button class="item" data-act="gpOpen" data-car="' + c.id + '"><span style="color:#1557b0">＋ قطع غيار للمخزن</span></button>';
    var vs = (c.visits || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (vs.length) h += '<div class="sect">زيارات الورشة</div>' + vs.map(function (v) {
      return '<button class="item" ' + go('visitView', { id: v.id }) + '><span>' + esc(v.shop || 'ورشة') + (liveVisit(v) ? '' : ' <span class="pill">ملغاة</span>') + '<div class="s">' + UI.dateShort(v.date) + (v.odo ? ' · ' + f0(v.odo) + ' كلم' : '') + '</div></span><span class="amt">' + f2(visitCost(v)) + '</span></button>';
    }).join('');
    h += '<div class="sect">الأعطال</div>' + (c.faults || []).slice().reverse().map(function (x) {
      var t = (c.visits || []).filter(function (v) { return v.faultId === x.id; }).reduce(function (a, v) { return a + visitCost(v); }, 0);
      return '<button class="item" ' + go('faultView', { id: x.id }) + '><span>' + esc(x.name) + ' <span class="pill">' + (x.closed ? 'انحل' : 'مفتوح') + '</span><div class="s">من ' + UI.dateShort(x.open) + '</div></span><span class="amt">' + f2(t) + '</span></button>';
    }).join('') + '<button class="item" data-act="gfNew" data-car="' + c.id + '"><span style="color:#1557b0">＋ ملف عطل</span></button>';
    return baseCar(p).replace('<div class="sect">الصيانة الدورية</div>', h + '<div class="sect">الصيانة الدورية</div>');
  };

  /* ---------- سطور مشتركة ---------- */
  function sumLines(D, pre, n) { var t = 0; for (var i = 0; i < n; i++) t += (num(D[pre + 'q' + i]) || 1) * num(D[pre + 'p' + i]); return R2(t); }
  var inp = function (id, ph, mode, val) { return '<input class="inl" id="' + id + '" placeholder="' + ph + '" value="' + esc(val || '') + '"' + (mode ? ' inputmode="' + mode + '"' : '') + ' autocomplete="off">'; };
  function shops() { var m = {}; UI.st.ops.forEach(function (o) { if (!o.voided && o.carId && o.supplier) m[o.supplier] = 1; }); return '<datalist id="gshops">' + Object.keys(m).map(function (k) { return '<option value="' + esc(k) + '">'; }).join('') + '</datalist>'; }
  function money(D, pre, sum) {
    return '<div class="row"><label class="l" for="' + pre + 'total">المبلغ المدفوع<small>فاضي = مجموع السطور <b id="gsum">' + f2(sum) + '</b></small></label><input class="inl" id="' + pre + 'total" inputmode="decimal" value="' + esc(D[pre + 'total'] || '') + '" placeholder="' + f2(sum) + '"></div>' +
      UI.rowSel('دفعت بـ', pre + 'acc', UI.accOpts(null, true), D[pre + 'acc']) + UI.rowDate('التاريخ', pre + 'date', D[pre + 'date']);
  }
  var defAcc = function () { var la = UI.st.settings.lastAcc || {}; return la.annual || UI.st.settings.mainAccount.annual; };
  function spend(c, D, pre, total, fields) {
    var it = carItem(); if (!it) return { ok: false, errors: ['لا يوجد بند «السيارات»'] };
    var r = E.create(UI.st, Object.assign({ kind: 'expense', amount: total, date: D[pre + 'date'], itemId: it.id, accountId: D[pre + 'acc'], carId: c.id }, fields));
    if (r.ok) { E.commit(UI.st, r); UI.sortOps(); }
    return r;
  }
  var persist = function (ops) { return UI.save({ ops: ops || [], transfers: 1, settings: 1 }); };

  /* ---------- شراء قطع للمخزن ---------- */
  X.gpOpen = function (t) { UI.D = { gpn: 1, gpacc: defAcc(), gpdate: UI.today(), gpold: false }; UI.go('partNew', { car: t.dataset.car }); };
  S.partNew = function (p) {
    var D = UI.D, c = car(p.car), h = '';
    h += '<div class="row" data-tog="gpold" role="switch" aria-checked="' + !!D.gpold + '"><span class="l">عندي من قبل<small>تدخل المخزن بدون أي حركة مال</small></span><span class="tog' + (D.gpold ? ' on' : '') + '"><i></i></span></div>';
    for (var i = 0; i < D.gpn; i++) h += '<div class="card gline">' + inp('gpd' + i, 'اسم القطعة', '', D['gpd' + i]) + '<div class="g3">' + inp('gpq' + i, 'الكمية 1', 'decimal', D['gpq' + i]) + inp('gpp' + i, 'سعر الوحدة', 'decimal', D['gpp' + i]) + inp('gpl' + i, 'سعر المحلي (اختياري)', 'decimal', D['gpl' + i]) + '</div></div>';
    h += '<button class="mini sec" data-act="gpAdd">＋ قطعة</button>';
    if (!D.gpold) h += UI.rowText('المتجر', 'gpshop', D.gpshop, '', 'gshops') + shops() + money(D, 'gp', sumLines(D, 'gp', D.gpn));
    return UI.page('قطع غيار · ' + esc(c.name), h, UI.err() + '<button class="cta" data-act="gpSave" data-car="' + c.id + '">حفظ</button>');
  };
  X.gpAdd = function () { UI.D.gpn++; UI.render(); };
  X.gpSave = function (t) {
    var D = UI.D, c = car(t.dataset.car), list = [];
    for (var i = 0; i < D.gpn; i++) { var nm = (D['gpd' + i] || '').trim(); if (!nm) { if (num(D['gpp' + i]) > 0) return fail(['اكتب اسم كل قطعة لها سعر']); continue; } list.push({ id: uid('pt'), name: nm, qty: num(D['gpq' + i]) || 1, price: num(D['gpp' + i]), local: num(D['gpl' + i]), date: D.gpold ? UI.today() : D.gpdate }); }
    if (!list.length) return fail(['اكتب قطعة واحدة على الأقل']);
    var ops = [];
    if (!D.gpold) {
      var total = num(D.gptotal) || sumLines(D, 'gp', D.gpn);
      if (!(total > 0)) return fail(['اكتب السعر أو المبلغ المدفوع']);
      var r = spend(c, D, 'gp', total, { supplier: (D.gpshop || '').trim(), note: 'قطع غيار للمخزن', details: list.map(function (x) { return { desc: x.name, qty: x.qty, price: x.price || undefined, ktype: 'part' }; }) });
      if (!r.ok) return fail(r.errors);
      ops = r.ops; list.forEach(function (x) { x.opId = r.ops[0].id; });
    }
    c.parts = (c.parts || []).concat(list);
    persist(ops).then(function () { UI.toast('دخلت المخزن'); UI.back(); });
  };

  S.partView = function (p) {
    var c = car(p.car), x = by(c.parts, p.id); if (!x) return UI.page('القطعة', '<div class="empty">غير موجودة</div>');
    var row = function (l, v) { return '<div class="row"><span class="l">' + l + '</span><span class="v">' + v + '</span></div>'; };
    var h = row('الباقي', f0(avail(c, x))) + row('الكمية الأصلية', f0(x.qty)) + row('سعر الوحدة', x.price > 0 ? f2(x.price) : '—');
    if (x.local > 0 && x.price > 0) h += row('سعر المحلي', f2(x.local)) + row('الفرق للوحدة (قبل الشحن)', f2(R2(x.local - x.price)));
    if (x.opId) {
      var o = opOf(x.opId), ex = extrasOf(c, x.opId), te = ex.reduce(function (a, e) { return a + opOf(e.opId).amount; }, 0);
      h += row('الطلبية', f2(o.amount)) + row('شحن وجمارك', f2(te)) + row('تكلفة الطلبية كاملة', f2(R2(o.amount + te)));
      h += ex.map(function (e) { var eo = opOf(e.opId); return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + eo.id + '"}\'><span>' + esc(e.kind) + '<div class="s">' + UI.dateShort(eo.date) + '</div></span><span class="amt">' + f2(eo.amount) + '</span></button>'; }).join('');
      h += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + x.opId + '"}\'><span style="color:#1557b0">عملية الشراء</span></button>';
      h += '<button class="cta sec" data-act="gxOpen" data-car="' + c.id + '" data-id="' + x.id + '">＋ شحن أو جمارك</button>';
    } else if (!usedQty(c, x.id)) h += '<button class="cta danger" data-act="gpDel" data-car="' + c.id + '" data-id="' + x.id + '">حذف من المخزن</button>';
    return UI.page(esc(x.name), h);
  };
  X.gpDel = function (t) { var c = car(t.dataset.car); c.parts = c.parts.filter(function (x) { return x.id !== t.dataset.id; }); persist().then(function () { UI.back(); }); };
  X.gxOpen = function (t) { UI.D = { gxkind: 'شحن', gxacc: defAcc(), gxdate: UI.today() }; UI.go('partExtra', { car: t.dataset.car, id: t.dataset.id }); };
  S.partExtra = function (p) {
    var D = UI.D, c = car(p.car), x = by(c.parts, p.id);
    var h = UI.rowSel('النوع', 'gxkind', ['شحن', 'جمارك', 'توصيل', 'تركيب'].map(function (v) { return { v: v, t: v }; }), D.gxkind) + UI.rowText('المبلغ', 'gxamt', D.gxamt, '0', '', 'decimal') + UI.rowSel('دفعت بـ', 'gxacc', UI.accOpts(null, true), D.gxacc) + UI.rowDate('التاريخ', 'gxdate', D.gxdate);
    return UI.page('على طلبية: ' + esc(x.name), h, UI.err() + '<button class="cta" data-act="gxSave" data-car="' + c.id + '" data-id="' + x.id + '">حفظ</button>');
  };
  X.gxSave = function (t) {
    var D = UI.D, c = car(t.dataset.car), x = by(c.parts, t.dataset.id), amt = num(D.gxamt);
    if (!(amt > 0)) return fail(['اكتب المبلغ']);
    var r = spend(c, D, 'gx', amt, { note: D.gxkind + ' قطع غيار: ' + x.name });
    if (!r.ok) return fail(r.errors);
    c.extras = (c.extras || []).concat([{ opId: r.ops[0].id, buyOpId: x.opId, kind: D.gxkind }]);
    persist(r.ops).then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };

  /* ---------- زيارة الورشة ---------- */
  X.gvOpen = function (t) { var c = car(t.dataset.car); UI.D = { gvn: 1, gvodo: String(c.odo || ''), gvacc: defAcc(), gvdate: UI.today(), gvm: {}, gvexc: false, gvfault: t.dataset.fault || '' }; UI.go('visitNew', { car: c.id }); };
  S.visitNew = function (p) {
    var D = UI.D, c = car(p.car), h = '';
    h += UI.rowText('الورشة', 'gvshop', D.gvshop, 'اسم الورشة', 'gshops') + shops() + UI.rowText('العداد (كلم)', 'gvodo', D.gvodo, '', '', 'numeric');
    h += '<div class="sect">القطع والشغل</div>';
    for (var i = 0; i < D.gvn; i++) h += '<div class="card gline">' + inp('gvd' + i, 'الوصف', '', D['gvd' + i]) + '<div class="g3"><select class="inl" id="gvk' + i + '">' + KT.map(function (k) { return '<option value="' + k.v + '"' + ((D['gvk' + i] || 'part') === k.v ? ' selected' : '') + '>' + k.t + '</option>'; }).join('') + '</select>' + inp('gvq' + i, 'الكمية 1', 'decimal', D['gvq' + i]) + inp('gvp' + i, 'السعر', 'decimal', D['gvp' + i]) + '</div></div>';
    h += '<button class="mini sec" data-act="gvAdd">＋ سطر</button>';
    var st = (c.parts || []).filter(function (x) { return livePart(x) && avail(c, x) > 0; });
    if (st.length) h += '<div class="sect">من المخزن (محسوبة يوم شرائها)</div>' + st.map(function (x) { return '<div class="row"><label class="l" for="gvu_' + x.id + '">' + esc(x.name) + '<small>المتوفر ' + f0(avail(c, x)) + '</small></label><input class="inl gqty" id="gvu_' + x.id + '" inputmode="decimal" value="' + esc(D['gvu_' + x.id] || '') + '" placeholder="0"></div>'; }).join('');
    if ((c.maint || []).length) h += '<div class="sect">صيانة دورية تمت في هذي الزيارة</div><div class="chips">' + c.maint.map(function (m) { return '<button class="chip' + (D.gvm[m.id] ? ' on' : '') + '" data-act="gvMaint" data-id="' + m.id + '" aria-pressed="' + !!D.gvm[m.id] + '">' + (D.gvm[m.id] ? '✓ ' : '') + esc(m.name) + '</button>'; }).join('') + '</div>';
    var open = (c.faults || []).filter(function (x) { return !x.closed || x.id === D.gvfault; });
    if (open.length) h += UI.rowSel('تابعة لعطل', 'gvfault', [{ v: '', t: 'لا' }].concat(open.map(function (x) { return { v: x.id, t: x.name }; })), D.gvfault);
    h += '<div class="sect">الدفع</div>' + money(D, 'gv', sumLines(D, 'gv', D.gvn));
    h += '<div class="row" data-tog="gvexc" role="switch" aria-checked="' + !!D.gvexc + '"><span class="l">استثنائي<small>يُدفع من الاحتياط ولا يُحسب من ميزانية السيارات</small></span><span class="tog' + (D.gvexc ? ' on' : '') + '"><i></i></span></div>';
    return UI.page('زيارة ورشة · ' + esc(c.name), h, UI.err() + '<button class="cta" data-act="gvSave" data-car="' + c.id + '">حفظ الزيارة</button>');
  };
  X.gvAdd = function () { UI.D.gvn++; UI.render(); };
  X.gvMaint = function (t) { UI.D.gvm[t.dataset.id] = !UI.D.gvm[t.dataset.id]; UI.render(); };
  X.gvSave = function (t) {
    var D = UI.D, c = car(t.dataset.car), odo = num(D.gvodo), used = [], lines = [], errs = [];
    for (var i = 0; i < D.gvn; i++) { var d = (D['gvd' + i] || '').trim(), pr = num(D['gvp' + i]); if (!d && !(pr > 0)) continue; lines.push({ desc: d || KTN[D['gvk' + i] || 'part'], qty: num(D['gvq' + i]) || 1, price: pr || undefined, ktype: D['gvk' + i] || 'part' }); }
    (c.parts || []).forEach(function (x) { var q = num(D['gvu_' + x.id]); if (q > 0) { if (q > avail(c, x)) errs.push('المتوفر من «' + x.name + '» ' + f0(avail(c, x)) + ' فقط'); used.push({ partId: x.id, name: x.name, qty: q }); } });
    var maint = (c.maint || []).filter(function (m) { return D.gvm[m.id]; });
    if (maint.length && !(odo > 0)) errs.push('اكتب العداد');
    maint.forEach(function (m) { if (odo > 0 && odo < m.lastOdo) errs.push('العداد أقل من آخر «' + m.name + '»'); });
    var total = num(D.gvtotal) || sumLines(D, 'gv', D.gvn);
    if (!(total > 0) && !used.length && !maint.length) errs.push('اكتب المبلغ، أو اختر قطعة من المخزن أو صيانة تمت');
    if (errs.length) return fail(errs);
    var v = { id: uid('vs'), date: D.gvdate, odo: odo || 0, shop: (D.gvshop || '').trim(), used: used, lines: lines, faultId: D.gvfault || '', maint: maint.map(function (m) { return { id: m.id, name: m.name }; }) }, ops = [];
    if (total > 0) {
      var r = spend(c, D, 'gv', total, { supplier: v.shop, note: 'زيارة ورشة' + (maint.length ? ': ' + maint.map(function (m) { return m.name; }).join('، ') : ''), odo: odo || undefined, details: lines, isExceptional: !!D.gvexc });
      if (!r.ok) return fail(r.errors);
      v.opId = r.ops[0].id; ops = r.ops;
    }
    c.visits = (c.visits || []).concat([v]); applyVisit(c, v);
    if (odo > c.odo) { c.odo = odo; c.odoAt = v.date; }
    persist(ops).then(function () { UI.toast('تم تسجيل الزيارة'); UI.back(); });
  };

  S.visitView = function (p) {
    var c = car(p.car), v = by(c.visits, p.id); if (!v) return UI.page('الزيارة', '<div class="empty">غير موجودة</div>');
    var row = function (l, x) { return '<div class="row"><span class="l">' + l + '</span><span class="v">' + x + '</span></div>'; };
    var h = row('التاريخ', UI.dateLong(v.date)) + (v.odo ? row('العداد', f0(v.odo) + ' كلم') : '') + row('المدفوع', f2(visitCost(v))) + (liveVisit(v) ? '' : '<div class="err">عملية الدفع ملغاة، فالزيارة لا تُحسب.</div>');
    var ls = (opOf(v.opId) || {}).details || v.lines || [];
    if (ls.length) h += '<div class="sect">القطع والشغل</div>' + ls.map(function (l) { return row(esc(l.desc || '') + '<small>' + (KTN[l.ktype] || '') + (l.qty > 1 ? ' · ' + f0(l.qty) : '') + '</small>', l.price > 0 ? f2((l.qty || 1) * l.price) : '—'); }).join('');
    if ((v.used || []).length) h += '<div class="sect">من المخزن</div>' + v.used.map(function (u) { var x = by(c.parts, u.partId); return row(esc(u.name) + '<small>' + f0(u.qty) + ' · محسوبة سابقاً</small>', x && x.price > 0 ? f2(u.qty * x.price) : '—'); }).join('');
    if ((v.maint || []).length) h += '<div class="sect">صيانة دورية</div>' + v.maint.map(function (m) { return row(esc(m.name), '✓'); }).join('');
    if (v.opId && opOf(v.opId)) h += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + v.opId + '"}\'><span style="color:#1557b0">عملية الدفع (مرفقات وتعديل وإلغاء)</span></button>';
    if (liveVisit(v)) h += '<button class="cta danger" data-act="gvDel" data-car="' + c.id + '" data-id="' + v.id + '">إلغاء الزيارة</button>';
    return UI.page(esc(v.shop || 'زيارة ورشة'), h);
  };
  X.gvDel = function (t) {
    var c = car(t.dataset.car), v = by(c.visits, t.dataset.id);
    if (!confirm('إلغاء الزيارة؟ تُلغى عملية الدفع، وترجع القطع للمخزن ومواعيد الصيانة.')) return;
    var ops = [];
    if (v.opId && liveOp(v.opId)) { var r = E.voidOp(UI.st, v.opId); if (!r.ok) return UI.toast(r.errors[0]); ops = r.changed; }
    revertVisit(c, v); c.visits = c.visits.filter(function (x) { return x.id !== v.id; });
    persist(ops).then(function () { UI.toast('أُلغيت الزيارة'); UI.back(); });
  };

  /* ---------- ملف العطل ---------- */
  X.gfNew = function (t) {
    var c = car(t.dataset.car), n = prompt('وش العطل؟'); if (!n || !n.trim()) return;
    c.faults = (c.faults || []).concat([{ id: uid('ft'), name: n.trim(), open: UI.today(), closed: '' }]); persist().then(function () { UI.render(); });
  };
  S.faultView = function (p) {
    var c = car(p.car), x = by(c.faults, p.id); if (!x) return UI.page('العطل', '<div class="empty">غير موجود</div>');
    var vs = (c.visits || []).filter(function (v) { return v.faultId === x.id; }), tot = vs.reduce(function (a, v) { return a + visitCost(v); }, 0);
    var h = '<div class="card" style="text-align:center"><div style="font-size:13px;color:#5b6475">تكلفة الإصلاح</div><div style="font-size:30px">' + f2(tot) + '</div><div style="font-size:13px;color:#5b6475">' + UI.ar(vs.length) + ' زيارة · من ' + UI.dateShort(x.open) + (x.closed ? ' إلى ' + UI.dateShort(x.closed) : '') + '</div></div>';
    h += vs.map(function (v) { return '<button class="item" data-go="visitView" data-p=\'{"car":"' + c.id + '","id":"' + v.id + '"}\'><span>' + esc(v.shop || 'ورشة') + '<div class="s">' + UI.dateShort(v.date) + '</div></span><span class="amt">' + f2(visitCost(v)) + '</span></button>'; }).join('') || '<div class="empty">لا زيارات بعد</div>';
    if (!x.closed) h += '<button class="cta" data-act="gvOpen" data-car="' + c.id + '" data-fault="' + x.id + '">＋ زيارة لهذا العطل</button>';
    h += '<button class="cta sec" data-act="gfToggle" data-car="' + c.id + '" data-id="' + x.id + '">' + (x.closed ? 'إعادة فتح العطل' : 'انحل العطل') + '</button>';
    return UI.page(esc(x.name), h);
  };
  X.gfToggle = function (t) { var c = car(t.dataset.car), x = by(c.faults, t.dataset.id); x.closed = x.closed ? '' : UI.today(); persist().then(function () { UI.render(); }); };

  /* مجموع السطور يتحدث أثناء الكتابة */
  document.addEventListener('input', function (e) {
    var m = /^(gv|gp)[qp]\d+$/.exec(e.target.id || ''); if (!m) return;
    setTimeout(function () { var s = sumLines(UI.D, m[1], UI.D[m[1] + 'n']), a = document.getElementById('gsum'), b = document.getElementById(m[1] + 'total'); if (a) a.textContent = f2(s); if (b) b.placeholder = f2(s); }, 0);
  });
})();
