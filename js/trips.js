/* الرحلات (المرحلة F1، تصميم الميثاق 3.10): ملف الرحلة «صندوق» يربط العمليات دون أن يغيّر بندها.
   - الرحلة ملف kind:'trip' (اسم، مغادرة، وصول اختياري). أيام الرحلة شاملة المغادرة والوصول.
   - ربط العملية: صف «ضمن الرحلة» في ص1 (تلقائي لمصروف تاريخه داخل الأيام، ويدوي لأي تاريخ). القرار وقت الإدخال لا وقت تغيير التواريخ.
   - «يُحمَّل على»: ميزانية السفر (op.tripCharge) · الاحتياط (استثنائي) · بندها العادي.
   - بند «السفر» وعاء ميزانية فقط ولا يظهر في اختيار البند. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var KINDS = { personal: 'شخصية', family: 'عائلية' };

  /* ---------- البيانات ---------- */
  function trips() { return (UI.st.files || []).filter(function (f) { return f.kind === 'trip'; }).sort(function (a, b) { return a.start < b.start ? 1 : a.start > b.start ? -1 : 0; }); }
  function trip(id) { return id ? trips().filter(function (f) { return f.id === id; })[0] : null; }
  function travelItem() { return (UI.st.items || []).filter(function (i) { return i.name === 'السفر' && !i.archived; })[0]; }
  function windowTrip(d) { return d ? trips().filter(function (f) { return !f.closed && f.start && d >= f.start && (!f.end || d <= f.end); })[0] : null; }
  function linked(f) { return UI.st.ops.filter(function (o) { return !o.voided && o.fileId === f.id; }); }
  function loansOf(f) { return UI.st.ops.filter(function (o) { return !o.voided && o.kind === 'loan' && o.fileId === f.id; }); }
  function cost(f) { var t = 0; linked(f).forEach(function (o) { if (o.kind === 'expense') t += o.amount; else if (o.kind === 'refund') t -= o.amount; }); loansOf(f).forEach(function (o) { t += o.amount; }); return Math.round(t * 100) / 100; }
  function dd(a, b) { var p = a.split('-').map(Number), q = b.split('-').map(Number); return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000); }
  function travelDays(f, today) { var last = f.end && f.end < today ? f.end : today; return last >= f.start ? dd(f.start, last) + 1 : 0; }
  function status(f, today) { return f.closed ? 'closed' : today < f.start ? 'upcoming' : (!f.end || today <= f.end ? 'ongoing' : 'done'); }
  var ST = { upcoming: 'قادمة', ongoing: 'جارية', done: 'منتهية', closed: 'مغلقة' };
  UI.trips = trips; UI.trip = trip; UI.travelItem = travelItem; UI.tripWindow = windowTrip;
  function fail(e) { UI.cur.err = e; UI.render(); window.scrollTo(0, document.body.scrollHeight); }

  /* بعد أي تغيير في تواريخ الرحلات: لا رقم محفوظ لأيامها */
  UI.tripsChanged = function () {
    var dc = UI.st.settings.dayClose; if (!dc) return;
    Object.keys(dc).forEach(function (d) { if (E.isTravelDay(UI.st, d)) delete dc[d]; });
    try { UI.freezeDays(); } catch (e) { }   /* أيام لم تعد أيام رحلة يُعاد حفظ أرقامها فوراً */
  };

  /* ---------- صف الرحلة في ص1 ---------- */
  function burdenOf(D, it) {
    var b = D.tripBurden || 'trip';
    if (b === 'reserve' && !(it && (it.pot === 'annual' || it.pot === 'monthly'))) b = 'trip';
    if (b === 'trip' && !E.travelItem(UI.st)) b = 'item';
    return b;
  }
  function sync(D) { var it = E.item(UI.st, D.itemId); if (D.tripId) D.isExceptional = burdenOf(D, it) === 'reserve'; }
  var baseEnt = UI.entRow;
  UI.entRow = function (D, it) {
    var base = baseEnt ? baseEnt.apply(this, arguments) : '', ts = trips();
    if (!ts.length) return base;
    var w = windowTrip(D.date);
    if (D.tripAuto !== false) { var want = w ? w.id : ''; if (D.tripId !== want) { D.tripId = want; if (want) { D.tripBurden = D.tripBurden || 'trip'; sync(D); } } }
    var cur = D.tripId ? trip(D.tripId) : null, h;
    if (cur) {
      var b = burdenOf(D, it), ti = E.travelItem(UI.st);
      h = '<div class="row" data-act="tripOff" role="switch" aria-checked="true"><span class="l">ضمن الرحلة<small>' + esc(cur.name) + '</small></span><span class="tog on" style="background:#fff"><i style="background:#1557b0"></i></span></div>';
      var ch = [];
      if (ti) ch.push(['trip', 'ميزانية السفر']);
      if (it && (it.pot === 'annual' || it.pot === 'monthly')) ch.push(['reserve', 'الاحتياط']);
      ch.push(['item', it ? 'بندها: ' + it.name : 'بندها']);
      h += '<div class="chips"><span class="l">يُحمَّل على</span>' + ch.map(function (c) { return '<button class="chip' + (b === c[0] ? ' on' : '') + '" data-act="tripBurden" data-v="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join('') + '</div>';
    } else if (w) {
      h = '<div class="row" data-act="tripOn" data-id="' + w.id + '" role="switch" aria-checked="false"><span class="l">ضمن الرحلة<small>' + esc(w.name) + '</small></span><span class="tog"><i></i></span></div>';
    } else {
      var td = UI.today(), lo = UI.addDays(td, -30), hi = UI.addDays(td, 30);
      var open = ts.filter(function (f) { return !f.closed; });
      var near = open.filter(function (f) { return f.start <= hi && (!f.end || f.end >= lo); });
      var show = D.tripAll ? open : near;
      h = '<div class="chips"><span class="l">ربط برحلة</span>' + show.map(function (f) { return '<button class="chip" data-act="tripOn" data-id="' + f.id + '">' + esc(f.name) + '</button>'; }).join('') + (!D.tripAll && open.length > near.length ? '<button class="chip" data-act="tripMore">رحلة أخرى…</button>' : '') + '</div>';
    }
    return base + h;
  };
  UI.extra.tripOn = function (t) { var D = UI.D; D.tripAuto = false; D.tripId = t.dataset.id; D.tripBurden = D.tripBurden || 'trip'; sync(D); UI.render(); };
  UI.extra.tripMore = function () { UI.D.tripAll = true; UI.render(); };
  UI.extra.tripOff = function () { var D = UI.D; D.tripAuto = false; D.tripId = ''; D.isExceptional = false; UI.render(); };
  UI.extra.tripBurden = function (t) { var D = UI.D; D.tripBurden = t.dataset.v; sync(D); UI.render(); };
  /* يُطبَّق على إدخال جديد أو على تعديل */
  UI.tripApply = function (D, o) {
    var f = D.tripId ? trip(D.tripId) : null;
    if (!f) { o.fileId = undefined; o.tripCharge = undefined; return o; }
    var it = E.item(UI.st, D.itemId), b = burdenOf(D, it);
    o.fileId = f.id;
    if (b === 'trip') { o.tripCharge = true; o.isExceptional = false; delete o.paidMonthly; }
    else { o.tripCharge = undefined; if (b === 'reserve') { o.isExceptional = true; delete o.paidMonthly; } }
    return o;
  };

  var buildBase = UI.buildExpense;
  UI.buildExpense = function () {
    var i = buildBase.apply(this, arguments);
    if (i && UI.D && UI.D.tripId && trip(UI.D.tripId)) { UI.tripApply(UI.D, i); if (!i.tripCharge) delete i.tripCharge; }
    return i;
  };

  /* ص2: شريط يذكّر بالرحلة */
  var linesBase = S.entryLines;
  S.entryLines = function () {
    var h = linesBase.apply(this, arguments), f = UI.D && UI.D.tripId ? trip(UI.D.tripId) : null;
    if (!f || typeof h !== 'string') return h;
    return h.replace('<div class="refbar">', '<div class="refbar" style="background:#e8f0fe;color:#1557b0;margin-bottom:6px">ضمن الرحلة: ' + esc(f.name) + '</div><div class="refbar">');
  };
  S.entry = S.entryAnnual = S.entryBig = function () { return S.entryLines.apply(this, arguments); };

  /* تذكير: رحلة بلا تاريخ وصول يبقى رقم اليوم متوقفاً فيها */
  var remBase = UI.reminders;
  UI.reminders = function () {
    var out = remBase.apply(this, arguments), td = UI.today(), dis = UI.st.settings.dismissed || {};
    trips().forEach(function (f) {
      var k = 'trip' + f.id;
      if (!f.end && f.start < td && !dis[k]) out.push({ key: k, go: 'trip', p: { id: f.id }, text: 'رحلة «' + f.name + '» بلا تاريخ وصول، ورقم اليوم متوقف منذ ' + ar(dd(f.start, td)) + ' يوم. اكتب تاريخ وصولك' });
    });
    return out;
  };

  /* ---------- بطاقة الرئيسية أثناء الرحلة ---------- */
  UI.tripCardHtml = function () {
    var today = UI.today(), f = windowTrip(today); if (!f) return '';
    var k = dd(f.start, today) + 1;
    return '<div class="num"><div style="font-size:18px">في رحلة</div><h1 style="font-size:40px;margin:6px 0">' + esc(f.name) + '</h1>' +
      '<div style="font-size:16px">اليوم ' + ar(k) + '، صرفت ' + f0(cost(f)) + '</div>' +
      '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-act="tripAdd" data-id="' + f.id + '">إضافة مصروف</button>' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-go="trip" data-p=\'{"id":"' + f.id + '"}\'>التفاصيل</button>' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-act="tripArrive" data-id="' + f.id + '">وصلت</button></div></div>';
  };
  UI.extra.tripAdd = function (t) {
    var f = trip(t.dataset.id); if (!f) return;
    UI.D = { amountStr: '', date: UI.today(), note: '', tripId: f.id, tripAuto: false, tripBurden: 'trip' };
    UI.go('categories');
  };
  UI.extra.tripArrive = function (t) {
    var f = trip(t.dataset.id), today = UI.today(); if (!f) return;
    if (today < f.start) return UI.toast('الرحلة لم تبدأ بعد');
    if (!confirm('تسجيل الوصول اليوم؟ يعود رقم اليوم من اليوم.')) return;
    f.end = today; UI.tripsChanged();
    UI.save({ files: 1, settings: 1 }).then(function () { UI.toast('أهلاً بعودتك'); UI.render(); });
  };

  /* ---------- قائمة الرحلات ---------- */
  S.trips = function () {
    var today = UI.today(), l = trips(), act = l.filter(function (f) { var s2 = status(f, today); return s2 !== 'done' && s2 !== 'closed'; }), done = l.filter(function (f) { return status(f, today) === 'done'; }), shut = l.filter(function (f) { return f.closed; });
    function card(f) {
      var st = status(f, today), n = travelDays(f, today);
      return '<button class="item" data-go="trip" data-p=\'{"id":"' + f.id + '"}\'><span><b>' + esc(f.name) + '</b> <span class="pill" style="background:#e8f0fe;color:#1557b0">' + ST[st] + '</span><div class="s">' + UI.dateLong(f.start) + (f.end ? ' ← ' + UI.dateLong(f.end) : ' ← بلا تاريخ وصول') + '، ' + ar(n) + ' يوم</div></span><span class="amt">' + f0(cost(f)) + '</span></button>';
    }
    var h = '<div class="sect">قادمة وجارية ' + ar(act.length) + '</div>' + (act.map(card).join('') || '<div class="empty">لا رحلات. اضغط «رحلة جديدة».</div>');
    if (done.length) h += '<div class="sect">منتهية ' + ar(done.length) + '</div>' + done.map(card).join('');
    if (shut.length) h += '<div class="sect">مغلقة ' + ar(shut.length) + '</div>' + shut.map(card).join('');
    return UI.page('رحلاتي', h, '<button class="cta" data-go="tripNew">رحلة جديدة</button>');
  };

  /* ---------- رحلة جديدة / تعديل ---------- */
  function tripForm(f) {
    var D = UI.D, key = f ? 'e' + f.id : 'new';
    if (D.tfor !== key) UI.D = D = { tfor: key, tname: f ? f.name : '', tkind: f ? (f.tkind || 'personal') : 'personal', tstart: f ? f.start : UI.today(), tend: f ? (f.end || '') : '' };
    return UI.rowText('اسم الرحلة', 'tname', D.tname, 'مثال: رحلة الأسرة') + UI.rowSel('النوع', 'tkind', Object.keys(KINDS).map(function (k) { return { v: k, t: KINDS[k] }; }), D.tkind) +
      UI.rowDate('تاريخ المغادرة', 'tstart', D.tstart) + UI.rowDate('تاريخ الوصول (اختياري)', 'tend', D.tend) +
      (D.tend ? '<button class="cta sec" data-act="tripNoEnd" style="margin-top:8px">بلا تاريخ وصول</button>' : '<div style="font-size:13px;color:#5b6475;margin:8px 0">بلا تاريخ وصول: كل يوم بعد المغادرة يُعدّ سفراً حتى تضغط «وصلت».</div>') +
      '<div class="impact" style="margin:14px 0 0">أيام الرحلة تشمل يومي المغادرة والوصول. يتوقف فيها رقم اليوم، ويكون لها دعم يُحوَّل إلى «السفر» عند إقفال الشهر. ما تربطه بالرحلة يبقى في بنده، وتختار من صفحة الإدخال على ماذا يُحمَّل.</div>';
  }
  S.tripNew = function () { return UI.page('رحلة جديدة', tripForm(null), UI.err() + '<button class="cta" data-act="saveTrip">إنشاء</button>'); };
  S.tripEdit = function (p) {
    var f = trip(p.id); if (!f) return UI.page('رحلة', '<div class="empty">غير موجودة</div>');
    return UI.page('تعديل الرحلة', tripForm(f), UI.err() + '<button class="cta" data-act="saveTrip" data-id="' + f.id + '">حفظ</button><button class="cta sec" data-act="delTrip" data-id="' + f.id + '">حذف الرحلة</button>');
  };
  UI.extra.tripNoEnd = function () { UI.D.tend = ''; UI.render(); };
  UI.extra.saveTrip = function (t) {
    var D = UI.D, f = t.dataset.id ? trip(t.dataset.id) : null, n = (D.tname || '').trim(), e = [];
    if (!n) e.push('اكتب اسم الرحلة.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(D.tstart || '')) e.push('اختر تاريخ المغادرة.');
    else if (D.tend && !/^\d{4}-\d{2}-\d{2}$/.test(D.tend)) e.push('تاريخ الوصول غير صحيح.');
    else if (D.tend && D.tend <= D.tstart) e.push('تاريخ الوصول بعد تاريخ المغادرة.');
    if (e.length) return fail(e);
    if (f) { f.name = n; f.tkind = D.tkind; f.start = D.tstart; f.end = D.tend || ''; }
    else { f = { id: E.newId('tr'), kind: 'trip', name: n, tkind: D.tkind, start: D.tstart, end: D.tend || '', createdAt: new Date().toISOString() }; UI.st.files.push(f); }
    UI.tripsChanged();
    UI.save({ files: 1, settings: 1 }).then(function () { UI.toast('تم الحفظ'); UI.stack = [{ name: 'main', p: {} }, { name: 'trips', p: {} }]; UI.cur = { name: 'trip', p: { id: f.id } }; UI.D = {}; UI.render(); window.scrollTo(0, 0); });
  };
  UI.extra.delTrip = function (t) {
    var f = trip(t.dataset.id); if (!f) return;
    if (!confirm('حذف الرحلة «' + f.name + '»؟ تبقى عملياتها في السجل ببند «السفر» وتنفك عنها (ويعود تحميلها على بندها). وتعود أيام الرحلة أياماً عادية في رقم اليوم.')) return;
    var ch = [];
    UI.st.ops.forEach(function (o) { if (o.fileId === f.id) { delete o.fileId; delete o.tripCharge; o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; ch.push(o); } });
    UI.st.files = UI.st.files.filter(function (x) { return x.id !== f.id; });
    UI.tripsChanged();
    UI.store.deleteIds('files', [f.id]).then(function () { return UI.save({ ops: ch, files: 1, settings: 1 }); }).then(function () { UI.toast('حُذفت الرحلة'); UI.toList('trips'); });
  };

  /* ---------- تقرير الرحلة ---------- */
  function byItem(f) {
    var m = {};
    linked(f).forEach(function (o) {
      var v = o.kind === 'refund' ? -o.amount : o.kind === 'expense' ? o.amount : 0; if (!v) return;
      var k = (E.item(UI.st, o.itemId) || {}).name || '—'; m[k] = (m[k] || 0) + v;
    });
    return Object.keys(m).map(function (k) { return { k: k, v: Math.round(m[k] * 100) / 100 }; }).filter(function (x) { return Math.abs(x.v) > 0.004; }).sort(function (a, b) { return b.v - a.v; });
  }
  function pendingOf(f) {
    var ids = {}; linked(f).forEach(function (o) { ids[o.id] = 1; });
    return UI.st.transfers.filter(function (x) { return x.status === 'pending' && x.reason === 'reimburse' && ids[x.sourceOpId]; });
  }
  UI.extra.tripAllDone = function (t) {
    var f = trip(t.dataset.id); if (!f) return; var l = pendingOf(f); if (!l.length) return;
    if (!confirm('تأكيد أنك نفّذت ' + ar(l.length) + ' تعويض فعلاً في البنك؟')) return;
    var d = UI.today(); l.forEach(function (x) { x.status = 'done'; x.doneDate = d; });
    UI.save({ transfers: 1 }).then(function () { UI.toast('تم'); UI.render(); });
  };
  UI.extra.tripClose = function (t) {
    var f = trip(t.dataset.id); if (!f) return; var l = pendingOf(f), pt = l.reduce(function (s, x) { return s + x.amount; }, 0);
    if (!confirm('إغلاق الرحلة «' + f.name + '»؟' + (l.length ? '\nما زال هناك ' + ar(l.length) + ' تعويضات بانتظار إجراء، مجموعها ' + f2(pt) + '. تبقى في «بانتظار إجراء».' : '') + '\nلا تُقترح في صفحة الإدخال ولا تُربط تلقائياً حتى تعيد فتحها.')) return;
    f.closed = true; UI.save({ files: 1 }).then(function () { UI.toast('أُغلقت الرحلة'); UI.render(); });
  };
  UI.extra.tripReopen = function (t) {
    var f = trip(t.dataset.id); if (!f) return; delete f.closed;
    UI.save({ files: 1 }).then(function () { UI.toast('أُعيد فتح الرحلة'); UI.render(); });
  };
  /* رحلة تتحملها جهة: تُحوَّل عمليات الرحلة إلى سلفة على الجهة، ويُسجَّل التعويض لاحقاً كسداد سلفة */
  function convertible(f) { return linked(f).filter(function (o) { return o.kind === 'expense' && !o.onCredit && !o.jarId && !o.documentOnly; }); }
  S.tripEntity = function (p) {
    var f = trip(p.id); if (!f) return UI.page('رحلة', '<div class="empty">غير موجودة</div>');
    var D = UI.D; if (D.teFor !== f.id) UI.D = D = { teFor: f.id, tePerson: f.entityId || '' };
    var ents = UI.st.people.filter(function (x) { return UI.personType(x) === 'entity'; });
    var l = convertible(f), tot = l.reduce(function (s, o) { return s + o.amount; }, 0);
    var h = '<div class="card"><b>' + esc(f.name) + '</b><div style="font-size:13px;color:#5b6475;margin-top:4px">' + ar(l.length) + ' عملية قابلة للتحويل، مجموعها ' + f2(tot) + '</div></div>';
    h += '<div class="chips"><span class="l">الجهة</span>' + ents.map(function (x) { return '<button class="chip' + (D.tePerson === x.id ? ' on' : '') + '" data-act="tePick" data-id="' + x.id + '">' + esc(x.name) + '</button>'; }).join('') + '<button class="chip" data-act="teNew">＋ جهة جديدة</button></div>';
    h += '<div class="impact" style="margin:14px 0 0"><b>ماذا يحدث</b><div>تُلغى هذه المصروفات وتُسجَّل سلفاً على الجهة بالمبلغ والتاريخ نفسه ومن الحساب نفسه، فلا يتغير أي رصيد، وتخرج من المصروفات ومن رقم اليوم وميزانية السفر. تبقى مربوطة بالرحلة. حين تصلك الجهة بالتعويض تسجّله من «سداد».</div></div>';
    return UI.page('تتحمّلها جهة', h, UI.err() + '<button class="cta" data-act="teSave" data-id="' + f.id + '">تحويل ' + ar(l.length) + ' عملية إلى سلفة</button>');
  };
  UI.extra.tePick = function (t) { UI.D.tePerson = t.dataset.id; UI.render(); };
  UI.extra.teNew = function () {
    var n = prompt('اسم الجهة'); if (!n || !n.trim()) return; n = n.trim();
    var p = UI.st.people.filter(function (x) { return x.name === n; })[0] || UI.personFromName(n); p.ptype = 'entity'; p.isFamily = false;
    UI.D.tePerson = p.id; UI.save({ people: 1 }).then(function () { UI.render(); });
  };
  UI.extra.teSave = function (t) {
    var f = trip(t.dataset.id), D = UI.D; if (!f) return; if (!D.tePerson) return fail(['اختر الجهة.']);
    var l = convertible(f); if (!l.length) return fail(['لا عمليات قابلة للتحويل.']);
    if (!confirm('تحويل ' + ar(l.length) + ' عملية إلى سلفة على «' + UI.personName(D.tePerson) + '»؟')) return;
    var ch = [], bad = [];
    l.forEach(function (o) { var r = E.expenseToLoan(UI.st, o.id, D.tePerson); if (!r.ok) { bad.push(r.errors[0]); return; } r.loan.fileId = f.id; r.loan.updatedAt = new Date().toISOString(); ch = ch.concat(r.changed); });
    f.entityId = D.tePerson;
    UI.sortOps(); UI.save({ ops: ch, transfers: 1, files: 1 }).then(function () { UI.toast(bad.length ? 'تحوّل بعضها: ' + bad[0] : 'تم'); UI.stack.pop(); UI.cur = { name: 'trip', p: { id: f.id } }; UI.render(); });
  };
  UI.extra.tripUnlink = function (t) {
    var o = E.op(UI.st, t.dataset.id); if (!o) return;
    var r = E.editOp(UI.st, o.id, { fileId: undefined, tripCharge: undefined }); if (!r.ok) return UI.toast(r.errors[0]);
    UI.save({ ops: [o], settings: 1 }).then(function () { UI.toast('فُكّ الربط'); UI.render(); });
  };
  function opName(o) {
    var d = (o.details || []).map(function (x) { return (x.desc || '').trim(); }).filter(Boolean).join('، ');
    return d || o.supplier || UI.opTitle(o);
  }
  S.trip = function (p) {
    var f = trip(p.id); if (!f) return UI.page('رحلة', '<div class="empty">غير موجودة</div>');
    var today = UI.today(), st = status(f, today), n = travelDays(f, today), ops = linked(f).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), tg = byItem(f), tot = cost(f), pend = pendingOf(f);
    var h = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">' + esc(f.name) + '</b><span class="pill" style="background:#e8f0fe;color:#1557b0">' + ST[st] + '</span></div>' +
      '<div style="font-size:14px;color:#5b6475;margin-top:4px">' + KINDS[f.tkind || 'personal'] + ' · ' + UI.dateLong(f.start) + (f.end ? ' ← ' + UI.dateLong(f.end) : ' ← بلا تاريخ وصول') + '</div>' +
      '<div class="amount" style="padding:8px 0 0;font-size:36px">' + f0(tot) + '</div><div style="font-size:13px;color:#5b6475">التكلفة الكاملة، ' + ar(n) + ' يوم رحلة بلا رقم يومي</div></div>';
    if (pend.length) { var pt = pend.reduce(function (s, x) { return s + x.amount; }, 0); h += '<div class="impact"><b>تعويضات بانتظار إجراء</b><div>' + ar(pend.length) + ' تحويل بمجموع ' + f2(pt) + '</div></div><button class="cta sec" data-act="tripAllDone" data-id="' + f.id + '">تم كلها</button>'; }
    var ln = loansOf(f);
    if (ln.length && f.entityId) {
      var lt = ln.reduce(function (s, o) { return s + o.amount; }, 0), left = E.riyal(E.loanOutstanding(UI.st, f.entityId));
      h += '<div class="impact"><b>على ' + esc(UI.personName(f.entityId)) + '</b><div>سلف الرحلة ' + f2(lt) + ' · المتبقي على الجهة (كل سلفها) ' + f2(left) + '</div></div>';
      if (left > 0) h += '<button class="cta sec" data-go="loanRepay" data-p=\'{"person":"' + f.entityId + '"}\'>تسجيل تعويض وصل من الجهة</button><div style="font-size:13px;color:#5b6475;margin:6px 0">إن زاد ما وصلك عن المتبقي فسجّل الزائد من «دخل آخر».</div>';
    }
    h += '<button class="cta" data-act="tripAdd" data-id="' + f.id + '">إضافة مصروف للرحلة</button>';
    if (tg.length) h += '<div class="sect">التوزيع على البنود</div>' + tg.map(function (x) { return '<div class="item"><span>' + esc(x.k) + '<div class="s">' + (tot > 0 ? ar(Math.round(x.v / tot * 100)) + '%' : '') + '</div></span><span class="amt">' + f2(x.v) + '</span></div>'; }).join('');
    h += '<div class="sect">عمليات الرحلة ' + ar(ops.length) + '</div>' + (ops.map(function (o) {
      var out = o.date < f.start || (f.end && o.date > f.end), bd = o.tripCharge ? 'على ميزانية السفر' : o.isExceptional ? 'على الاحتياط' : 'على بندها';
      return '<div class="item"><button style="all:unset;flex:1;cursor:pointer" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(opName(o)) + '<div class="s">' + esc((E.item(UI.st, o.itemId) || {}).name || '') + ' · ' + UI.dateLong(o.date) + (o.kind === 'refund' ? ' · مرتجع' : '') + ' · ' + (o.kind === 'loan' ? 'سلفة على الجهة' : bd) + (out ? ' · خارج التواريخ' : '') + '</div></span></button><span class="amt">' + (o.kind === 'refund' ? '−' : '') + f2(o.amount) + '</span>' + (o.kind === 'expense' ? '<button class="mini sec" data-act="tripUnlink" data-id="' + o.id + '" style="margin-inline-start:6px">فك</button>' : '') + '</div>';
    }).join('') || '<div class="empty">لا عمليات بعد. أي مصروف تاريخه داخل أيام الرحلة يُربط تلقائياً، وغيره تربطه من صف «ربط برحلة» في صفحة الإدخال.</div>');
    var foot = '';
    if (f.closed) foot += '<button class="cta" data-act="tripReopen" data-id="' + f.id + '">إعادة فتح الرحلة</button>';
    else if (f.end && f.end < today) foot += '<button class="cta" data-act="tripClose" data-id="' + f.id + '">إغلاق الرحلة</button>';
    if (st === 'ongoing') foot += '<button class="cta" data-act="tripArrive" data-id="' + f.id + '">وصلت اليوم</button>';
    if (convertible(f).length) foot += '<button class="cta sec" data-go="tripEntity" data-p=\'{"id":"' + f.id + '"}\'>تتحمّلها جهة</button>';
    foot += '<button class="cta sec" data-go="tripEdit" data-p=\'{"id":"' + f.id + '"}\'>تعديل الرحلة</button>';
    return UI.page(esc(f.name), h, foot);
  };

})();
