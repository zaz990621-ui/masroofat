/* المعرّفات والتقارير (المرحلة L)
   - المعرّف: جهاز، خط جوال، اشتراك، رحلة… يُحفظ في مجموعة files بنوع kind:'entity' (يدخل في النسخ والاستعادة دون تغيير في التخزين).
   - السيارات تبقى في إعداداتها والأشخاص في قائمتهم، وتُعرض كلها معاً في شاشة «معرّفاتي» دون ترحيل بيانات.
   - العملية تحمل entityId (مثل carId). الأسطر قد تحمل ktype: part / labor / acc.
   - التقارير: تجميع حسب بُعد وفترة من العمليات الحالية (الأرشيف القديم خارجها). */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var ET = { device: 'جهاز', line: 'خط جوال', subscription: 'اشتراك', trip: 'رحلة', other: 'أخرى' };
  var ETS = { device: 'الأجهزة', line: 'الخطوط', subscription: 'الاشتراكات', trip: 'الرحلات', other: 'أخرى' };
  var KT = { part: 'قطعة', labor: 'شغل يد', acc: 'ملحقات' };
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  UI.ET = ET; UI.KT = KT;

  UI.entities = function () { return (UI.st.files || []).filter(function (f) { return f.kind === 'entity'; }); };
  UI.entity = function (id) { return UI.entities().filter(function (e) { return e.id === id; })[0]; };
  UI.entName = function (id) { var e = UI.entity(id); return e ? e.name : ''; };
  /* أنواع المعرّفات المعروضة عند إدخال بند: من إعداد البند، وإلا افتراضي بالاسم */
  UI.entTypesOf = function (it) {
    if (!it) return [];
    if (Array.isArray(it.entTypes)) return it.entTypes;
    var n = it.name || '', r = [];
    if (n.indexOf('فواتير') >= 0) r = ['line', 'subscription', 'device'];
    else if (n.indexOf('جوال') >= 0 || n.indexOf('صيانة') >= 0) r = ['device'];
    else if (n.indexOf('سفر') >= 0 || n.indexOf('رحلة') >= 0) r = ['trip'];
    else if (n.indexOf('اشتراك') >= 0) r = ['subscription'];
    return r;
  };
  UI.lineKindsOn = function (it) { return !!it && (UI.entTypesOf(it).indexOf('device') >= 0 || (UI.isCarItem && UI.isCarItem(it))); };
  UI.entRow = function (D, it) {
    var ts = UI.entTypesOf(it); if (!ts.length) return '';
    var l = UI.entities().filter(function (e) { return !e.archived && ts.indexOf(e.etype) >= 0; });
    var h = UI.rowSel('المعرّف', 'entityId', [{ v: '', t: 'بدون' }].concat(l.map(function (e) { return { v: e.id, t: e.name + ' · ' + ET[e.etype] }; })), D.entityId || '');
    h += '<div class="chips"><button class="chip" data-act="entNewFrom">＋ معرّف جديد</button></div>';
    return h;
  };
  function entOps(id) { return UI.st.ops.filter(function (o) { return !o.voided && o.entityId === id; }); }
  function net(o) {
    if (o.kind === 'expense') return o.documentOnly ? 0 : o.amount;
    if (o.kind === 'refund') return -o.amount;
    return 0;
  }
  function total(list) { return R2(list.reduce(function (t, o) { return t + net(o); }, 0)); }

  /* ---------- معرّفاتي ---------- */
  S.entities = function () {
    var s = UI.st, h = '', open = UI.entOpen || '';
    var sec = function (k, title, n, body) {
      var on = open === k;
      return '<button class="msec' + (on ? ' open' : '') + '" data-act="entSec" data-k="' + k + '"><span>' + title + '<span class="pill" style="background:#eef1f6;color:#5b6475">' + UI.ar(n) + '</span></span>' + UI.ic('chev', 18) + '</button><div class="mbody' + (on ? ' open' : '') + '">' + (on ? body : '') + '</div>';
    };
    var cars = UI.cars ? UI.cars() : [];
    h += sec('cars', 'السيارات', cars.length, cars.map(function (c) { return '<button class="item" data-go="cars"><span>' + esc(c.name) + '</span>' + UI.ic('chev', 18) + '</button>'; }).join('') || '<div class="empty" style="font-size:13px">لا سيارات</div>');
    Object.keys(ETS).forEach(function (k) {
      var l = UI.entities().filter(function (e) { return e.etype === k && !e.archived; });
      if (!l.length && k === 'other') return;
      h += sec(k, ETS[k], l.length, l.map(function (e) {
        var ops = entOps(e.id), yr = E.yearOf(UI.today());
        var ty = total(ops.filter(function (o) { return E.yearOf(o.date) === yr; }));
        return '<button class="item" data-go="entity" data-p=\'{"id":"' + e.id + '"}\'><span>' + esc(e.name) + '<div class="s">' + (ops.length ? UI.ar(ops.length) + ' عملية · هذه السنة ' + f0(ty) : 'بلا عمليات') + '</div></span>' + UI.ic('chev', 18) + '</button>';
      }).join('') + '<button class="item" data-act="entNew" data-t="' + k + '"><span style="color:#1557b0">＋ ' + ET[k] + ' جديد</span></button>');
    });
    h += sec('people', 'الأشخاص', s.people.length, '<button class="item" data-go="people"><span>العائلة والموردون والأشخاص</span>' + UI.ic('chev', 18) + '</button>');
    h += sec('reports', 'التقارير', 0, '<button class="item" data-go="reports"><span>تقارير حسب المعرّف أو المورّد أو المنتج<div class="s">المجموع والعدد والمتوسط</div></span>' + UI.ic('chev', 18) + '</button>');
    return UI.page('معرّفاتي', h);
  };
  UI.extra.entSec = function (t) { UI.entOpen = UI.entOpen === t.dataset.k ? '' : t.dataset.k; UI.render(); };
  UI.extra.entNew = function (t) { UI.D = { entype: t.dataset.t || 'device', entname: '' }; UI.go('entityNew', {}); };
  UI.extra.entNewFrom = function () { var D = UI.D; D._ret = 1; D.entype = (UI.entTypesOf(E.item(UI.st, D.itemId))[0]) || 'device'; D.entname = ''; UI.go('entityNew', {}); };
  S.entityNew = function () {
    var D = UI.D, h = UI.err() + UI.rowSel('النوع', 'entype', Object.keys(ET).map(function (k) { return { v: k, t: ET[k] }; }), D.entype || 'device') + UI.rowText('الاسم', 'entname', D.entname || '', 'مثال: آيفون عزيز، خط STC، نتفلكس');
    return UI.page('معرّف جديد', h, '<button class="cta" data-act="entSave">حفظ</button>');
  };
  UI.extra.entSave = function () {
    var D = UI.D, nm = (D.entname || '').trim();
    if (!nm) { UI.cur.err = ['اكتب الاسم']; return UI.render(); }
    if (UI.entities().some(function (e) { return e.etype === D.entype && e.name === nm && !e.archived; })) { UI.cur.err = ['موجود بنفس الاسم']; return UI.render(); }
    var e = { id: E.newId('en'), kind: 'entity', etype: D.entype || 'device', name: nm, createdAt: new Date().toISOString() };
    UI.st.files = UI.st.files || []; UI.st.files.push(e);
    UI.save({ files: 1 }).then(function () { if (D._ret) { D.entityId = e.id; delete D._ret; } UI.toast('أُضيف'); UI.back(); });
  };
  S.entity = function (p) {
    var e = UI.entity(p.id); if (!e) return UI.page('معرّف', '<div class="empty">غير موجود</div>');
    var ops = entOps(e.id).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), yr = E.yearOf(UI.today());
    var h = '<div class="card" style="text-align:center"><div style="font-size:13px;color:#5b6475">' + ET[e.etype] + '</div><div style="font-size:34px;font-weight:300">' + f2(total(ops)) + '</div><div style="font-size:13px;color:#5b6475">الإجمالي · هذه السنة ' + f2(total(ops.filter(function (o) { return E.yearOf(o.date) === yr; }))) + ' · ' + UI.ar(ops.length) + ' عملية</div></div>';
    h += ops.slice(0, 30).map(function (o) { var it = E.item(UI.st, o.itemId); return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(it ? it.name : '') + (o.supplier ? ' · ' + esc(o.supplier) : '') + '<div class="s">' + UI.dateShort(o.date) + '</div></span><span class="amt">' + f2(net(o)) + '</span></button>'; }).join('') || '<div class="empty">لا عمليات بعد. اختره عند إدخال مصروف.</div>';
    h += '<div class="sect">إدارة</div><div class="row"><span class="l">الاسم</span><input class="inl" id="entname" value="' + esc(e.name) + '" style="width:60%;text-align:right"></div>';
    h += '<button class="item" data-act="entRename" data-id="' + e.id + '"><span style="color:#1557b0">حفظ الاسم</span></button><button class="item" data-act="entArchive" data-id="' + e.id + '"><span style="color:#a12626">أرشفة المعرّف</span></button>';
    return UI.page(e.name, h);
  };
  UI.extra.entRename = function (t) { var e = UI.entity(t.dataset.id), v = (UI.D.entname || '').trim(); if (!e || !v) return; e.name = v; UI.save({ files: 1 }).then(function () { UI.toast('حُفظ'); UI.render(); }); };
  UI.extra.entArchive = function (t) { var e = UI.entity(t.dataset.id); if (!e || !confirm('أرشفة «' + e.name + '»؟ تبقى عملياته وتختفي من القوائم.')) return; e.archived = true; UI.save({ files: 1 }).then(function () { UI.back(); }); };

  /* معرّفات البند: أي الأنواع تظهر عند إدخاله */
  S.itemEnt = function (p) {
    var it = E.item(UI.st, p.id), on = UI.entTypesOf(it);
    var h = '<div style="font-size:13px;color:#5b6475;padding:4px 2px 10px">اختر أنواع المعرّفات التي تُسأل عنها عند إدخال «' + esc(it.name) + '» في الشاشة الأولى. السيارات لها إعدادها الخاص.</div>';
    h += Object.keys(ET).map(function (k) { return '<button class="item" data-act="itemEntTog" data-id="' + it.id + '" data-t="' + k + '"><span>' + ET[k] + '</span><span class="pill" style="' + (on.indexOf(k) >= 0 ? 'background:#dff3e7;color:#1a6b43' : 'background:#eef0f4;color:#6b7385') + '">' + (on.indexOf(k) >= 0 ? 'مفعّل' : 'متوقف') + '</span></button>'; }).join('');
    return UI.page('معرّفات ' + it.name, h);
  };
  UI.extra.itemEntTog = function (t) {
    var it = E.item(UI.st, t.dataset.id), on = UI.entTypesOf(it).slice(), k = t.dataset.t, i = on.indexOf(k);
    if (i >= 0) on.splice(i, 1); else on.push(k);
    it.entTypes = on; UI.save({ items: 1 }).then(function () { UI.render(); });
  };

  /* ---------- التقارير ---------- */
  var DIMS = [['supplier', 'المورّد'], ['product', 'المنتج'], ['tag', 'الوسم'], ['entity', 'المعرّف'], ['item', 'البند'], ['ktype', 'نوع السطر']];
  var PERS = [['month', 'هذا الشهر'], ['m3', '3 أشهر'], ['year', 'هذه السنة'], ['all', 'الكل']];
  UI.RP = UI.RP || { dim: 'supplier', per: 'year' };
  function range(per) {
    var t = UI.today(), ym = E.monthOf(t);
    if (per === 'month') return [ym + '-01', ym + '-31'];
    if (per === 'm3') return [UI.shiftMonth(ym, -2) + '-01', ym + '-31'];
    if (per === 'year') return [t.slice(0, 4) + '-01-01', t.slice(0, 4) + '-12-31'];
    return ['0000-00-00', '9999-99-99'];
  }
  function tagName(it, id) { var g = it && (it.tags || []).filter(function (x) { return x.id === id; })[0]; return g ? g.name : ''; }
  /* يوزّع مبلغ العملية على سطورها: المسعّر بسعره، وغير المسعّر بالتساوي من الباقي */
  function lineShares(o) {
    var d = o.details || [], n = d.length; if (!n) return null;
    var priced = d.map(function (x) { return (x.price > 0) ? (x.qty > 0 ? x.qty : 1) * x.price : 0; }), sp = priced.reduce(function (a, b) { return a + b; }, 0);
    var un = priced.filter(function (v) { return !(v > 0); }).length, rest = Math.max(0, o.amount - sp);
    return d.map(function (x, i) { return { d: x, amt: priced[i] > 0 ? priced[i] : (un ? rest / un : 0) }; });
  }
  function contribs(o, src, dim, sign) {
    var it = E.item(UI.st, src.itemId), a = o.amount * sign, out = [];
    if (dim === 'supplier') return [{ key: (src.supplier || '').trim() || 'بدون مورّد', amt: a }];
    if (dim === 'item') return [{ key: it ? it.name : '؟', amt: a }];
    if (dim === 'entity') {
      var nm = src.entityId ? UI.entName(src.entityId) : '', c = src.carId && (UI.cars ? UI.cars() : []).filter(function (x) { return x.id === src.carId; })[0];
      return [{ key: nm || (c ? c.name : '') || 'بدون معرّف', amt: a }];
    }
    var sh = lineShares({ details: src.details, amount: o.amount });
    if (!sh) {
      if (dim === 'tag') {
        var ids = (src.tagIds || []); if (!ids.length) return [{ key: 'بدون وسم', amt: a }];
        return ids.map(function (id) { return { key: tagName(it, id) || 'بدون وسم', amt: a / ids.length }; });
      }
      return [{ key: dim === 'product' ? 'بدون تفصيل' : 'بدون نوع', amt: a }];
    }
    sh.forEach(function (x) {
      var k = dim === 'product' ? ((x.d.desc || '').trim() || 'بدون وصف') : dim === 'tag' ? ((x.d.tagId && tagName(it, x.d.tagId)) || 'بدون وسم') : (KT[x.d.ktype] || 'بدون نوع');
      out.push({ key: k, amt: x.amt * sign, ln: true, desc: (x.d.desc || '').trim(), q: x.d.qty, pr: x.d.price });
    });
    return out;
  }
  function compute(dim, per, onlyKey) {
    var r = range(per), g = {}, byId = {}; UI.st.ops.forEach(function (o) { byId[o.id] = o; });
    UI.st.ops.forEach(function (o) {
      if (o.voided || o.date < r[0] || o.date > r[1]) return;
      var src = o, sign = 1;
      if (o.kind === 'refund') { src = byId[o.originalOpId]; sign = -1; if (!src) return; }
      else if (o.kind !== 'expense' || o.documentOnly) return;
      if (src.documentOnly) return;
      contribs(o, src, dim, sign).forEach(function (c) {
        if (onlyKey != null && c.key !== onlyKey) return;
        var x = g[c.key] = g[c.key] || { key: c.key, total: 0, ops: [] };
        x.total += c.amt; x.ops.push({ o: o, amt: c.amt, ln: c.ln, desc: c.desc, q: c.q, pr: c.pr, src: src });
      });
    });
    return Object.keys(g).map(function (k) { var x = g[k], seen = {}; x.total = R2(x.total); x.ops.forEach(function (p) { seen[p.o.id] = 1; }); x.n = Object.keys(seen).length; x.lines = x.ops.filter(function (p) { return p.ln; }).length; return x; }).sort(function (a, b) { return b.total - a.total; });
  }
  UI.reportCompute = compute;
  S.reports = function () {
    var RP = UI.RP, gs = compute(RP.dim, RP.per), tot = R2(gs.reduce(function (t, x) { return t + x.total; }, 0)), mx = gs.length ? Math.max.apply(null, gs.map(function (x) { return Math.abs(x.total); })) || 1 : 1;
    var h = '<div class="chips" style="flex-wrap:nowrap;overflow-x:auto">' + DIMS.map(function (d) { return '<button class="chip' + (RP.dim === d[0] ? ' on' : '') + '" data-act="rpDim" data-v="' + d[0] + '">' + d[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="chips">' + PERS.map(function (d) { return '<button class="chip' + (RP.per === d[0] ? ' on' : '') + '" data-act="rpPer" data-v="' + d[0] + '">' + d[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="card" style="text-align:center"><div style="font-size:30px;font-weight:300">' + f2(tot) + '</div><div style="font-size:13px;color:#5b6475">' + UI.ar(gs.length) + ' مجموعة</div></div>';
    RP.keys = gs.map(function (x) { return x.key; });
    h += gs.map(function (x, i) {
      return '<button class="item rpi" data-act="rpOpen" data-i="' + i + '"><span>' + esc(x.key) + '<div class="s">' + UI.ar(x.n) + ' عملية' + (x.lines && x.lines !== x.n ? ' · ' + UI.ar(x.lines) + ' سطر' : '') + ' · المتوسط ' + f0(x.n ? x.total / x.n : 0) + '</div><div class="rpbar"><i style="width:' + Math.max(2, Math.round(Math.abs(x.total) / mx * 100)) + '%"></i></div></span><span class="amt">' + f2(x.total) + '</span></button>';
    }).join('') || '<div class="empty">لا عمليات في هذه الفترة</div>';
    if (RP.dim === 'product' || RP.dim === 'tag' || RP.dim === 'ktype') h += '<div style="font-size:12px;color:#8b94a5;margin:8px 0">السطر بلا سعر يأخذ حصة متساوية من باقي مبلغ العملية، فتكون الأرقام تقريبية حتى تُدخل الأسعار.</div>';
    h += '<div style="font-size:12px;color:#8b94a5;margin:4px 0">من عمليات التطبيق الحالية، والأرشيف القديم غير داخل هنا. المرتجعات تُطرح.</div>';
    return UI.page('تقارير', h);
  };
  UI.extra.rpDim = function (t) { UI.RP.dim = t.dataset.v; UI.render(); };
  UI.extra.rpPer = function (t) { UI.RP.per = t.dataset.v; UI.render(); };
  UI.extra.rpOpen = function (t) { UI.RP.open = (UI.RP.keys || [])[Number(t.dataset.i)]; UI.go('reportGroup', {}); };
  S.reportGroup = function () {
    var RP = UI.RP, key = RP.open, g = compute(RP.dim, RP.per, key)[0];
    if (!g) return UI.page(key || '', '<div class="empty">لا عمليات</div>');
    var all = compute(RP.dim, 'all', key)[0], months = {}, ym = E.monthOf(UI.today()), cols = [];
    for (var i = 11; i >= 0; i--) cols.push(UI.shiftMonth(ym, -i));
    all.ops.forEach(function (p) { var m = p.o.date.slice(0, 7); months[m] = (months[m] || 0) + p.amt; });
    var mx = Math.max.apply(null, cols.map(function (m) { return Math.abs(months[m] || 0); })) || 1;
    var h = '<div class="card" style="text-align:center"><div style="font-size:13px;color:#5b6475">' + esc(DIMS.filter(function (d) { return d[0] === RP.dim; })[0][1]) + '</div><div style="font-size:32px;font-weight:300">' + f2(g.total) + '</div><div style="font-size:13px;color:#5b6475">' + UI.ar(g.n) + ' عملية · المتوسط ' + f2(g.n ? g.total / g.n : 0) + '</div></div>';
    h += '<div class="sect">آخر 12 شهراً</div><div class="rpcols">' + cols.map(function (m) { var v = months[m] || 0; return '<div><i style="height:' + Math.max(v ? 4 : 0, Math.round(Math.abs(v) / mx * 70)) + 'px"></i><span>' + UI.ar(Number(m.slice(5))) + '</span></div>'; }).join('') + '</div>';
    /* كل عملية سطر عنوان (البند والمورّد والتاريخ ومجموع حصتها)، وتحتها أسطرها المحسوبة هنا بوصفها */
    var order = [], by = {};
    g.ops.forEach(function (p) { var id = p.o.id; if (!by[id]) { by[id] = { o: p.o, src: p.src, rows: [], tot: 0 }; order.push(id); } by[id].rows.push(p); by[id].tot += p.amt; });
    order.sort(function (x, y) { return by[x].o.date < by[y].o.date ? 1 : -1; });
    h += '<div class="sect">' + UI.ar(g.n) + ' عملية' + (g.lines && g.lines !== g.n ? '، ' + UI.ar(g.lines) + ' سطر' : '') + '</div>';
    h += order.slice(0, 60).map(function (id) {
      var r = by[id], o = r.o, it = E.item(UI.st, o.itemId), lineDim = r.rows[0].ln, ds = (r.src.details || []).map(function (d) { return (d.desc || '').trim(); }).filter(Boolean);
      var head = '<button class="item rph" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(it ? it.name : '') + (o.supplier || r.src.supplier ? ' · ' + esc(o.supplier || r.src.supplier) : '') + '<div class="s">' + UI.dateShort(o.date) + (lineDim ? '' : (ds.length ? ' · ' + esc(ds.join('، ')) : '')) + '</div></span><span class="amt">' + f2(R2(r.tot)) + '</span></button>';
      if (!lineDim) return head;
      return head + r.rows.map(function (p) { return '<div class="rpl"><span>' + esc(p.desc || 'بدون وصف') + (p.q > 1 || p.pr > 0 ? '<i>' + (p.q > 1 ? UI.ar(p.q) + '×' : '') + (p.pr > 0 ? f2(p.pr) : '') + '</i>' : '') + '</span><b>' + f2(R2(p.amt)) + '</b></div>'; }).join('');
    }).join('');
    return UI.page(key, h);
  };
})();
