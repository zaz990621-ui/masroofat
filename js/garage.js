/* الورش وقطع الغيار (الميثاق 8 و14، K20). الإدخال كله من صفحتي المصروف، والعملية هي المصدر الوحيد:
   موعد الصيانة والمخزن وتكلفة العطل تُحسب من العمليات القائمة (Engine.carParts / carVisits / carRecompute). */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  var X = UI.extra = UI.extra || {};
  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  var car = function (id) { return UI.cars().filter(function (c) { return c.id === id; })[0]; };
  var by = function (l, id) { return (l || []).filter(function (x) { return x.id === id; })[0]; };
  var opOf = function (id) { return id ? E.op(UI.st, id) : null; };
  var fail = function (errs) { UI.cur.err = errs; UI.render(); window.scrollTo(0, document.body.scrollHeight); };
  var num = function (v) { var n = UI.pf(v); return isNaN(n) ? 0 : n; };
  var carItem = function () { return UI.st.items.filter(function (i) { return i.name === 'السيارات' && !i.archived; })[0]; };
  var KTN = { part: 'قطعة', labor: 'شغل يد', acc: 'ملحقات' };
  var parts = function (c, except) { return E.carParts(UI.st, c, except); };
  var visits = function (c) { return E.carVisits(UI.st, c); };
  var netCost = function (id) { var o = opOf(id); if (!o || o.voided) return 0; return R2(UI.st.ops.reduce(function (t, x) { return t - (!x.voided && x.kind === 'refund' && x.originalOpId === id ? x.amount : 0); }, o.amount)); };
  UI.isGarageOp = function (id) { var o = opOf(id); if (!o) return false; if (o.kind === 'refund') o = opOf(o.originalOpId) || o; return !!(o.visit || o.stock || o.extraOf); };
  var defAcc = function () { var la = UI.st.settings.lastAcc || {}; return la.annual || UI.st.settings.mainAccount.annual; };

  /* ترحيل القديم مرة، ثم إعادة حساب المواعيد بعد كل حفظ يمس العمليات أو الإعدادات */
  var migrate = function (opts) {
    var r = E.carMigrate(UI.st);
    if (r.dirty) opts.settings = 1;
    if (r.ops.length) { var l = (opts.ops || []).slice(); r.ops.forEach(function (o) { if (l.indexOf(o) < 0) l.push(o); }); opts.ops = l; }
    return opts;
  };
  var baseSave = UI.save;
  UI.save = function (opts) {
    opts = opts || {};
    if ((opts.ops || opts.settings) && UI.st) { try { migrate(opts); } catch (e) { } }
    return baseSave.call(this, opts);
  };
  UI.carBoot = function () { var o = migrate({}); if (o.ops || o.settings) return baseSave.call(UI, o); };

  /* ---------- قسم الورشة في بطاقة السيارة ---------- */
  var baseCar = S.car, baseCars = S.cars;
  S.cars = function (p) { UI.carBoot(); return baseCars(p); };
  S.car = function (p) {
    UI.carBoot();
    var c = car(p.id); if (!c) return baseCar(p);
    var go = function (name, extra) { return 'data-go="' + name + '" data-p=\'' + JSON.stringify(Object.assign({ car: c.id }, extra || {})) + '\''; };
    var h = '<button class="cta" data-act="gvOpen" data-car="' + c.id + '">＋ زيارة ورشة</button>';
    var stk = parts(c).filter(function (x) { return x.avail > 0 || x.coming; });
    h += '<div class="sect">مخزن قطع الغيار</div>' + stk.map(function (x) {
      return '<button class="item" ' + go('partView', { id: x.id }) + '><span>' + esc(x.name) + (x.coming ? ' <span class="pill">بانتظار الوصول</span>' : '') + '<div class="s">' + (x.opId ? 'اشتُريت ' + UI.dateShort(x.date) : 'عندي من قبل') + (x.price > 0 ? ' · ' + f2(x.price) + ' للوحدة' : '') + '</div></span><span class="amt">' + f0(x.avail) + '</span></button>';
    }).join('') + '<button class="item" data-act="gpOpen" data-car="' + c.id + '"><span style="color:#1557b0">＋ شراء قطع للمخزن</span></button>' +
      '<button class="item" data-act="gpOld" data-car="' + c.id + '"><span style="color:#1557b0">＋ قطعة عندي من قبل</span></button>';
    var vs = visits(c).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    if (vs.length) h += '<div class="sect">زيارات الورشة</div>' + vs.slice(0, 12).map(function (v) {
      var tag = v.opId ? 'data-go="opDetail" data-p=\'{"id":"' + v.opId + '"}\'' : go('visitView', { id: v.id });
      return '<button class="item" ' + tag + '><span>' + esc(v.shop || (v.maint.length ? v.maint.map(function (m) { return m.name; }).join('، ') : 'ورشة')) + '<div class="s">' + UI.dateShort(v.date) + (v.odo ? ' · ' + f0(v.odo) + ' كلم' : '') + '</div></span><span class="amt">' + (v.opId ? f2(netCost(v.opId)) : '<small>بلا دفع</small>') + '</span></button>';
    }).join('');
    h += '<div class="sect">الأعطال</div>' + (c.faults || []).slice().reverse().map(function (x) {
      var t = faultCost(c, x.id);
      return '<button class="item" ' + go('faultView', { id: x.id }) + '><span>' + esc(x.name) + ' <span class="pill">' + (x.closed ? 'انحل' : 'مفتوح') + '</span><div class="s">من ' + UI.dateShort(x.open) + '</div></span><span class="amt">' + f2(t) + '</span></button>';
    }).join('') + '<button class="item" data-act="gfNew" data-car="' + c.id + '"><span style="color:#1557b0">＋ ملف عطل</span></button>';
    return baseCar(p).replace('<div class="sect">الصيانة الدورية</div>', h + '<div class="sect">الصيانة الدورية</div>');
  };
  function faultCost(c, id) { return R2(visits(c).filter(function (v) { return v.faultId === id && v.opId; }).reduce(function (t, v) { return t + netCost(v.opId); }, 0)); }

  /* ---------- الفتح على صفحتي المصروف ---------- */
  function openEntry(c, extra) {
    var it = carItem(); if (!it) return UI.toast('لا يوجد بند «السيارات»');
    UI.D = Object.assign({ itemId: it.id, amountStr: '', date: UI.today(), accountId: defAcc(), note: '', carId: c.id, odo: String(c.odo || ''), gvm: {} }, extra || {});
    UI.go('amount');
  }
  X.gvOpen = function (t) { openEntry(car(t.dataset.car), { carMode: 'shop', carFault: t.dataset.fault || '' }); };
  X.gpOpen = function (t) { openEntry(car(t.dataset.car), { carMode: 'stock', odo: '' }); };
  X.maintDoneOpen = function (t) { var m = {}; m[t.dataset.m] = true; openEntry(car(t.dataset.id), { carMode: 'shop', gvm: m }); };
  X.gxOpen = function (t) {
    var c = car(t.dataset.car), x = by(parts(c), t.dataset.id);
    openEntry(c, { extraOf: x.opId, extraKind: 'شحن', note: 'شحن قطع غيار: ' + x.name, odo: '' });
  };

  /* ---------- قطعة عندي من قبل (بلا مال) ---------- */
  X.gpOld = function (t) { UI.D = {}; UI.go('partNew', { car: t.dataset.car }); };
  var inp = function (id, ph, mode, val) { return '<input class="inl" id="' + id + '" placeholder="' + ph + '" value="' + esc(val || '') + '"' + (mode ? ' inputmode="' + mode + '"' : '') + ' autocomplete="off">'; };
  S.partNew = function (p) {
    var D = UI.D, c = car(p.car);
    var h = '<div class="card gline">' + inp('gpd', 'اسم القطعة', '', D.gpd) + '<div class="g3">' + inp('gpq', 'الكمية 1', 'decimal', D.gpq) + inp('gpp', 'سعرها (اختياري)', 'decimal', D.gpp) + '</div></div>';
    return UI.page('قطعة عندي · ' + esc(c.name), h, UI.err() + '<button class="cta" data-act="gpSave" data-car="' + c.id + '">حفظ</button>');
  };
  X.gpSave = function (t) {
    var D = UI.D, c = car(t.dataset.car), nm = (D.gpd || '').trim(); if (!nm) return fail(['اكتب اسم القطعة']);
    c.parts = (c.parts || []).concat([{ id: uid('pt'), name: nm, qty: num(D.gpq) || 1, price: num(D.gpp), date: UI.today() }]);
    UI.save({ settings: 1 }).then(function () { UI.toast('دخلت المخزن'); UI.back(); });
  };

  S.partView = function (p) {
    var c = car(p.car), x = by(parts(c), p.id); if (!x) return UI.page('القطعة', '<div class="empty">غير موجودة</div>');
    var row = function (l, v) { return '<div class="row"><span class="l">' + l + '</span><span class="v">' + v + '</span></div>'; };
    var h = row('الباقي', f0(x.avail)) + row('مركّب', f0(x.used)) + row('سعر الوحدة', x.price > 0 ? f2(x.price) : '—');
    if (x.local > 0 && x.price > 0) h += row('سعر المحلي', f2(x.local)) + row('الفرق للوحدة (قبل الشحن)', f2(R2(x.local - x.price)));
    if (x.opId) {
      var ex = UI.st.ops.filter(function (o) { return !o.voided && o.extraOf === x.opId; }), te = ex.reduce(function (a, o) { return a + netCost(o.id); }, 0);
      h += row('الطلبية', f2(netCost(x.opId))) + row('شحن وجمارك', f2(te)) + row('تكلفة الطلبية كاملة', f2(R2(netCost(x.opId) + te)));
      h += ex.map(function (eo) { return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + eo.id + '"}\'><span>' + esc(eo.extraKind || 'شحن') + '<div class="s">' + UI.dateShort(eo.date) + '</div></span><span class="amt">' + f2(eo.amount) + '</span></button>'; }).join('');
      h += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + x.opId + '"}\'><span style="color:#1557b0">عملية الشراء</span></button>';
      h += '<button class="cta sec" data-act="gxOpen" data-car="' + c.id + '" data-id="' + x.id + '">＋ شحن أو جمارك</button>';
    } else if (!x.used) h += '<button class="cta danger" data-act="gpDel" data-car="' + c.id + '" data-id="' + x.id + '">حذف من المخزن</button>';
    return UI.page(esc(x.name), h);
  };
  X.gpDel = function (t) { var c = car(t.dataset.car); c.parts = c.parts.filter(function (x) { return x.id !== t.dataset.id; }); UI.save({ settings: 1 }).then(function () { UI.back(); }); };

  /* ---------- قيد بلا دفع ---------- */
  S.visitView = function (p) {
    var c = car(p.car), v = by(c.visits, p.id); if (!v) return UI.page('الزيارة', '<div class="empty">غير موجودة</div>');
    var row = function (l, x) { return '<div class="row"><span class="l">' + l + '</span><span class="v">' + x + '</span></div>'; };
    var h = row('التاريخ', UI.dateLong(v.date)) + (v.odo ? row('العداد', f0(v.odo) + ' كلم') : '') + row('المدفوع', 'بلا دفع') + (v.shop ? row('الورشة', esc(v.shop)) : '') + (v.note ? row('ملاحظة', esc(v.note)) : '');
    if ((v.used || []).length) h += '<div class="sect">من المخزن</div>' + v.used.map(function (u) { return row(esc(u.name), f0(u.qty)); }).join('');
    if ((v.maint || []).length) h += '<div class="sect">صيانة دورية</div>' + v.maint.map(function (m) { return row(esc(m.name), '✓'); }).join('');
    h += '<button class="cta danger" data-act="gvDel" data-car="' + c.id + '" data-id="' + v.id + '">حذف القيد</button>';
    return UI.page('زيارة بلا دفع', h);
  };
  X.gvDel = function (t) {
    if (!confirm('حذف القيد؟ ترجع القطع للمخزن ومواعيد الصيانة.')) return;
    var c = car(t.dataset.car); c.visits = c.visits.filter(function (x) { return x.id !== t.dataset.id; });
    UI.save({ settings: 1 }).then(function () { UI.toast('انحذف'); UI.back(); });
  };

  /* ---------- أجزاء صفحتي المصروف ---------- */
  var isCars = function (itemId) { var i = E.item(UI.st, itemId); return !!i && i.name === 'السيارات'; };
  var dCar = function (D) { return car(D.carId === undefined ? UI.defCarId() : D.carId); };
  UI.carMode = function (D) { return isCars(D.itemId) && dCar(D) ? (D.carMode || '') : ''; };
  UI.carModeChips = function (D, it) {
    if (!isCars(it.id) || !UI.cars().length) return '';
    var b = function (m, t) { return '<button class="chip' + (D.carMode === m ? ' on' : '') + '" data-act="carMode" data-m="' + m + '" aria-pressed="' + (D.carMode === m) + '">' + t + '</button>'; };
    return '<div class="chips">' + b('shop', 'ورشة') + b('stock', 'للمخزن') + '</div>';
  };
  X.carMode = function (t) { UI.D.carMode = UI.D.carMode === t.dataset.m ? '' : t.dataset.m; UI.render(); };
  /* خانة «سعر المحلي» لكل سطر في شراء المخزن */
  UI.carLineExtra = function (D, i) {
    return UI.carMode(D) === 'stock' ? '<div class="ln2"><input id="llc_' + i + '" inputmode="decimal" value="' + esc(D['llc_' + i] || '') + '" placeholder="سعر المحلي (اختياري)"></div>' : '';
  };
  function shopBlock(D) {
    var c = dCar(D), h = '';
    if ((c.maint || []).length) h += '<div class="sect">صيانة دورية تمت</div><div class="chips">' + c.maint.map(function (m) { var on = !!(D.gvm || {})[m.id]; return '<button class="chip' + (on ? ' on' : '') + '" data-act="gvMaint" data-id="' + m.id + '" aria-pressed="' + on + '">' + (on ? '✓ ' : '') + esc(m.name) + '</button>'; }).join('') + '</div>';
    var st = parts(c, D.editId).filter(function (x) { return x.avail > 0 || D['gvu_' + x.id]; });
    if (st.length) h += '<div class="sect">من المخزن (محسوبة يوم شرائها)</div>' + st.map(function (x) { return '<div class="row"><label class="l" for="gvu_' + x.id + '">' + esc(x.name) + '<small>المتوفر ' + f0(x.avail) + '</small></label><input class="inl gqty" id="gvu_' + x.id + '" inputmode="decimal" value="' + esc(D['gvu_' + x.id] || '') + '" placeholder="0"></div>'; }).join('');
    var open = (c.faults || []).filter(function (x) { return !x.closed || x.id === D.carFault; });
    if (open.length) h += UI.rowSel('تابعة لعطل', 'carFault', [{ v: '', t: 'لا' }].concat(open.map(function (x) { return { v: x.id, t: x.name }; })), D.carFault || '');
    if (!D.editId && !(UI.pf(D.amountStr) > 0)) h += '<div class="sumln">بلا مبلغ: تنحفظ في سجل السيارة بلا عملية مصروف</div>';
    return h;
  }
  var baseLines = S.entryLines;
  S.entryLines = function () {
    var h = baseLines.apply(this, arguments), D = UI.D, m = UI.carMode(D);
    if (typeof h !== 'string') return h;
    if (D.extraOf && isCars(D.itemId)) h = h.replace('<!--extras-->', UI.rowSel('النوع', 'extraKind', ['شحن', 'جمارك', 'توصيل', 'تركيب'].map(function (v) { return { v: v, t: v }; }), D.extraKind) + '<!--extras-->');
    if (!m) return h;
    var c = dCar(D), note = '<div class="sumln">' + (m === 'shop' ? 'زيارة ورشة · ' + esc(c.name) : 'قطع للمخزن · ' + esc(c.name) + ' · كل سطر قطعة، والسعر للوحدة') + '</div>';
    return h.replace('<div class="ln">', note + '<div class="ln">').replace('<!--extras-->', (m === 'shop' ? shopBlock(D) : '') + '<!--extras-->');
  };
  X.gvMaint = function (t) { UI.D.gvm = UI.D.gvm || {}; UI.D.gvm[t.dataset.id] = !UI.D.gvm[t.dataset.id]; UI.render(); };

  /* حقول السيارة على العملية (للإضافة والتعديل). يرجع قائمة أخطاء */
  UI.carFields = function (input, D) {
    var errs = [], m = UI.carMode(D), c = dCar(D);
    if (isCars(D.itemId) && D.carMode && !c) errs.push('اختر السيارة');
    if (D.extraOf && isCars(D.itemId)) { input.extraOf = D.extraOf; input.extraKind = D.extraKind || 'شحن'; }
    if (m === 'stock') {
      var named = 0;
      (input.details || []).forEach(function (d) { if (!d.desc) { if (d.price > 0) errs.push('اكتب اسم كل قطعة لها سعر'); return; } d.pid = d.pid || uid('pt'); d.ktype = 'part'; named++; });
      if (!named) errs.push('اكتب قطعة واحدة على الأقل في الأصناف');
      input.stock = true;
    }
    if (m === 'shop') {
      var maint = (c.maint || []).filter(function (x) { return (D.gvm || {})[x.id]; }), used = [], odo = num(D.odo);
      parts(c, D.editId).forEach(function (x) { var q = num(D['gvu_' + x.id]); if (q > 0) { if (q > x.avail) errs.push('المتوفر من «' + x.name + '» ' + f0(x.avail) + ' فقط'); used.push({ partId: x.id, name: x.name, qty: q }); } });
      if (maint.length && !(odo > 0)) errs.push('اكتب العداد في الصفحة الأولى');
      if (!D.editId) maint.forEach(function (x) { if (odo > 0 && x.lastOdo && odo < x.lastOdo) errs.push('العداد أقل من آخر «' + x.name + '»'); });
      input.visit = { maint: maint.map(function (x) { return { id: x.id, name: x.name }; }), used: used, faultId: D.carFault || '' };
      (input.details || []).forEach(function (d) { d.ktype = d.ktype || 'part'; });
    }
    return errs;
  };
  /* بلا مبلغ في «ورشة»: قيد في سجل السيارة */
  UI.carRecordOnly = function (input, D) {
    var c = dCar(D), errs = UI.carFields(input, D), v = input.visit || { maint: [], used: [] };
    if (!v.maint.length && !v.used.length) errs.push('اكتب المبلغ، أو اختر صيانة تمت أو قطعة من المخزن');
    if (errs.length) return fail(errs);
    var odo = num(D.odo);
    c.visits = (c.visits || []).concat([{ id: uid('vs'), date: D.date, odo: odo || 0, shop: (D.supplier || '').trim(), note: (D.note || '').trim(), maint: v.maint, used: v.used, faultId: v.faultId }]);
    if (odo > c.odo) { c.odo = odo; c.odoAt = D.date; }
    UI.save({ settings: 1 }).then(function () { UI.toast('انحفظ في سجل السيارة'); UI.home(); });
  };
  /* تعبئة التعديل من العملية */
  UI.carLoad = function (D, o) {
    D.gvm = {};
    (o.details || []).forEach(function (d, i) { if (d.pid) D['lpid_' + i] = d.pid; if (d.local) D['llc_' + i] = String(d.local); });
    if (o.stock) D.carMode = 'stock';
    if (o.visit) { D.carMode = 'shop'; (o.visit.maint || []).forEach(function (x) { D.gvm[x.id] = true; }); (o.visit.used || []).forEach(function (u) { D['gvu_' + u.partId] = String(u.qty); }); D.carFault = o.visit.faultId || ''; }
  };
  /* المرتجع من شراء قطع: أي قطعة وكم */
  UI.refundExtra = function (o) {
    if (!o.stock) return '';
    var c = car(o.carId); if (!c) return '';
    var l = parts(c).filter(function (x) { return x.opId === o.id && x.avail > 0; });
    return l.length ? '<div class="sect">رجّعت قطعاً؟ (اتركها فاضية إن كان خصماً فقط)</div>' + l.map(function (x) { return '<div class="row"><label class="l" for="ret_' + x.id + '">' + esc(x.name) + '<small>في المخزن ' + f0(x.avail) + '</small></label><input class="inl gqty" id="ret_' + x.id + '" inputmode="decimal" value="' + esc(UI.D['ret_' + x.id] || '') + '" placeholder="0"></div>'; }).join('') : '';
  };
  UI.refundRet = function (opId) {
    var o = opOf(opId), c = o && o.stock && car(o.carId), ret = [], errs = [];
    if (c) parts(c).filter(function (x) { return x.opId === o.id; }).forEach(function (x) { var q = num(UI.D['ret_' + x.id]); if (q > 0) { if (q > x.avail) errs.push('في المخزن من «' + x.name + '» ' + f0(x.avail) + ' فقط'); ret.push({ partId: x.id, qty: q }); } });
    return { ret: ret, errs: errs };
  };
  /* تفاصيل العملية: الصيانة والقطع والعطل */
  UI.carOpRows = function (o, R) {
    var c = car(o.carId); if (!c) return;
    if (o.stock) R('نوع الصرف', 'شراء قطع للمخزن');
    if (o.extraOf) R('نوع الصرف', esc(o.extraKind || 'شحن') + ' على شراء قطع');
    if (!o.visit) return;
    R('نوع الصرف', 'زيارة ورشة');
    if (o.visit.maint.length) R('صيانة دورية', o.visit.maint.map(function (m) { return esc(m.name); }).join('، '));
    if (o.visit.used.length) R('من المخزن', o.visit.used.map(function (u) { return esc(u.name) + ' × ' + f0(u.qty); }).join('<br>'));
    var f = by(c.faults, o.visit.faultId); if (f) R('العطل', esc(f.name));
  };

  /* ---------- ملف العطل ---------- */
  X.gfNew = function (t) {
    var c = car(t.dataset.car), n = prompt('وش العطل؟'); if (!n || !n.trim()) return;
    c.faults = (c.faults || []).concat([{ id: uid('ft'), name: n.trim(), open: UI.today(), closed: '' }]); UI.save({ settings: 1 }).then(function () { UI.render(); });
  };
  S.faultView = function (p) {
    var c = car(p.car), x = by(c.faults, p.id); if (!x) return UI.page('العطل', '<div class="empty">غير موجود</div>');
    var vs = visits(c).filter(function (v) { return v.faultId === x.id; }), tot = faultCost(c, x.id);
    var h = '<div class="card" style="text-align:center"><div style="font-size:13px;color:#5b6475">تكلفة الإصلاح</div><div style="font-size:30px">' + f2(tot) + '</div><div style="font-size:13px;color:#5b6475">' + UI.ar(vs.length) + ' زيارة · من ' + UI.dateShort(x.open) + (x.closed ? ' إلى ' + UI.dateShort(x.closed) : '') + '</div></div>';
    h += vs.map(function (v) { var tag = v.opId ? 'data-go="opDetail" data-p=\'{"id":"' + v.opId + '"}\'' : 'data-go="visitView" data-p=\'{"car":"' + c.id + '","id":"' + v.id + '"}\'';
      return '<button class="item" ' + tag + '><span>' + esc(v.shop || 'ورشة') + '<div class="s">' + UI.dateShort(v.date) + '</div></span><span class="amt">' + (v.opId ? f2(netCost(v.opId)) : '<small>بلا دفع</small>') + '</span></button>'; }).join('') || '<div class="empty">لا زيارات بعد</div>';
    if (!x.closed) h += '<button class="cta" data-act="gvOpen" data-car="' + c.id + '" data-fault="' + x.id + '">＋ زيارة لهذا العطل</button>';
    h += '<button class="cta sec" data-act="gfToggle" data-car="' + c.id + '" data-id="' + x.id + '">' + (x.closed ? 'إعادة فتح العطل' : 'انحل العطل') + '</button>';
    return UI.page(esc(x.name), h);
  };
  X.gfToggle = function (t) { var c = car(t.dataset.car), x = by(c.faults, t.dataset.id); x.closed = x.closed ? '' : UI.today(); UI.save({ settings: 1 }).then(function () { UI.render(); }); };

})();
