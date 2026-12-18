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
      if (o.maintId) r.maint += v; else if (it && it.name === 'بنزين') r.fuel += v; else r.other += v;
    });
    return r;
  };
  /* حالة بند صيانة */
  function mstat(c, m) {
    var left = m.lastOdo + m.every - c.odo;
    return { left: left, cls: left <= 0 ? 'late' : left <= (m.alert || 0) ? 'soon' : 'ok' };
  }
  UI.carDue = function () {
    var n = 0; UI.cars().forEach(function (c) { (c.maint || []).forEach(function (m) { if (mstat(c, m).cls !== 'ok') n++; }); }); return n;
  };
  UI.carReminders = function () {
    var out = [], dis = UI.st.settings.dismissed || {};
    UI.cars().forEach(function (c) { (c.maint || []).forEach(function (m) {
      var st = mstat(c, m), key = 'maint' + m.id + '_' + m.lastOdo;
      if (st.cls !== 'ok' && !dis[key]) out.push({ key: key, text: c.name + ': ' + m.name + (st.left <= 0 ? ' متأخرة ' + km(-st.left) : ' بعد ' + km(st.left)) });
    }); });
    return out;
  };
  /* بعد حفظ مصروف: حدّث عداد السيارة */
  UI.carAfterSave = function (input) {
    if (!input.carId || !(input.odo > 0)) return;
    var c = car(input.carId); if (c && input.odo > c.odo) { c.odo = input.odo; c.odoAt = input.date; }
  };

  /* ---------- القائمة ---------- */
  S.cars = function () {
    var cs = UI.cars(), yr = E.yearOf(UI.today()), h = '';
    h += cs.map(function (c) {
      var due = (c.maint || []).filter(function (m) { return mstat(c, m).cls !== 'ok'; }).length;
      return '<button class="item" data-go="car" data-p=\'{"id":"' + c.id + '"}\'><span>' + esc(c.name) + (due ? ' <span class="pill" style="background:#fdf0dc;color:#8a4b00">صيانة ' + UI.ar(due) + '</span>' : '') +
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
    h += '<div class="sect">الصيانة الدورية</div>';
    h += (c.maint || []).map(function (m) {
      var st = mstat(c, m), col = st.cls === 'late' ? '#d23a52' : st.cls === 'soon' ? '#b36a00' : '#5b6475';
      return '<div class="item"><span>' + esc(m.name) + '<div class="s">كل ' + km(m.every) + ' · آخر مرة عند ' + f0(m.lastOdo) + '</div><div class="s" style="color:' + col + '">' + (st.left <= 0 ? 'متأخرة ' + km(-st.left) : 'باقي ' + km(st.left)) + '</div></span><span style="display:flex;gap:8px"><button class="mini sec" data-go="maintNew" data-p=\'{"car":"' + c.id + '","id":"' + m.id + '"}\'>تعديل</button><button class="mini" data-act="maintDoneOpen" data-id="' + c.id + '" data-m="' + m.id + '">تم</button></span></div>';
    }).join('') || '<div class="empty">لا بنود صيانة</div>';
    h += '<button class="item" data-go="maintNew" data-p=\'{"car":"' + c.id + '"}\'><span style="color:#1557b0">＋ بند صيانة</span></button>';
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
    m.lastOdo = odo; m.lastDate = D.mdate; if (odo > c.odo) { c.odo = odo; c.odoAt = D.mdate; }
    UI.save({ ops: ops, transfers: 1, settings: 1 }).then(function () { UI.toast('تم تسجيل الصيانة'); UI.back(); });
  };
})();
