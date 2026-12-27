/* التقارير وأنواع سطور الصيانة (المرحلة L). الأغراض والخدمات في things.js
   - المعرّف: جهاز، خط جوال، اشتراك، رحلة… يُحفظ في مجموعة files بنوع kind:'entity' (يدخل في النسخ والاستعادة دون تغيير في التخزين).
   - السيارات تبقى في إعداداتها والأشخاص في قائمتهم، وتُعرض كلها معاً في شاشة «معرّفاتي» دون ترحيل بيانات.
   - العملية تحمل entityId (مثل carId). الأسطر قد تحمل ktype: part / labor / acc.
   - التقارير: تجميع حسب بُعد وفترة من العمليات الحالية (الأرشيف القديم خارجها). */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var KT = { part: 'قطعة', labor: 'شغل يد', acc: 'ملحقات' };
  var R2 = function (n) { return Math.round(n * 100) / 100; };
  UI.KT = KT;

  /* ---------- التقارير ---------- */
  var DIMS = [['who', 'الأفراد'], ['supplier', 'المورّد'], ['product', 'المنتج'], ['tag', 'الوسم'], ['entity', 'الغرض أو الخدمة'], ['item', 'البند'], ['ktype', 'نوع السطر']];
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
    if (dim === 'who') {
      var m = UI.forShares(src), f = o.amount / src.amount * sign;
      return Object.keys(m).map(function (k) { return { key: k ? UI.personName(k) : 'بدون تحديد', amt: m[k] * f }; });
    }
    if (dim === 'supplier') return [{ key: (src.supplier || '').trim() || 'بدون مورّد', amt: a }];
    if (dim === 'item') return [{ key: it ? it.name : '؟', amt: a }];
    if (dim === 'entity') {
      var nm = src.entityId ? UI.entName(src.entityId) : '', c = src.carId && (UI.cars ? UI.cars() : []).filter(function (x) { return x.id === src.carId; })[0];
      return [{ key: nm || (c ? c.name : '') || 'بدون غرض أو خدمة', amt: a }];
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
  UI.reportCompute = compute; UI.lineShares = lineShares;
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
