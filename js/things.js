/* أغراضي وخدماتي (المرحلة E، الميثاق 10)
   - الغرض: شيء تشتريه وتحتفظ به (جهاز، أثاث، أدوات…). الخدمة: ما تدفع عنه دورياً (خط، إنترنت، اشتراك…).
   - يُحفظ كل منهما في مجموعة files بنوع kind:'entity' (etype: thing | service) فيدخل في النسخ والاستعادة دون تغيير في التخزين.
   - الأنواع القديمة تُقرأ بلا ترحيل: device وother غرض، وline وsubscription خدمة، وtrip يبقى ظاهراً في مجموعة «رحلات قديمة».
   - المال يدخل بعملية فقط: العملية تحمل entityId. سعر الغرض وتاريخ شرائه من أقدم عملية مرتبطة، أو مما أُدخل يدوياً للغرض القديم.
   - ما أُنشئ أثناء الإدخال يحمل pend حتى تُربط به عملية، وما لم تُربط به عملية يُحذف تلقائياً بعد ساعتين. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  var KIND = { thing: 'غرض', service: 'خدمة' };
  UI.ET = { thing: 'أغراض', service: 'خدمات' };
  var CAT = { device: 'جهاز', furniture: 'أثاث', tool: 'أدوات وعدد', other: 'أخرى' };
  var CATG = { device: 'الأجهزة', furniture: 'الأثاث', tool: 'الأدوات والعدد', other: 'أخرى', trip: 'رحلات قديمة' };
  var STY = { line: 'خط جوال', net: 'إنترنت', sub: 'اشتراك', other: 'أخرى' };
  var STYG = { line: 'الخطوط', net: 'الإنترنت', sub: 'الاشتراكات', other: 'أخرى' };

  /* ---------- البيانات ---------- */
  UI.entities = function () { return (UI.st.files || []).filter(function (f) { return f.kind === 'entity'; }); };
  UI.entity = function (id) { return UI.entities().filter(function (e) { return e.id === id; })[0]; };
  UI.entName = function (id) { var e = UI.entity(id); return e ? e.name : ''; };
  function kindOf(e) { var t = e.etype; return (t === 'service' || t === 'line' || t === 'subscription') ? 'service' : (t === 'trip' ? 'trip' : 'thing'); }
  function catOf(e) { var t = e.etype; if (t === 'trip') return 'trip'; if (t === 'device') return 'device'; if (t === 'thing') return e.cat || 'other'; return 'other'; }
  function styOf(e) { var t = e.etype; return t === 'line' ? 'line' : t === 'subscription' ? 'sub' : (e.stype || 'other'); }
  function entOps(id) { return UI.st.ops.filter(function (o) { return !o.voided && o.entityId === id; }); }
  function net(o) { if (o.kind === 'expense') return o.documentOnly ? 0 : o.amount; if (o.kind === 'refund') return -o.amount; return 0; }
  function total(list) { return R2(list.reduce(function (t, o) { return t + net(o); }, 0)); }
  function shown(e) { return !(e.pend && !entOps(e.id).length); }
  function visible() { return UI.entities().filter(function (e) { return !e.archived && shown(e); }); }
  function person(id) { return UI.st.people.filter(function (p) { return p.id === id; })[0]; }
  function ownerName(e) { var p = e.ownerId && person(e.ownerId); return p ? p.name : ''; }
  function dd(a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function addMonths(s, n) {
    var p = s.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1 + n, 1)), last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(Math.min(p[2], last));
  }
  function optDate(label, id, val) {
    return '<div class="row"><span class="l">' + label + '</span><span class="v">' + (val ? UI.dateShort(val) : '—') + UI.ic('chev', 18) + '</span><input class="ov" type="date" id="' + id + '" value="' + (val || '') + '"></div>';
  }
  UI.optDate = optDate;
  /* الشراء: ما أُدخل يدوياً يتقدم، وإلا أقدم عملية مصروف مرتبطة (إلا للغرض القديم) */
  function purchase(e) {
    if (e.buyDate || e.buyPrice) return { date: e.buyDate || '', price: +e.buyPrice || 0, op: null };
    if (e.old) return { date: '', price: 0, op: null };
    var l = entOps(e.id).filter(function (o) { return o.kind === 'expense' && !o.documentOnly; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return l.length ? { date: l[0].date, price: l[0].amount, op: l[0] } : { date: '', price: 0, op: null };
  }
  function cost(e) { var p = purchase(e); return R2(total(entOps(e.id)) + (p.op ? 0 : p.price)); }
  function warranty(e) {
    var p = purchase(e), m = +e.warMonths || 0; if (!m || !p.date) return null;
    var end = addMonths(p.date, m), d = dd(end, UI.today());
    return { end: end, days: d, st: d < 0 ? 'r' : d <= 30 ? 'w' : 'g' };
  }
  function warText(w) { return w.days < 0 ? 'انتهى الضمان' : w.days === 0 ? 'ينتهي الضمان اليوم' : w.days <= 30 ? 'ينتهي الضمان بعد ' + ar(w.days) + ' يوماً' : 'الضمان ساري حتى ' + UI.dateShort(w.end); }
  function ageText(e) {
    var p = purchase(e); if (!p.date) return null;
    var days = Math.max(0, dd(UI.today(), p.date)), yrs = days / 365.25, life = +e.life || 0;
    var t = yrs >= 1 ? 'العمر ' + ar(R2(yrs)) + ' سنة' : days === 0 ? 'اشتُري اليوم' : days < 30 ? 'اشتُري منذ ' + ar(days) + (days <= 10 ? ' أيام' : ' يوماً') : 'العمر ' + ar(Math.round(days / 30.4)) + ' شهراً';
    return { t: t + (life ? ' · العمر المتوقع ' + ar(life) + ' سنوات' : ''), pct: life ? Math.min(100, Math.round(yrs / life * 100)) : 0 };
  }

  /* ---------- أنواع ما يُسأل عنه عند إدخال البند ---------- */
  var THING_NAMES = ['البيت', 'ألعاب', 'الهوايات', 'متفرقات', 'أخرى', 'جوال', 'صيانة', 'كمبيوتر', 'أثاث', 'أجهزة', 'عدة'];
  UI.entTypesOf = function (it) {
    if (!it) return [];
    if (Array.isArray(it.entTypes)) {
      var m = {}; it.entTypes.forEach(function (k) { var n = (k === 'service' || k === 'line' || k === 'subscription') ? 'service' : (k === 'trip' ? '' : 'thing'); if (n) m[n] = 1; });
      return ['thing', 'service'].filter(function (k) { return m[k]; });
    }
    var n = it.name || '';
    if (UI.isCarItem && UI.isCarItem(it)) return [];
    if (n.indexOf('فواتير') >= 0 || n.indexOf('اشتراك') >= 0) return ['service'];
    if (it.key === 'bigPurchase') return ['thing'];
    return THING_NAMES.some(function (w) { return n.indexOf(w) >= 0; }) ? ['thing'] : [];
  };
  UI.lineKindsOn = function (it) { return !!it && (UI.entTypesOf(it).indexOf('thing') >= 0 || (UI.isCarItem && UI.isCarItem(it))); };

  /* ---------- الربط عند الإدخال ---------- */
  function lastUse(id, sup) {
    var d = '';
    UI.st.ops.forEach(function (o) { if (!o.voided && o.entityId === id && (!sup || (o.supplier || '') === sup) && o.date > d) d = o.date; });
    return d;
  }
  UI.entRow = function (D, it) {
    var ks = UI.entTypesOf(it); if (!ks.length && !D.entityId) return '';
    var sup = (D.supplier || '').trim();
    var l = visible().filter(function (e) { return ks.indexOf(kindOf(e)) >= 0 || e.id === D.entityId; });
    l.forEach(function (e) { e._s = sup ? lastUse(e.id, sup) : ''; e._u = lastUse(e.id, ''); });
    l.sort(function (a, b) { return (b._s > a._s ? 1 : b._s < a._s ? -1 : 0) || (b._u > a._u ? 1 : b._u < a._u ? -1 : 0) || (a.name < b.name ? -1 : 1); });
    var label = ks.length > 1 ? 'الغرض أو الخدمة' : ks[0] === 'service' ? 'الخدمة' : 'الغرض';
    var h = UI.rowSel(label, 'entityId', [{ v: '', t: 'بدون' }].concat(l.map(function (e) { var k = kindOf(e); return { v: e.id, t: e.name + (ks.length > 1 ? ' · ' + KIND[k] : '') }; })), D.entityId || '');
    h += '<div class="chips" style="margin:2px 0 6px">' + ks.map(function (k) { return '<button class="chip" data-act="entNewFrom" data-t="' + k + '">＋ ' + (k === 'thing' ? 'غرض جديد' : 'خدمة جديدة') + '</button>'; }).join('') + '</div>';
    return h;
  };
  UI.extra.entNewFrom = function (t) { UI.D._ret = 1; UI.D.nkind = t.dataset.t || 'thing'; UI.D.nname = ''; UI.D.ncat = 'device'; UI.D.nstype = 'line'; UI.D.nnum = ''; UI.go('entityNew', {}); };

  /* ---------- إنشاء ---------- */
  UI.extra.entNew = function (t) { UI.D = { nkind: t.dataset.t || 'thing', nname: '', ncat: 'device', nstype: 'line', nnum: '', nmode: t.dataset.m || 'buy' }; UI.go('entityNew', {}); };
  S.entityNew = function () {
    var D = UI.D, k = D.nkind || 'thing', h = UI.err();
    if (k === 'thing') {
      if (!D._ret) h += UI.rowSel('الشراء', 'nmode', [{ v: 'buy', t: 'اشتريته الآن' }, { v: 'old', t: 'عندي من قبل' }], D.nmode || 'buy', D.nmode === 'old' ? 'بلا عملية ولا حركة مال' : 'يفتح المصروف والغرض مربوط');
      h += UI.rowText('الاسم', 'nname', D.nname || '', 'مثال: آيفون عزيز، غسالة') + UI.rowSel('الفئة', 'ncat', Object.keys(CAT).map(function (c) { return { v: c, t: CAT[c] }; }), D.ncat || 'device');
      if (!D._ret && D.nmode === 'old') h += optDate('تاريخ الشراء (اختياري)', 'nbuyd', D.nbuyd || '') + UI.rowText('السعر (اختياري)', 'nbuyp', D.nbuyp || '', '0', null, 'decimal');
    } else {
      h += UI.rowSel('النوع', 'nstype', Object.keys(STY).map(function (c) { return { v: c, t: STY[c] }; }), D.nstype || 'line') + UI.rowText('الاسم', 'nname', D.nname || '', 'مثال: خط عزيز، نتفلكس') + UI.rowText('الرقم (للخط)', 'nnum', D.nnum || '', '05', null, 'tel');
    }
    var go = (k === 'thing' && !D._ret && (D.nmode || 'buy') === 'buy') ? 'متابعة إلى المصروف' : 'حفظ';
    return UI.page(k === 'thing' ? 'غرض جديد' : 'خدمة جديدة', h, '<button class="cta" data-act="entSave">' + go + '</button>');
  };
  UI.extra.entSave = function () {
    var D = UI.D, k = D.nkind || 'thing', nm = (D.nname || '').trim();
    if (!nm) { UI.cur.err = ['اكتب الاسم']; return UI.render(); }
    if (UI.entities().some(function (e) { return kindOf(e) === k && e.name === nm && !e.archived && shown(e); })) { UI.cur.err = ['موجود بنفس الاسم']; return UI.render(); }
    var e = { id: E.newId('en'), kind: 'entity', etype: k, name: nm, createdAt: new Date().toISOString() }, buy = false;
    if (k === 'thing') {
      e.cat = D.ncat || 'device';
      if (D._ret) e.pend = true;
      else if ((D.nmode || 'buy') === 'old') { e.old = true; if (D.nbuyd) e.buyDate = D.nbuyd; var pr = UI.pf(D.nbuyp); if (pr > 0) e.buyPrice = pr; }
      else { e.pend = true; buy = true; }
    } else {
      e.stype = D.nstype || 'line'; if ((D.nnum || '').trim()) e.number = D.nnum.trim();
      if (D._ret) e.pend = true;
    }
    UI.st.files = UI.st.files || []; UI.st.files.push(e);
    UI.save({ files: 1 }).then(function () {
      if (D._ret) { D.entityId = e.id; delete D._ret; UI.toast('أُضيف'); UI.back(); }
      else if (buy) { UI.entPre = e.id; UI.toast('اختر البند ثم أدخل المبلغ'); UI.go('categories'); }
      else { UI.toast('أُضيف'); UI.back(); }
    });
  };
  function gc() {
    var l = UI.st.files || [], n = l.length, lim = Date.now() - 2 * 3600 * 1000;
    UI.st.files = l.filter(function (f) { return !(f.kind === 'entity' && f.pend && !entOps(f.id).length && Date.parse(f.createdAt || 0) < lim); });
    if (UI.st.files.length !== n) UI.save({ files: 1 });
  }

  /* ---------- القائمة ---------- */
  function sub(e) {
    var k = kindOf(e), a = [];
    if (k === 'thing') {
      var w = warranty(e); if (ownerName(e)) a.push(ownerName(e)); if (e.status === 'gone') a.push('لم يعد عندي'); if (w) a.push(w.days < 0 ? 'انتهى الضمان' : w.days <= 30 ? 'ينتهي الضمان بعد ' + ar(w.days) + ' يوماً' : 'ضمان ساري');
    } else { if (e.provider) a.push(e.provider); if (e.number) a.push(e.number); if (ownerName(e)) a.push(ownerName(e)); }
    return a.join(' · ');
  }
  function row(e) {
    var k = kindOf(e), ops = entOps(e.id), v = k === 'thing' ? cost(e) : total(ops.filter(function (o) { return E.yearOf(o.date) === E.yearOf(UI.today()); }));
    var s = sub(e), w = k === 'thing' ? warranty(e) : null;
    return '<button class="item" data-go="entity" data-p=\'{"id":"' + e.id + '"}\'><span>' + esc(e.name) + (w && w.st !== 'g' ? ' <span class="pill" style="background:' + (w.st === 'r' ? '#fde7e7;color:#a12626' : '#fdf0dc;color:#8a4b00') + '">ضمان</span>' : '') + (s ? '<div class="s">' + esc(s) + '</div>' : '') + '</span><span class="amt">' + (v ? f0(v) : '') + '</span></button>';
  }
  function grp(title, rows) { return rows ? '<div class="sect">' + title + '</div>' + rows : ''; }
  function match(e, q) {
    var hay = [e.name, e.model, e.serial, e.number, e.provider, ownerName(e), CATG[catOf(e)], STYG[styOf(e)]].join(' ').toLowerCase();
    return q.split(/\s+/).every(function (w) { return !w || hay.indexOf(w) >= 0; });
  }
  S.entities = function (p) {
    if (p && p.open) { UI.entOpen = p.open; UI.entGrp = ''; UI.entQ = ''; delete p.open; }
    gc();
    var s = UI.st, h = '', open = UI.entOpen || '', vis = visible(), q = (UI.entQ || '').trim().toLowerCase(), og = UI.entGrp || '';
    var sec = function (k, title, n, body) {
      var on = open === k;
      return '<button class="msec' + (on ? ' open' : '') + '" data-act="entSec" data-k="' + k + '"><span>' + title + (n ? '<span class="pill" style="background:#eef1f6;color:#5b6475">' + ar(n) + '</span>' : '') + '</span>' + UI.ic('chev', 18) + '</button><div class="mbody' + (on ? ' open' : '') + '">' + (on ? body : '') + '</div>';
    };
    var plus = function (k, label) { return '<button class="item" data-act="entNew" data-t="' + k + '"><span style="color:#1557b0">＋ ' + label + '</span></button>'; };
    var search = function (n) { return n > 6 || q ? '<input class="field" id="entq" placeholder="ابحث بالاسم أو الموديل أو الرقم أو المالك" value="' + esc(UI.entQ || '') + '" style="margin:6px 0">' : ''; };
    /* مجموعة مطوية بعددها: تُفتح واحدة، والبحث يعرض النتائج مسطحة */
    var group = function (key, title, list, extra) {
      if (!list.length && !(extra && extra.n)) return '';
      var on = og === key;
      return '<button class="msec sub' + (on ? ' open' : '') + '" data-act="entGrp" data-k="' + key + '"><span>' + title + '<span class="pill" style="background:#eef1f6;color:#5b6475">' + ar(list.length + (extra ? extra.n : 0)) + '</span></span>' + UI.ic('chev', 16) + '</button>' + (on ? '<div class="sbody">' + (extra ? extra.html : '') + list.map(row).join('') + '</div>' : '');
    };
    var cars = UI.cars ? UI.cars() : [];
    var things = vis.filter(function (e) { return kindOf(e) !== 'service'; }), svc = vis.filter(function (e) { return kindOf(e) === 'service'; });
    var byName = function (a, b) { return a.name < b.name ? -1 : 1; };
    var flat = function (l) { return l.sort(byName).map(row).join('') || '<div class="empty" style="font-size:13px">لا نتائج</div>'; };
    /* السيارات ظاهرة مباشرة، وضغطة واحدة تفتح بطاقة السيارة */
    var carRow = function (c) {
      var due = UI.carDueOf ? UI.carDueOf(c) : 0;
      return '<button class="caritem" data-go="car" data-p=\'{"id":"' + c.id + '"}\'><span><b>' + esc(c.name) + '</b><small>' + UI.f0(c.odo) + ' كلم</small></span>' + (due ? '<span class="pill" style="background:#fdf0dc;color:#8a4b00">صيانة ' + ar(due) + '</span>' : '') + UI.ic('chev', 18) + '</button>';
    };
    var tb = plus('thing', 'غرض جديد') + search(things.length);
    if (q) tb += cars.filter(function (c) { return c.name.toLowerCase().indexOf(q) >= 0; }).map(carRow).join('') + flat(things.filter(function (e) { return match(e, q); }));
    else {
      tb += '<div class="sect">السيارات</div>' + cars.map(carRow).join('') + '<button class="item" data-go="cars"><span style="color:#1557b0">إدارة السيارات وإضافة سيارة</span></button>';
      if (things.length) tb += '<div class="sect">باقي الأغراض</div>';
      ['device', 'furniture', 'tool', 'other', 'trip'].forEach(function (c) { tb += group('t:' + c, CATG[c], things.filter(function (e) { return catOf(e) === c && e.status !== 'gone'; }).sort(byName)); });
      tb += group('t:gone', 'لم تعد عندي', things.filter(function (e) { return e.status === 'gone'; }).sort(byName));
    }
    var sb = plus('service', 'خدمة جديدة') + search(svc.length);
    if (q) sb += flat(svc.filter(function (e) { return match(e, q); }));
    else ['line', 'net', 'sub', 'other'].forEach(function (c) { sb += group('s:' + c, STYG[c], svc.filter(function (e) { return styOf(e) === c; }).sort(byName)); });
    var cnt = function (pp, k) { return vis.filter(function (e) { return e.ownerId === pp.id && (kindOf(e) === 'service') === (k === 'service'); }).length; };
    var ppl = s.people.filter(function (pp) { return !q || pp.name.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) {
      var A = cnt(a, 'thing') + cnt(a, 'service'), B = cnt(b, 'thing') + cnt(b, 'service');
      return (B > 0) - (A > 0) || (b.isFamily ? 1 : 0) - (a.isFamily ? 1 : 0) || (a.name < b.name ? -1 : 1);
    });
    var pb = search(s.people.length) + (ppl.map(function (pp) {
      var a = cnt(pp, 'thing'), b2 = cnt(pp, 'service');
      return '<button class="item" data-go="person" data-p=\'{"id":"' + pp.id + '"}\'><span>' + esc(pp.name) + '<div class="s">' + (a || b2 ? (a ? ar(a) + ' أغراض' : '') + (a && b2 ? ' · ' : '') + (b2 ? ar(b2) + ' خدمات' : '') : 'لا أغراض ولا خدمات') + '</div></span>' + UI.ic('chev', 18) + '</button>';
    }).join('') || '<div class="empty" style="font-size:13px">لا نتائج</div>');
    pb += '<button class="item" data-go="people"><span>كل الأشخاص والجهات (في أموالي)</span>' + UI.ic('chev', 18) + '</button>';
    h += sec('things', 'أغراضي', things.length + cars.length, tb) + sec('services', 'خدماتي', svc.length, sb) + sec('people', 'الأشخاص', s.people.length, pb);
    h += sec('reports', 'التقارير', 0, '<button class="item" data-go="reports" data-p=\'{"g":1}\'><span>حسب الغرض أو الخدمة أو المورّد أو المنتج<div class="s">المجموع والعدد والمتوسط</div></span>' + UI.ic('chev', 18) + '</button>');
    return UI.page('أغراضي وخدماتي', h);
  };
  UI.extra.entGrp = function (t) { UI.entGrp = UI.entGrp === t.dataset.k ? '' : t.dataset.k; UI.render(); };
  UI.extra.entSec = function (t) { UI.entOpen = UI.entOpen === t.dataset.k ? '' : t.dataset.k; UI.entGrp = ''; UI.entQ = ''; UI.render(); };
  UI.thingsCount = function () { return visible().length; };

  /* ---------- بطاقة الغرض أو الخدمة ---------- */
  S.entity = function (p) {
    var e = UI.entity(p.id); if (!e) return UI.page('بطاقة', '<div class="empty">غير موجود</div>');
    var k = kindOf(e), ops = entOps(e.id).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), yr = E.yearOf(UI.today());
    var ty = total(ops.filter(function (o) { return E.yearOf(o.date) === yr; })), chips = '', det = '', big = k === 'thing' ? cost(e) : total(ops);
    var chip = function (t, c) { return '<span class="ec ' + (c || '') + '">' + esc(t) + '</span>'; };
    if (k === 'thing') {
      chips += chip(CAT[catOf(e)] || 'رحلة سابقة'); if (e.status === 'gone') chips += chip('لم يعد عندي', 'w'); if (ownerName(e)) chips += chip(ownerName(e));
      var w = warranty(e); if (w) chips += chip(warText(w), w.st);
      var pu = purchase(e);
      if (e.model) det += '<div class="row"><span class="l">الموديل</span><span class="v">' + esc(e.model) + '</span></div>';
      if (e.serial) det += '<div class="row"><span class="l">الرقم التسلسلي</span><span class="v" style="direction:ltr">' + esc(e.serial) + '</span></div>';
      if (pu.date || pu.price) det += '<div class="row"><span class="l">الشراء</span><span class="v">' + (pu.date ? UI.dateShort(pu.date) : '') + (pu.date && pu.price ? ' · ' : '') + (pu.price ? f2(pu.price) : '') + '</span></div>';
      if (e.warMonths) det += '<div class="row"><span class="l">مدة الضمان</span><span class="v">' + ar(e.warMonths) + ' شهراً' + (w ? ' · حتى ' + UI.dateShort(w.end) : '') + '</span></div>';
      if (e.life) det += '<div class="row"><span class="l">العمر المتوقع</span><span class="v">' + ar(e.life) + ' سنوات</span></div>';
      if (e.life && pu.price) det += '<div class="row"><span class="l">الاستهلاك السنوي<small>السعر ÷ العمر، للتحليل فقط</small></span><span class="v">' + f2(pu.price / e.life) + '</span></div>';
    } else {
      chips += chip(STY[styOf(e)]); if (e.provider) chips += chip(e.provider); if (ownerName(e)) chips += chip(ownerName(e));
      var dv = e.deviceId && UI.entity(e.deviceId), rn = e.renewDate ? dd(e.renewDate, UI.today()) : null;
      if (rn !== null) chips += chip(rn < 0 ? 'تجاوز موعد التجديد' : rn === 0 ? 'يجدَّد اليوم' : 'يجدَّد بعد ' + ar(rn) + ' يوماً', rn < 0 ? 'r' : rn <= 14 ? 'w' : 'g');
      if (e.number) det += '<div class="row"><span class="l">الرقم</span><span class="v" style="direction:ltr">' + esc(e.number) + '</span></div>';
      if (dv) det += '<div class="row"><span class="l">الجهاز</span><span class="v">' + esc(dv.name) + '</span></div>';
      if (e.issued) det += '<div class="row"><span class="l">تاريخ الاستخراج</span><span class="v">' + UI.dateShort(e.issued) + '</span></div>';
      if (e.startDate) det += '<div class="row"><span class="l">البدء</span><span class="v">' + UI.dateShort(e.startDate) + '</span></div>';
      if (e.renewDate) det += '<div class="row"><span class="l">موعد التجديد</span><span class="v">' + UI.dateShort(e.renewDate) + '</span></div>';
      (e.provHist || []).slice().reverse().forEach(function (x) { det += '<div class="row"><span class="l">كان المزوّد</span><span class="v">' + esc(x.name) + ' · حتى ' + UI.dateShort(x.until) + '</span></div>'; });
    }
    if (e.note) det += '<div class="row"><span class="l">ملاحظة</span><span class="v">' + esc(e.note) + '</span></div>';
    var ag = k === 'thing' ? ageText(e) : null;
    var h = '<div class="eh"><div class="nm">' + esc(e.name) + '</div><div class="echips">' + chips + '</div><div class="big">' + f2(big) + '</div><div class="sm">' + (k === 'thing' ? 'التكلفة الإجمالية' : 'الإجمالي') + ' · هذه السنة ' + f2(ty) + '</div>' +
      (ag ? '<div class="sm" style="margin-top:8px">' + ag.t + '</div>' + (ag.pct ? '<div class="ebar"><i style="width:' + ag.pct + '%"></i></div>' : '') : '') + '</div>';
    if (det) h += '<button class="msec' + (UI.entMore ? ' open' : '') + '" data-act="entMore"><span>التفاصيل</span>' + UI.ic('chev', 18) + '</button><div class="mbody' + (UI.entMore ? ' open' : '') + '">' + (UI.entMore ? det : '') + '</div>';
    h += '<div class="sect">العمليات ' + ar(ops.length) + '</div>' + (ops.slice(0, 30).map(function (o) {
      var it = E.item(UI.st, o.itemId);
      return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(it ? it.name : '') + (o.supplier ? ' · ' + esc(o.supplier) : '') + '<div class="s">' + UI.dateShort(o.date) + '</div></span><span class="amt">' + f2(net(o)) + '</span></button>';
    }).join('') || '<div class="empty" style="font-size:13px">لا عمليات مرتبطة. اربط عملية من خانة «' + (k === 'thing' ? 'الغرض' : 'الخدمة') + '» عند الإدخال</div>');
    return UI.page(e.name, h, '<button class="cta sec" data-go="entityEdit" data-p=\'{"id":"' + e.id + '"}\'>تعديل</button>');
  };
  UI.extra.entMore = function () { UI.entMore = !UI.entMore; UI.render(); };

  /* ---------- التعديل ---------- */
  function owners() { return [{ v: '', t: 'بدون' }].concat(UI.st.people.slice().sort(function (a, b) { return (b.isFamily ? 1 : 0) - (a.isFamily ? 1 : 0); }).map(function (p) { return { v: p.id, t: p.name }; })); }
  S.entityEdit = function (p) {
    var e = UI.entity(p.id); if (!e) return UI.page('تعديل', '<div class="empty">غير موجود</div>');
    var D = UI.D, k = kindOf(e);
    if (D.eid !== e.id) {
      UI.D = D = { eid: e.id, ename: e.name, eowner: e.ownerId || '', enote: e.note || '' };
      if (k === 'thing') { D.ecat = catOf(e) === 'trip' ? 'other' : catOf(e); D.emodel = e.model || ''; D.eserial = e.serial || ''; D.estatus = e.status || 'own'; D.elife = e.life ? String(e.life) : ''; D.ewar = e.warMonths ? String(e.warMonths) : ''; D.ebuyd = e.buyDate || ''; D.ebuyp = e.buyPrice ? String(e.buyPrice) : ''; }
      else { D.estype = styOf(e); D.eprov = e.provider || ''; D.enum = e.number || ''; D.eissued = e.issued || ''; D.edev = e.deviceId || ''; D.estart = e.startDate || ''; D.erenew = e.renewDate || ''; }
    }
    var h = UI.err() + UI.rowText('الاسم', 'ename', D.ename);
    if (k === 'thing') {
      h += UI.rowSel('الفئة', 'ecat', Object.keys(CAT).map(function (c) { return { v: c, t: CAT[c] }; }), D.ecat) + UI.rowSel('المستخدم أو المالك', 'eowner', owners(), D.eowner) +
        UI.rowSel('الحالة', 'estatus', [{ v: 'own', t: 'عندي' }, { v: 'gone', t: 'بِعته أو تلف' }], D.estatus) +
        UI.rowText('الموديل', 'emodel', D.emodel, 'model number') + UI.rowText('الرقم التسلسلي', 'eserial', D.eserial, 'serial') +
        UI.rowText('مدة الضمان بالأشهر', 'ewar', D.ewar, '0', null, 'numeric') + UI.rowText('العمر المتوقع بالسنوات', 'elife', D.elife, '0', null, 'decimal') +
        '<div class="sect">الشراء اليدوي</div><div style="font-size:12px;color:#8b94a5;padding:0 2px 6px">يُملأ للغرض القديم، أو لتصحيح ما أُخذ من العملية. إن تركته فارغاً أُخذ من أقدم عملية مرتبطة.</div>' +
        optDate('تاريخ الشراء', 'ebuyd', D.ebuyd) + UI.rowText('السعر', 'ebuyp', D.ebuyp, '0', null, 'decimal');
    } else {
      var dv = [{ v: '', t: 'بدون' }].concat(visible().filter(function (x) { return kindOf(x) === 'thing'; }).map(function (x) { return { v: x.id, t: x.name }; }));
      h += UI.rowSel('النوع', 'estype', Object.keys(STY).map(function (c) { return { v: c, t: STY[c] }; }), D.estype) + UI.rowText('المزوّد (المشغّل)', 'eprov', D.eprov, 'مثال: STC') + UI.rowText('الرقم', 'enum', D.enum, '05', null, 'tel') +
        UI.rowSel('المستخدم', 'eowner', owners(), D.eowner) + UI.rowSel('الجهاز الذي يشغّله', 'edev', dv, D.edev) + optDate('تاريخ الاستخراج', 'eissued', D.eissued) + optDate('تاريخ البدء', 'estart', D.estart) + optDate('موعد التجديد', 'erenew', D.erenew);
    }
    h += UI.rowText('ملاحظة', 'enote', D.enote, '');
    h += '<button class="item" data-act="entArchive" data-id="' + e.id + '"><span style="color:#a12626">أرشفة (إخفاء من القوائم)</span></button>';
    return UI.page('تعديل ' + (k === 'thing' ? 'الغرض' : 'الخدمة'), h, '<button class="cta" data-act="entEditSave" data-id="' + e.id + '">حفظ</button>');
  };
  UI.extra.entEditSave = function (t) {
    var e = UI.entity(t.dataset.id), D = UI.D, k = kindOf(e), nm = (D.ename || '').trim();
    if (!e || !nm) { UI.cur.err = ['اكتب الاسم']; return UI.render(); }
    if (UI.entities().some(function (x) { return x.id !== e.id && kindOf(x) === k && x.name === nm && !x.archived && shown(x); })) { UI.cur.err = ['موجود بنفس الاسم']; return UI.render(); }
    e.name = nm; e.ownerId = D.eowner || undefined; e.note = (D.enote || '').trim() || undefined;
    if (k === 'thing') {
      e.etype = 'thing'; e.cat = D.ecat || 'other'; e.status = D.estatus === 'gone' ? 'gone' : undefined;
      e.model = (D.emodel || '').trim() || undefined; e.serial = (D.eserial || '').trim() || undefined;
      var w = Math.round(UI.pf(D.ewar)), l = UI.pf(D.elife), bp = UI.pf(D.ebuyp);
      e.warMonths = w > 0 ? w : undefined; e.life = l > 0 ? l : undefined; e.buyDate = D.ebuyd || undefined; e.buyPrice = bp > 0 ? bp : undefined;
    } else {
      var np = (D.eprov || '').trim();
      if ((e.provider || '') && np !== e.provider) { e.provHist = (e.provHist || []).concat([{ name: e.provider, until: UI.today() }]); }
      e.etype = 'service'; e.stype = D.estype || 'other'; e.provider = np || undefined; e.number = (D.enum || '').trim() || undefined;
      e.issued = D.eissued || undefined; e.deviceId = D.edev || undefined; e.startDate = D.estart || undefined; e.renewDate = D.erenew || undefined;
    }
    UI.save({ files: 1 }).then(function () { UI.D = {}; UI.toast('حُفظ'); UI.back(); });
  };
  UI.extra.entArchive = function (t) {
    var e = UI.entity(t.dataset.id); if (!e || !confirm('أرشفة «' + e.name + '»؟ تبقى عملياتها وتختفي من القوائم.')) return;
    e.archived = true; UI.save({ files: 1 }).then(function () { UI.D = {}; UI.toast('أُرشف'); UI.go('entities', {}); });
  };

  /* ---------- بطاقة الشخص ---------- */
  S.personCard = function (p) {
    var pp = person(p.id); if (!pp) return UI.page('شخص', '<div class="empty">غير موجود</div>');
    var l = visible().filter(function (e) { return e.ownerId === pp.id; }), th = l.filter(function (e) { return kindOf(e) !== 'service'; }), sv = l.filter(function (e) { return kindOf(e) === 'service'; }), yr = E.yearOf(UI.today());
    var sum = function (a) { return R2(a.reduce(function (t, e) { return t + (kindOf(e) === 'thing' ? cost(e) : total(entOps(e.id))); }, 0)); };
    var tot = R2(sum(th) + sum(sv)), ty = R2(l.reduce(function (t, e) { return t + total(entOps(e.id).filter(function (o) { return E.yearOf(o.date) === yr; })); }, 0));
    var h = '<div class="eh"><div class="nm">' + esc(pp.name) + '</div><div class="big">' + f2(tot) + '</div><div class="sm">إجمالي تكلفة أغراضه وخدماته · هذه السنة ' + f2(ty) + '</div></div>';
    h += grp('الأغراض ' + f0(sum(th)), th.map(row).join('')) + grp('الخدمات ' + f0(sum(sv)), sv.map(row).join(''));
    if (!l.length) h += '<div class="empty">لا أغراض ولا خدمات مرتبطة بهذا الشخص</div>';
    return UI.page(pp.name, h);
  };

  /* ---------- أنواع ما يُسأل عنه لكل بند ---------- */
  S.itemEnt = function (p) {
    var it = E.item(UI.st, p.id), on = UI.entTypesOf(it);
    var h = '<div style="font-size:13px;color:#5b6475;padding:4px 2px 10px">ما الذي يُسأل عنه عند إدخال «' + esc(it.name) + '» في الشاشة الأولى؟ السيارات لها إعدادها الخاص في بطاقة السيارة.</div>';
    h += ['thing', 'service'].map(function (k) { return '<button class="item" data-act="itemEntTog" data-id="' + it.id + '" data-t="' + k + '"><span>' + (k === 'thing' ? 'الأغراض' : 'الخدمات') + '</span><span class="pill" style="' + (on.indexOf(k) >= 0 ? 'background:#dff3e7;color:#1a6b43' : 'background:#eef1f6;color:#5b6475') + '">' + (on.indexOf(k) >= 0 ? 'يُسأل' : 'لا') + '</span></button>'; }).join('');
    return UI.page('أغراض وخدمات ' + it.name, h);
  };
  UI.extra.itemEntTog = function (t) {
    var it = E.item(UI.st, t.dataset.id), on = UI.entTypesOf(it).slice(), k = t.dataset.t, i = on.indexOf(k);
    if (i >= 0) on.splice(i, 1); else on.push(k);
    it.entTypes = on; UI.save({ items: 1 }).then(function () { UI.render(); });
  };

  /* ---------- التذكيرات ---------- */
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), dis = (UI.st.settings.dismissed || {});
    visible().forEach(function (e) {
      var k = kindOf(e);
      if (k === 'thing' && e.status !== 'gone') { var w = warranty(e), key = 'war' + e.id + (w ? w.end : ''); if (w && w.days >= 0 && w.days <= 14 && !dis[key]) out.push({ key: key, text: 'ينتهي ضمان ' + e.name + (w.days === 0 ? ' اليوم' : ' بعد ' + ar(w.days) + ' يوماً'), go: 'entity', p: { id: e.id } }); }
      if (k === 'service' && e.renewDate) { var d = dd(e.renewDate, UI.today()), key2 = 'ren' + e.id + e.renewDate; if (d >= 0 && d <= 14 && !dis[key2]) out.push({ key: key2, text: 'تجديد ' + e.name + (d === 0 ? ' اليوم' : ' بعد ' + ar(d) + ' يوماً'), go: 'entity', p: { id: e.id } }); }
    });
    return out;
  };
})();
