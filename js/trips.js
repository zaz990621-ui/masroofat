/* الرحلات (المرحلة F1a): «صندوق» يُرمى فيه كل ما يخص الرحلة.
   - الرحلة ملف kind:'trip' فيه name وstart وend (اختياري) في مجموعة files، فتدخل في النسخ والاستعادة دون تغيير في التخزين.
   - أيام الرحلة هي التي بين المغادرة والوصول دون الطرفين، ويتوقف فيها رقم اليوم (المحرك يحسبها من التواريخ وحدها).
   - ربط العملية بالرحلة يحوّل بندها إلى «السفر» (سنوي) فتُحمَّل على السنوي وتُنشأ تعويضاتها كأي بند سنوي.
   - الربط بتاريخ العملية لا بلحظة إدخالها: إدخال متأخر لعملية داخل نافذة الرحلة يُربط تلقائياً.
   - لا يتحرك مال بسبب الرحلة نفسها. وفر الأيام يبقى في الشهري ويدخل في تمويل الشهر التالي عند الإقفال (تحويله إلى «السفر» في F1b). */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var TAGS = ['طيران', 'إقامة', 'مواصلات', 'أكل', 'ترفيه', 'هدايا', 'أخرى'];
  var KINDS = { personal: 'شخصية', family: 'عائلية' };

  /* ---------- البيانات ---------- */
  function trips() { return (UI.st.files || []).filter(function (f) { return f.kind === 'trip'; }).sort(function (a, b) { return a.start < b.start ? 1 : a.start > b.start ? -1 : 0; }); }
  function trip(id) { return id ? trips().filter(function (f) { return f.id === id; })[0] : null; }
  function travelItem() { return (UI.st.items || []).filter(function (i) { return i.name === 'السفر' && !i.archived; })[0]; }
  function windowTrip(d) { return d ? trips().filter(function (f) { return f.start && d > f.start && (!f.end || d < f.end); })[0] : null; }
  function linked(f) { return UI.st.ops.filter(function (o) { return !o.voided && o.fileId === f.id; }); }
  function cost(f) { var t = 0; linked(f).forEach(function (o) { if (o.kind === 'expense') t += o.amount; else if (o.kind === 'refund') t -= o.amount; }); return Math.round(t * 100) / 100; }
  function dd(a, b) { var p = a.split('-').map(Number), q = b.split('-').map(Number); return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000); }
  function travelDays(f, today) { var last = f.end ? UI.addDays(f.end, -1) : today; return last > f.start ? dd(f.start, last) : 0; }
  function status(f, today) { return today <= f.start ? 'upcoming' : (!f.end || today < f.end ? 'ongoing' : 'done'); }
  var ST = { upcoming: 'قادمة', ongoing: 'جارية', done: 'منتهية' };
  UI.trips = trips; UI.trip = trip; UI.travelItem = travelItem; UI.tripWindow = windowTrip;
  function fail(e) { UI.cur.err = e; UI.render(); window.scrollTo(0, document.body.scrollHeight); }

  /* وسوم الرحلة المقترحة على بند «السفر» (تُضاف إن لم تكن موجودة) */
  function seedTags() {
    var it = travelItem(); if (!it) return false;
    it.tags = it.tags || []; var made = false;
    TAGS.forEach(function (n) {
      var ex = it.tags.filter(function (x) { return x.name === n; })[0];
      if (!ex) { it.tags.push({ id: E.newId('tg'), name: n }); made = true; } else if (ex.archived) { ex.archived = false; made = true; }
    });
    return made;
  }
  /* بعد أي تغيير في تواريخ الرحلات: لا رقم محفوظ لأيامها */
  UI.tripsChanged = function () {
    var dc = UI.st.settings.dayClose; if (!dc) return;
    Object.keys(dc).forEach(function (d) { if (E.isTravelDay(UI.st, d)) delete dc[d]; });
    try { UI.freezeDays(); } catch (e) { }   /* أيام لم تعد أيام رحلة يُعاد حفظ أرقامها فوراً */
  };

  /* ---------- صف الرحلة في ص1 ---------- */
  function setTrip(D, id) {
    var ti = travelItem();
    if (id) {
      if (ti && D.itemId !== ti.id) { D.tripPrevItem = D.itemId; D.itemId = ti.id; D.tagIds = []; }
      D.tripId = id;
    } else {
      D.tripId = '';
      if (D.tripPrevItem) { D.itemId = D.tripPrevItem; D.tripPrevItem = ''; D.tagIds = []; }
    }
  }
  var baseEnt = UI.entRow;
  UI.entRow = function (D, it) {
    var base = baseEnt ? baseEnt.apply(this, arguments) : '', ts = trips(), ti = travelItem();
    if (!ts.length || !ti) return base;
    var w = windowTrip(D.date);
    if (D.tripAuto !== false) {
      var want = w && it && it.id === ti.id ? w.id : '';
      if (D.tripId !== want) D.tripId = want;
    }
    var cur = D.tripId ? trip(D.tripId) : null;
    var h;
    if (cur) {
      h = '<div class="row" data-act="tripOff" role="switch" aria-checked="true"><span class="l">ضمن الرحلة<small>' + esc(cur.name) + '</small></span><span class="tog on" style="background:#fff"><i style="background:#1557b0"></i></span></div>';
    } else if (w) {
      h = '<div class="row" data-act="tripOn" data-id="' + w.id + '" role="switch" aria-checked="false"><span class="l">ضمن الرحلة<small>' + esc(w.name) + ' · يتحول البند إلى «السفر»</small></span><span class="tog"><i></i></span></div>';
    } else {
      h = '<div class="chips"><span class="l">ربط برحلة</span>' + ts.slice(0, 5).map(function (f) { return '<button class="chip" data-act="tripOn" data-id="' + f.id + '">' + esc(f.name) + '</button>'; }).join('') + '</div>';
    }
    return base + h;
  };
  UI.extra.tripOn = function (t) { var D = UI.D; D.tripAuto = false; setTrip(D, t.dataset.id); UI.render(); };
  UI.extra.tripOff = function () { var D = UI.D; D.tripAuto = false; setTrip(D, ''); UI.render(); };

  var buildBase = UI.buildExpense;
  UI.buildExpense = function () {
    var i = buildBase.apply(this, arguments);
    if (i && UI.D && UI.D.tripId && trip(UI.D.tripId)) i.fileId = UI.D.tripId;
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
    var k = dd(f.start, today);
    return '<div class="num"><div style="font-size:18px">في رحلة</div><h1 style="font-size:40px;margin:6px 0">' + esc(f.name) + '</h1>' +
      '<div style="font-size:16px">اليوم ' + ar(k) + '، صرفت ' + f0(cost(f)) + '</div>' +
      '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-act="tripAdd" data-id="' + f.id + '">إضافة مصروف</button>' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-go="trip" data-p=\'{"id":"' + f.id + '"}\'>التفاصيل</button>' +
      '<button class="mini" style="background:#fff;color:#1557b0" data-act="tripArrive" data-id="' + f.id + '">وصلت</button></div></div>';
  };
  UI.extra.tripAdd = function (t) {
    var f = trip(t.dataset.id), ti = travelItem(), s = UI.st; if (!f || !ti) return;
    UI.D = { itemId: ti.id, amountStr: '', date: UI.today(), accountId: (s.settings.lastAcc || {}).annual || (s.settings.mainAccount || {}).annual, note: '', tripId: f.id, tripAuto: false };
    UI.go('amount');
  };
  UI.extra.tripArrive = function (t) {
    var f = trip(t.dataset.id), today = UI.today(); if (!f) return;
    if (today <= f.start) return UI.toast('تاريخ المغادرة اليوم أو بعده');
    if (!confirm('تسجيل الوصول اليوم؟ يعود رقم اليوم من اليوم.')) return;
    f.end = today; UI.tripsChanged();
    UI.save({ files: 1, settings: 1 }).then(function () { UI.toast('أهلاً بعودتك'); UI.render(); });
  };

  /* ---------- قائمة الرحلات ---------- */
  S.trips = function () {
    var today = UI.today(), l = trips(), act = l.filter(function (f) { return status(f, today) !== 'done'; }), done = l.filter(function (f) { return status(f, today) === 'done'; });
    function card(f) {
      var st = status(f, today), n = travelDays(f, today);
      return '<button class="item" data-go="trip" data-p=\'{"id":"' + f.id + '"}\'><span><b>' + esc(f.name) + '</b> <span class="pill" style="background:#e8f0fe;color:#1557b0">' + ST[st] + '</span><div class="s">' + UI.dateLong(f.start) + (f.end ? ' ← ' + UI.dateLong(f.end) : ' ← بلا تاريخ وصول') + '، ' + ar(n) + ' يوم</div></span><span class="amt">' + f0(cost(f)) + '</span></button>';
    }
    var h = '<div class="sect">قادمة وجارية ' + ar(act.length) + '</div>' + (act.map(card).join('') || '<div class="empty">لا رحلات. اضغط «رحلة جديدة».</div>');
    if (done.length) h += '<div class="sect">منتهية ' + ar(done.length) + '</div>' + done.map(card).join('');
    return UI.page('رحلاتي', h, '<button class="cta" data-go="tripNew">رحلة جديدة</button>');
  };

  /* ---------- رحلة جديدة / تعديل ---------- */
  function tripForm(f) {
    var D = UI.D, key = f ? 'e' + f.id : 'new';
    if (D.tfor !== key) UI.D = D = { tfor: key, tname: f ? f.name : '', tkind: f ? (f.tkind || 'personal') : 'personal', tstart: f ? f.start : UI.today(), tend: f ? (f.end || '') : '' };
    return UI.rowText('اسم الرحلة', 'tname', D.tname, 'مثال: رحلة الأسرة') + UI.rowSel('النوع', 'tkind', Object.keys(KINDS).map(function (k) { return { v: k, t: KINDS[k] }; }), D.tkind) +
      UI.rowDate('تاريخ المغادرة', 'tstart', D.tstart) + UI.rowDate('تاريخ الوصول (اختياري)', 'tend', D.tend) +
      (D.tend ? '<button class="cta sec" data-act="tripNoEnd" style="margin-top:8px">بلا تاريخ وصول</button>' : '<div style="font-size:13px;color:#5b6475;margin:8px 0">بلا تاريخ وصول: كل يوم بعد المغادرة يُعدّ سفراً حتى تضغط «وصلت».</div>') +
      '<div class="impact" style="margin:14px 0 0">أيام الرحلة هي التي بين المغادرة والوصول دون يوميهما. يتوقف فيها رقم اليوم، وما تصرفه فيها يُسجَّل على بند «السفر».</div>';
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
    var made = seedTags();
    if (f) { f.name = n; f.tkind = D.tkind; f.start = D.tstart; f.end = D.tend || ''; }
    else { f = { id: E.newId('tr'), kind: 'trip', name: n, tkind: D.tkind, start: D.tstart, end: D.tend || '', createdAt: new Date().toISOString() }; UI.st.files.push(f); }
    UI.tripsChanged();
    UI.save({ files: 1, settings: 1, items: made }).then(function () { UI.toast('تم الحفظ'); UI.stack = [{ name: 'main', p: {} }, { name: 'trips', p: {} }]; UI.cur = { name: 'trip', p: { id: f.id } }; UI.D = {}; UI.render(); window.scrollTo(0, 0); });
  };
  UI.extra.delTrip = function (t) {
    var f = trip(t.dataset.id); if (!f) return;
    if (!confirm('حذف الرحلة «' + f.name + '»؟ تبقى عملياتها في السجل ببند «السفر» وتنفك عنها. وتعود أيام الرحلة أياماً عادية في رقم اليوم.')) return;
    var ch = [];
    UI.st.ops.forEach(function (o) { if (o.fileId === f.id) { delete o.fileId; o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; ch.push(o); } });
    UI.st.files = UI.st.files.filter(function (x) { return x.id !== f.id; });
    UI.tripsChanged();
    UI.store.deleteIds('files', [f.id]).then(function () { return UI.save({ ops: ch, files: 1, settings: 1 }); }).then(function () { UI.toast('حُذفت الرحلة'); UI.toList('trips'); });
  };

  /* ---------- تقرير الرحلة ---------- */
  function byTag(f) {
    var m = {}, add = function (k, v) { m[k] = (m[k] || 0) + v; };
    linked(f).forEach(function (o) {
      if (o.kind === 'refund') { add('مرتجعات', -o.amount); return; }
      if (o.kind !== 'expense') return;
      var det = o.details || [], priced = 0, unp = [];
      det.forEach(function (d) { var v = d.price > 0 ? (d.qty > 0 ? d.qty : 1) * d.price : 0; if (v > 0) priced += v; else unp.push(d); });
      if (!det.length) { add('بلا وسم', o.amount); return; }
      var rest = Math.max(0, o.amount - priced), share = unp.length ? rest / unp.length : 0, left = o.amount;
      det.forEach(function (d) {
        var v = d.price > 0 ? (d.qty > 0 ? d.qty : 1) * d.price : share, nm = d.tagId ? (UI.tagName(o.itemId, d.tagId) || 'بلا وسم') : 'بلا وسم';
        add(nm, v); left -= v;
      });
      if (Math.abs(left) > 0.004) add('بلا وسم', left);
    });
    return Object.keys(m).map(function (k) { return { k: k, v: Math.round(m[k] * 100) / 100 }; }).filter(function (x) { return Math.abs(x.v) > 0.004; }).sort(function (a, b) { return b.v - a.v; });
  }
  function opName(o) {
    var d = (o.details || []).map(function (x) { return (x.desc || '').trim(); }).filter(Boolean).join('، ');
    return d || o.supplier || UI.opTitle(o);
  }
  S.trip = function (p) {
    var f = trip(p.id); if (!f) return UI.page('رحلة', '<div class="empty">غير موجودة</div>');
    var today = UI.today(), st = status(f, today), n = travelDays(f, today), ops = linked(f).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), tg = byTag(f), tot = cost(f);
    var h = '<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">' + esc(f.name) + '</b><span class="pill" style="background:#e8f0fe;color:#1557b0">' + ST[st] + '</span></div>' +
      '<div style="font-size:14px;color:#5b6475;margin-top:4px">' + KINDS[f.tkind || 'personal'] + ' · ' + UI.dateLong(f.start) + (f.end ? ' ← ' + UI.dateLong(f.end) : ' ← بلا تاريخ وصول') + '</div>' +
      '<div class="amount" style="padding:8px 0 0;font-size:36px">' + f0(tot) + '</div><div style="font-size:13px;color:#5b6475">التكلفة الكاملة، ' + ar(n) + ' يوم رحلة بلا رقم يومي</div></div>';
    h += '<button class="cta" data-act="tripAdd" data-id="' + f.id + '">إضافة مصروف للرحلة</button>';
    if (tg.length) h += '<div class="sect">التوزيع على الوسوم</div>' + tg.map(function (x) { return '<div class="item"><span>' + esc(x.k) + '<div class="s">' + (tot > 0 ? ar(Math.round(x.v / tot * 100)) + '%' : '') + '</div></span><span class="amt">' + f2(x.v) + '</span></div>'; }).join('');
    h += '<div class="sect">عمليات الرحلة ' + ar(ops.length) + '</div>' + (ops.map(function (o) {
      return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(opName(o)) + '<div class="s">' + UI.dateLong(o.date) + (o.kind === 'refund' ? ' · مرتجع' : '') + '</div></span><span class="amt">' + (o.kind === 'refund' ? '−' : '') + f2(o.amount) + '</span></button>';
    }).join('') || '<div class="empty">لا عمليات بعد. أي مصروف تاريخه داخل أيام الرحلة وبنده «السفر» يُربط تلقائياً، وغيره تربطه من صف «ربط برحلة» في صفحة الإدخال.</div>');
    var foot = '';
    if (st === 'ongoing' && today > f.start) foot += '<button class="cta" data-act="tripArrive" data-id="' + f.id + '">وصلت اليوم</button>';
    foot += '<button class="cta sec" data-go="tripEdit" data-p=\'{"id":"' + f.id + '"}\'>تعديل الرحلة</button>';
    return UI.page(esc(f.name), h, foot);
  };

})();
