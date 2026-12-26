/* السيارات: بطاقة السيارة (مركز تكلفة)، العداد، الصيانة الدورية */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); };
  UI.cars = function () { var st = UI.st.settings; st.cars = st.cars || []; return st.cars; };
  function car(id) { return UI.cars().filter(function (c) { return c.id === id; })[0]; }
  function km(n) { return UI.f0(Math.round(n)) + ' كلم'; }
  function saveSet() { return UI.save({ settings: 1 }); }
  UI.isCarItem = function (it) { return !!it && (it.name === 'بنزين' || it.name === 'السيارات'); };

  /* تكلفة السنة */
  UI.carCost = function (c, yr) {
    var r = { total: 0, fuel: 0, maint: 0, other: 0 };
    UI.st.ops.forEach(function (o) {
      if (o.voided || o.carId !== c.id || E.yearOf(o.date) !== yr || o.documentOnly) return;
      var v = o.kind === 'refund' ? -o.amount : (o.kind === 'expense' ? o.amount : 0); if (!v) return;
      var it = E.item(UI.st, o.itemId); r.total += v;
      if (o.maintId || (UI.isGarageOp && UI.isGarageOp(o.id))) r.maint += v; else if (it && it.name === 'بنزين') r.fuel += v; else r.other += v;
    });
    return r;
  };
  /* حالة بند صيانة */
  function mstat(c, m) {
    var left = m.lastOdo + m.every - c.odo;
    return { left: left, cls: left <= 0 ? 'late' : left <= (m.alert || 0) ? 'soon' : 'ok' };
  }
  UI.defCarId = function () {
    var st = UI.st.settings, cs = UI.cars();
    if (st.defaultCar === '') return '';
    if (st.defaultCar && car(st.defaultCar)) return st.defaultCar;
    return cs[0] ? cs[0].id : '';
  };
  UI.extra.carDefault = function (t) {
    var st = UI.st.settings; st.defaultCar = (UI.defCarId() === t.dataset.id) ? '' : t.dataset.id;
    UI.save({ settings: true }); UI.render();
  };
  UI.carDue = function () {
    var n = 0; UI.cars().forEach(function (c) { (c.maint || []).forEach(function (m) { if (mstat(c, m).cls !== 'ok') n++; }); }); return n;
  };
  UI.carReminders = function () {
    var out = [], dis = UI.st.settings.dismissed || {};
    UI.cars().forEach(function (c) { (c.maint || []).forEach(function (m) {
      var st = mstat(c, m), key = 'maint' + m.id + '_' + m.lastOdo;
      if (st.cls !== 'ok' && !dis[key]) out.push({ key: key, go: 'car', p: { id: c.id }, text: c.name + ': ' + m.name + (st.left <= 0 ? ' متأخرة ' + km(-st.left) : ' بعد ' + km(st.left)) });
    }); });
    return out;
  };
  /* بعد حفظ مصروف: حدّث عداد السيارة */
  UI.carAfterSave = function (input) {
    if (!input.carId || !(input.odo > 0)) return;
    var c = car(input.carId); if (c && input.odo > c.odo) { c.odo = input.odo; c.odoAt = input.date; }
  };

  UI.carDueOf = function (c) { return (c.maint || []).filter(function (m) { return mstat(c, m).cls !== 'ok'; }).length; };

  /* ---------- القائمة ---------- */
  S.cars = function () {
    var cs = UI.cars(), yr = E.yearOf(UI.today()), h = '';
    h += cs.map(function (c) {
      var due = (c.maint || []).filter(function (m) { return mstat(c, m).cls !== 'ok'; }).length;
      return '<button class="item" data-go="car" data-p=\'{"id":"' + c.id + '"}\'><span>' + esc(c.name) + (UI.defCarId() === c.id ? ' <span class="pill" style="background:#e8f0fe;color:#1557b0">الافتراضية</span>' : '') + (due ? ' <span class="pill" style="background:#fdf0dc;color:#8a4b00">صيانة ' + UI.ar(due) + '</span>' : '') +
        '<div class="s">' + km(c.odo) + ' · تكلفة ' + UI.ar(yr) + ': ' + f0(UI.carCost(c, yr).total) + '</div></span>' + UI.ic('chev', 18) + '</button>';
    }).join('') || '<div class="empty">لا سيارات بعد. أضف سيارة لتجمع تكلفتها وصيانتها في بطاقة واحدة.</div>';
    return UI.page('السيارات', h, '<button class="cta" data-act="carNewOpen">＋ سيارة</button>');
  };
  S.carNew = function (p) {
    var D = UI.D, c = p.id && car(p.id);
    var h = UI.rowText('اسم السيارة', 'cname', D.cname, 'مثال: النيسان') + UI.rowText('العداد الحالي (كلم)', 'codo', D.codo, '', '', 'numeric');
    if (!c) h += '<div style="font-size:13px;color:#5b6475;margin-top:8px">نضيف لك بند «زيت المحرك» كل ٧٬٠٠٠ كلم؛ تعدّله أو تضيف غيره من بطاقة السيارة.</div>';
    return UI.page(c ? 'تعديل السيارة' : 'سيارة جديدة', h, UI.err() + '<button class="cta" data-act="saveCar" data-id="' + (c ? c.id : '') + '">حفظ</button>' + (c ? '<button class="cta danger" data-act="deleteCar" data-id="' + c.id + '">حذف السيارة</button>' : ''));
  };
  S.car = function (p) {
    var c = car(p.id); if (!c) return UI.page('السيارة', '<div class="empty">غير موجودة</div>');
    var yr = E.yearOf(UI.today()), cost = UI.carCost(c, yr), h = '';
    h += '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><div><div style="font-size:13px;color:#5b6475">العداد</div><div style="font-size:26px;font-weight:300;direction:ltr;text-align:right">' + f0(c.odo) + ' <span style="font-size:14px">كلم</span></div></div><button class="mini" data-act="carOdo" data-id="' + c.id + '">تحديث العداد</button></div>' +
      (c.odoAt ? '<div style="font-size:12px;color:#8a93a5;margin-top:4px">آخر تحديث ' + UI.dateShort(c.odoAt) + '</div>' : '') + '</div>';
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>تكلفة ' + UI.ar(yr) + '</span><b class="sr" style="direction:ltr">' + f2(cost.total) + '</b></div>' +
      '<div style="font-size:13px;color:#5b6475;margin-top:6px;display:flex;gap:14px;flex-wrap:wrap"><span>بنزين ' + f0(cost.fuel) + '</span><span>صيانة ' + f0(cost.maint) + '</span><span>أخرى ' + f0(cost.other) + '</span></div></div>';
    h += '<button class="item" data-act="carDefault" data-id="' + c.id + '"><span>' + (UI.defCarId() === c.id ? '✓ السيارة الافتراضية للبنزين' : 'اجعلها الافتراضية للبنزين') + '<div class="s">' + (UI.defCarId() === c.id ? 'اضغط لإلغاء الافتراضية (ستختار كل مرة)' : 'تُختار تلقائياً عند تسجيل البنزين') + '</div></span></button>';
    h += '<div class="sect">الصيانة الدورية</div>';
    h += (c.maint || []).map(function (m) {
      var st = mstat(c, m), col = st.cls === 'late' ? '#d23a52' : st.cls === 'soon' ? '#b36a00' : '#5b6475';
      return '<div class="item"><span>' + esc(m.name) + '<div class="s">كل ' + km(m.every) + ' · آخر مرة عند ' + f0(m.lastOdo) + '</div>' + ((m.log || []).length ? '<button class="mini sec" data-go="maintLog" data-p=\'{"car":"' + c.id + '","m":"' + m.id + '"}\' style="margin:4px 0">السجل (' + UI.ar(m.log.length) + ')</button>' : '') + '<div class="s" style="color:' + col + '">' + (st.left <= 0 ? 'متأخرة ' + km(-st.left) : 'باقي ' + km(st.left)) + '</div></span><span style="display:flex;gap:8px"><button class="mini sec" data-go="maintNew" data-p=\'{"car":"' + c.id + '","id":"' + m.id + '"}\'>تعديل</button><button class="mini" data-act="maintDoneOpen" data-id="' + c.id + '" data-m="' + m.id + '">تم</button></span></div>';
    }).join('') || '<div class="empty">لا بنود صيانة</div>';
    h += '<button class="item" data-go="maintNew" data-p=\'{"car":"' + c.id + '"}\'><span style="color:#1557b0">＋ بند صيانة</span></button>';
    h += '<button class="item" data-act="maintPasteOpen"><span style="color:#1557b0">لصق قراءات صيانة سابقة</span></button>';
    var ops = UI.st.ops.filter(function (o) { return !o.voided && o.carId === c.id; }).slice().reverse().slice(0, 8);
    if (ops.length) h += '<div class="sect">آخر عمليات السيارة</div>' + ops.map(function (o) { return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + UI.opTitle(o) + '<div class="s">' + UI.dateShort(o.date) + (o.maintId ? ' · صيانة' : '') + '</div></span><span class="amt">' + f2(o.amount) + '</span></button>'; }).join('');
    return UI.page(esc(c.name), h, '<button class="cta sec" data-act="carEditOpen" data-id="' + c.id + '">تعديل السيارة</button>');
  };
  S.maintNew = function (p) {
    var c = car(p.car), m = p.id && (c.maint || []).filter(function (x) { return x.id === p.id; })[0], D = UI.D;
    var h = UI.rowText('اسم البند', 'mname', D.mname, 'مثال: زيت المحرك') + UI.rowText('كل كم كلم', 'mevery', D.mevery, '7000', '', 'numeric') + UI.rowText('نبّهني قبل (كلم)', 'malert', D.malert, '500', '', 'numeric');
    if (!m) h += UI.rowText('آخر مرة عند عداد', 'mlast', D.mlast, 'العداد الحالي ' + f0(c.odo), '', 'numeric');
    return UI.page(m ? 'تعديل بند الصيانة' : 'بند صيانة', h, UI.err() + '<button class="cta" data-act="saveMaint" data-car="' + c.id + '" data-id="' + (m ? m.id : '') + '">حفظ</button>' + (m ? '<button class="cta danger" data-act="deleteMaint" data-car="' + c.id + '" data-id="' + m.id + '">حذف البند</button>' : ''));
  };
  S.maintDone = function (p) {
    var c = car(p.car), m = (c.maint || []).filter(function (x) { return x.id === p.m; })[0], D = UI.D;
    var h = '<div class="row"><span class="l">البند</span><span class="v">' + esc(c.name) + ' · ' + esc(m.name) + '</span></div>' +
      UI.rowText('العداد الآن (كلم)', 'modo', D.modo, '', '', 'numeric') + UI.rowText('المبلغ (اختياري)', 'mamt', D.mamt, 'اتركه فارغاً إن لم يُدفع شيء', '', 'decimal') +
      UI.rowSel('دفعت بـ', 'macc', UI.accOpts(null, true), D.macc) + UI.rowDate('التاريخ', 'mdate', D.mdate);
    h += '<div style="font-size:13px;color:#5b6475;margin-top:8px">يُسجَّل المبلغ على بند «السيارات» السنوي ويُنسب لهذه السيارة، ويُحسب الموعد القادم من هذا العداد.</div>';
    return UI.page('تم: ' + esc(m.name), h, UI.err() + '<button class="cta" data-act="saveMaintDone" data-car="' + c.id + '" data-id="' + m.id + '">حفظ</button>');
  };


  /* ---------- سجل الصيانة (قراءات سابقة) ---------- */
  function logSorted(m) { return (m.log || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }); }
  S.maintLog = function (p) {
    var c = car(p.car), m = (c.maint || []).filter(function (x) { return x.id === p.m; })[0], l = logSorted(m), h = '';
    var gaps = []; for (var i = 0; i < l.length - 1; i++) { var g = l[i].odo - l[i + 1].odo; if (g > 0) gaps.push(g); }
    if (gaps.length) h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>متوسط المسافة بين مرتين</span><b>' + km(gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length) + '</b></div><div style="font-size:13px;color:#5b6475;margin-top:4px">أقصر ' + km(Math.min.apply(null, gaps)) + ' · أطول ' + km(Math.max.apply(null, gaps)) + ' · ' + UI.ar(l.length) + ' مرة</div></div>';
    h += l.map(function (x, i) { var g = l[i + 1] ? x.odo - l[i + 1].odo : 0; return '<div class="item"><span>' + UI.dateShort(x.date) + '<div class="s">' + km(x.odo) + (g > 0 ? ' · بعد ' + km(g) : '') + (x.amount ? ' · ' + f2(x.amount) : '') + '</div></span></div>'; }).join('');
    return UI.page(esc(c.name) + ' · ' + esc(m.name), h);
  };
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  UI.parseMaintLines = function (text) {
    var out = [];
    String(text || '').split(/\n/).forEach(function (ln) {
      ln = ln.replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x660; }).trim(); if (!ln) return;
      var d = null, m = ln.match(/(\d{1,2})\s*([A-Za-z]{3})[a-z]*\.?\s*(\d{4})/);
      if (m && MON[m[2].toLowerCase()]) d = m[3] + '-' + ('0' + MON[m[2].toLowerCase()]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
      else { m = ln.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) d = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
      var rest = ln.replace(/(\d{1,2})\s*[A-Za-z]{3}[a-z]*\.?\s*\d{4}/, ' ').replace(/\d{1,2}\/\d{1,2}\/\d{4}/, ' ').replace(/\bAN\d+\b/i, ' ');
      var o = rest.match(/\b(\d{4,7})\b/), code = (rest.replace(/\d+/g, ' ').match(/[A-Za-z\u0600-\u06FF]+/) || [''])[0];
      if (d && o) out.push({ date: d, odo: Number(o[1]), code: code });
    });
    return out;
  };
  var CODE = [['tur', 'تور'], ['taur', 'تور'], ['term', 'تيرم'], ['pat', 'باتر']];
  function autoCar(code) { var lc = code.toLowerCase(), ar = ''; CODE.some(function (c) { if (lc.indexOf(c[0]) === 0) { ar = c[1]; return true; } }); var t = ar || code; return UI.cars().filter(function (c) { return t && c.name.indexOf(t) >= 0; })[0]; }
  S.maintPaste = function () {
    var D = UI.D, h = '<div class="card" style="font-size:14px;color:#5b6475">الصق سطوراً مثل: <span style="direction:ltr;display:inline-block">23Nov2025 372306 Tur</span> (التاريخ، العداد، رمز السيارة). تُضاف إلى بند «زيت المحرك» ويُتجاهل المكرر.</div>';
    h += '<textarea id="mtext" class="inl" rows="9" style="width:100%;direction:ltr;margin:8px 0" placeholder="الصق هنا">' + esc(D.mtext || '') + '</textarea>';
    var rows = UI.parseMaintLines(D.mtext), codes = {};
    rows.forEach(function (r) { codes[r.code] = (codes[r.code] || 0) + 1; });
    Object.keys(codes).forEach(function (k) {
      var opts = UI.cars().map(function (c) { return { v: c.id, t: c.name }; }).concat([{ v: '__new', t: 'سيارة جديدة باسم «' + (k || 'غير محددة') + '»' }, { v: '__skip', t: 'تجاهل' }]);
      var a = autoCar(k); h += UI.rowSel((k || 'بدون رمز') + ' (' + UI.ar(codes[k]) + ')', 'mc_' + (k || '_'), opts, D['mc_' + (k || '_')] || (a ? a.id : '__new'));
    });
    h += rows.length ? '<div style="font-size:13px;color:#5b6475">قُرئ ' + UI.ar(rows.length) + ' سطراً.</div>' : '';
    return UI.page('لصق قراءات الصيانة', h, UI.err() + '<button class="cta" data-act="doMaintPaste"' + (rows.length ? '' : ' disabled') + '>إضافة للسجل</button>');
  };
  UI.extra.maintPasteOpen = function () { UI.D = {}; UI.go('maintPaste', {}); };
  UI.extra.doMaintPaste = function () {
    var D = UI.D, rows = UI.parseMaintLines(D.mtext), added = 0, dup = 0, map = {};
    rows.forEach(function (r) {
      var k = r.code || '_', sel = D['mc_' + k] || (autoCar(r.code) ? autoCar(r.code).id : '__new');
      if (sel === '__skip') return;
      if (sel === '__new') { if (!map[k]) { var nc = { id: uid('car'), name: r.code || 'غير محددة', odo: 0, odoAt: UI.today(), maint: [] }; UI.cars().push(nc); map[k] = nc.id; } sel = map[k]; }
      var c = car(sel), m = (c.maint || []).filter(function (x) { return x.name.indexOf('زيت') >= 0; })[0];
      if (!m) { m = { id: uid('m'), name: 'زيت المحرك', every: 7000, alert: 500, lastOdo: 0 }; c.maint = c.maint || []; c.maint.push(m); }
      m.log = m.log || [];
      if (m.log.some(function (x) { return x.odo === r.odo; })) { dup++; return; }
      m.log.push({ date: r.date, odo: r.odo }); added++;
      var top = logSorted(m)[0]; m.lastOdo = top.odo; m.lastDate = top.date;
      if (r.odo > c.odo) { c.odo = r.odo; c.odoAt = r.date; }
    });
    saveSet().then(function () { UI.toast('أُضيف ' + UI.ar(added) + (dup ? ' · مكرر ' + UI.ar(dup) : '')); UI.back(); });
  };
  /* ---------- الأفعال ---------- */
  var X = UI.extra;
  function fail(errs) { UI.cur.err = errs; UI.render(); }
  X.carNewOpen = function () { UI.D = { cname: '', codo: '' }; UI.go('carNew', {}); };
  X.carEditOpen = function (t) { var c = car(t.dataset.id); UI.D = { cname: c.name, codo: String(c.odo) }; UI.go('carNew', { id: c.id }); };
  X.saveCar = function (t) {
    var D = UI.D, name = (D.cname || '').trim(), odo = UI.pf(D.codo); if (isNaN(odo)) odo = 0;
    if (!name) return fail(['اكتب اسم السيارة']);
    var id = t.dataset.id, c = id && car(id);
    if (c) { c.name = name; c.odo = odo; }
    else { c = { id: uid('car'), name: name, odo: odo, odoAt: UI.today(), maint: [{ id: uid('m'), name: 'زيت المحرك', every: 7000, alert: 500, lastOdo: odo }] }; UI.cars().push(c); }
    saveSet().then(function () { UI.toast('تم الحفظ'); UI.toList('cars'); });
  };
  X.deleteCar = function (t) {
    var c = car(t.dataset.id), n = UI.st.ops.filter(function (o) { return o.carId === c.id && !o.voided; }).length;
    if (!confirm('حذف «' + c.name + '»؟' + (n ? ' عملياتها (' + UI.ar(n) + ') تبقى في السجل دون ربط بالسيارة.' : ''))) return;
    UI.st.settings.cars = UI.cars().filter(function (x) { return x.id !== c.id; });
    var ch = UI.st.ops.filter(function (o) { return o.carId === c.id; }); ch.forEach(function (o) { delete o.carId; delete o.maintId; });
    UI.save({ ops: ch, settings: 1 }).then(function () { UI.toList('cars'); });
  };
  X.carOdo = function (t) {
    var c = car(t.dataset.id), v = prompt('العداد الحالي (كلم)', String(c.odo)); if (v == null) return;
    var n = UI.pf(v); if (isNaN(n) || n < 0) return UI.toast('رقم غير صحيح');
    c.odo = n; c.odoAt = UI.today(); saveSet().then(function () { UI.toast('تم تحديث العداد'); UI.render(); });
  };
  X.saveMaint = function (t) {
    var D = UI.D, c = car(t.dataset.car), name = (D.mname || '').trim(), every = UI.pf(D.mevery), alert_ = UI.pf(D.malert);
    if (!name) return fail(['اكتب اسم البند']); if (!(every > 0)) return fail(['اكتب كل كم كلم']);
    var m = t.dataset.id && (c.maint || []).filter(function (x) { return x.id === t.dataset.id; })[0];
    if (m) { m.name = name; m.every = every; m.alert = alert_ > 0 ? alert_ : 0; }
    else { var last = UI.pf(D.mlast); c.maint = c.maint || []; c.maint.push({ id: uid('m'), name: name, every: every, alert: alert_ > 0 ? alert_ : 0, lastOdo: isNaN(last) ? c.odo : last }); }
    saveSet().then(function () { UI.back(); });
  };
  X.deleteMaint = function (t) {
    if (!confirm('حذف بند الصيانة؟')) return;
    var c = car(t.dataset.car); c.maint = (c.maint || []).filter(function (x) { return x.id !== t.dataset.id; }); saveSet().then(function () { UI.back(); });
  };
  X.maintDoneOpen = function (t) {
    var c = car(t.dataset.id), la = UI.st.settings.lastAcc || {};
    UI.D = { modo: String(c.odo), mamt: '', macc: la.annual || UI.st.settings.mainAccount.annual, mdate: UI.today() }; UI.go('maintDone', { car: c.id, m: t.dataset.m });
  };
  X.saveMaintDone = function (t) {
    var D = UI.D, s = UI.st, c = car(t.dataset.car), m = c.maint.filter(function (x) { return x.id === t.dataset.id; })[0];
    var odo = UI.pf(D.modo), amt = UI.pf(D.mamt);
    if (!(odo > 0)) return fail(['اكتب العداد']); if (odo < m.lastOdo) return fail(['العداد أقل من عداد آخر مرة']);
    var ops = [], r = null;
    if (amt > 0) {
      var it = s.items.filter(function (i) { return i.name === 'السيارات' && !i.archived; })[0]; if (!it) return fail(['لا يوجد بند «السيارات»']);
      r = E.create(s, { kind: 'expense', amount: amt, date: D.mdate, itemId: it.id, accountId: D.macc, note: m.name, carId: c.id, maintId: m.id, odo: odo });
      if (!r.ok) return fail(r.errors); E.commit(s, r); UI.sortOps(); ops = r.ops;
    }
    m.log = m.log || []; m.log.push({ date: D.mdate, odo: odo, amount: amt > 0 ? amt : undefined });
    m.lastOdo = odo; m.lastDate = D.mdate; if (odo > c.odo) { c.odo = odo; c.odoAt = D.mdate; }
    UI.save({ ops: ops, transfers: 1, settings: 1 }).then(function () { UI.toast('تم تسجيل الصيانة'); UI.back(); });
  };
})();
