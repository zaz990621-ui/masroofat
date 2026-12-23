/* الطلبيات أونلاين (المرحلة H، الميثاق 9) — المتابعة لكل بند
   - الصرف يُسجَّل يوم الدفع كالمعتاد؛ الطلبية متابعة للوصول على العملية (حقل order) دون أي أثر محاسبي.
   - بنود الطلبية هي سطور تفاصيل العملية (أو بند واحد إن لم تكن لها سطور). لكل بند حالة:
     w بانتظار الوصول، a وصل (بتاريخه)، x بانتظار الاسترداد (إلغاء c أو استرجاع r بمبلغه).
   - الاسترداد يمر على شاشة المرتجع القائمة (عملية refund على الأصل). يُوزَّع المسترد على بنود الانتظار بترتيب تسجيلها
     فيُحسب البند «استُرد» دون تخزين، فيعود بإلغاء عملية المرتجع.
   - تُغلق الطلبية حين لا يبقى بند منتظر ولا استرداد معلّق.
   - التذكير: بند منتظر مضى على الدفع 14 يوماً أو تجاوز التاريخ المتوقع للطلبية. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  function refunded(o) { return E.riyal(UI.st.ops.filter(function (x) { return x.kind === 'refund' && !x.voided && x.originalOpId === o.id; }).reduce(function (t, x) { return t + E.cents(x.amount); }, 0)); }
  /* مبلغ كل بند: المسعّر بسعره، وغير المسعّر بالتساوي من الباقي */
  function shares(o) {
    var d = o.details || [], n = d.length;
    if (!n) return [{ desc: '', q: 0, amt: o.amount }];
    var pr = d.map(function (x) { return (x.price > 0) ? (x.qty > 0 ? x.qty : 1) * x.price : 0; }), sp = pr.reduce(function (a, b) { return a + b; }, 0);
    var un = pr.filter(function (v) { return !(v > 0); }).length, rest = Math.max(0, o.amount - sp);
    return d.map(function (x, i) { return { desc: (x.desc || '').trim(), q: x.qty > 0 ? x.qty : 0, amt: Math.round((pr[i] > 0 ? pr[i] : (un ? rest / un : 0)) * 100) / 100 }; });
  }
  /* يضمن أن لكل سطر بنداً في الطلبية (في الذاكرة؛ يُحفظ عند أول إجراء) */
  function norm(o) {
    var r = o.order; if (!r) return null;
    var n = Math.max(1, (o.details || []).length); r.items = r.items || [];
    while (r.items.length < n) r.items.push({ s: 'w' });
    return r;
  }
  /* حالة كل بند بعد توزيع المسترد: w وa وx بانتظار وr استُرد */
  function items(o) {
    var r = norm(o), sh = shares(o), pool = refunded(o);
    var xs = r.items.map(function (it, i) { return { it: it, i: i }; }).filter(function (z) { return z.it.s === 'x'; }).sort(function (a, b) { return (a.it.at || '') < (b.it.at || '') ? -1 : 1; }), cov = {};
    xs.forEach(function (z) { var need = z.it.owed || 0; if (pool + 0.004 >= need) { pool -= need; cov[z.i] = 1; } else cov[z.i] = 0; });
    var left = {}; xs.forEach(function (z) { if (!cov[z.i]) { left[z.i] = Math.max(0, Math.round(((z.it.owed || 0) - Math.max(0, pool)) * 100) / 100); pool = 0; } });
    return r.items.map(function (it, i) { return { i: i, it: it, sh: sh[i] || { desc: '', q: 0, amt: 0 }, st: it.s === 'x' && cov[i] ? 'r' : it.s, left: left[i] != null ? left[i] : 0 }; });
  }
  function days(o) { return Math.max(0, Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(o.date + 'T00:00:00Z')) / 86400000)); }
  function waiting(o) { return items(o).filter(function (z) { return z.st === 'w'; }); }
  function isDone(o) { return !items(o).some(function (z) { return z.st === 'w' || z.st === 'x'; }); }
  function late(o) { var r = o.order; return waiting(o).length > 0 && (days(o) >= 14 || (r.expected && r.expected < UI.today())); }
  function orders() { return UI.st.ops.filter(function (o) { return o.kind === 'expense' && !o.voided && o.order; }); }
  function open() { return orders().filter(function (o) { return !isDone(o); }); }
  UI.orderOpenCount = function () { return open().length; };
  function stamp(o) { o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; return UI.save({ ops: [o] }); }
  function title(o) { var it = E.item(UI.st, o.itemId); return esc(it ? it.name : '') + (o.supplier ? ' · ' + esc(o.supplier) : ''); }
  function sumLine(o) {
    var z = items(o), c = function (k) { return z.filter(function (x) { return x.st === k; }).length; }, p = [];
    if (c('w')) p.push(UI.ar(c('w')) + ' بانتظار'); if (c('a')) p.push(UI.ar(c('a')) + ' وصل'); if (c('x')) p.push(UI.ar(c('x')) + ' بانتظار الاسترداد'); if (c('r')) p.push(UI.ar(c('r')) + ' استُرد');
    return p.join(' · ');
  }

  /* ---- بطاقة طلبية ببنودها ---- */
  var B = 'style="border:1px solid #cfd6e4;background:#fff;border-radius:8px;padding:5px 10px;font-size:13px;margin-inline-start:6px"', BP = 'style="border:0;background:#2f6fed;color:#fff;border-radius:8px;padding:5px 12px;font-size:13px;margin-inline-start:6px"';
  function btn(act, o, i, label, prim) { return '<button ' + (prim ? BP : B) + ' data-act="' + act + '" data-id="' + o.id + '" data-i="' + i + '">' + label + '</button>'; }
  function card(o, link) {
    var r = o.order, z = items(o), l = late(o), h = '';
    h += '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px"><div><div style="font-size:15px">' + title(o) + (l ? ' <span class="pill" style="background:#fde7e7;color:#a12626">متأخر</span>' : '') + '</div>';
    h += '<div style="font-size:12px;color:#5b6475">دُفع ' + UI.dateShort(o.date) + (isDone(o) ? '' : ' · منذ ' + UI.ar(days(o)) + ' يوماً') + (r.expected ? ' · المتوقع ' + UI.dateShort(r.expected) : '') + '</div><div style="font-size:12px;color:#5b6475">' + sumLine(o) + '</div></div><div style="font-size:18px">' + f2(o.amount) + '</div></div>';
    z.forEach(function (x) {
      var name = x.sh.desc || (E.item(UI.st, o.itemId) || {}).name || 'البند', st = x.st, tx = '', ac = '';
      if (st === 'w') { tx = 'بانتظار الوصول'; ac = btn('ordDo', o, x.i, 'وصل', 1) + btn('ordCancel', o, x.i, 'ألغِ') + btn('ordReturn', o, x.i, 'استرجع'); }
      else if (st === 'a') { tx = 'وصل ' + UI.dateShort(x.it.d); ac = btn('ordUndo', o, x.i, 'تراجع'); }
      else if (st === 'x') { tx = (x.it.why === 'c' ? 'أُلغي' : 'استُرجع') + ' · ينتظر استرداد ' + f2(x.left); ac = btn('ordRefund', o, x.i, 'استرددت', 1) + btn('ordUndo', o, x.i, 'تراجع'); }
      else { tx = (x.it.why === 'c' ? 'أُلغي' : 'استُرجع') + ' · استُرد ' + f2(x.it.owed); }
      h += '<div style="border-top:1px solid #e6eaf2;margin-top:8px;padding-top:8px"><div style="display:flex;justify-content:space-between"><span>' + esc(name) + (x.sh.q > 1 ? ' × ' + UI.ar(x.sh.q) : '') + '</span><span style="color:#5b6475">' + f2(x.sh.amt) + '</span></div><div style="font-size:12px;color:#5b6475">' + tx + '</div>' + (ac ? '<div style="margin-top:6px;text-align:end">' + ac + '</div>' : '') + '</div>';
    });
    if (z.filter(function (x) { return x.st === 'w'; }).length > 1) h += '<div style="margin-top:10px;text-align:end">' + btn('ordAll', o, 0, 'وصلت كلها', 1) + '</div>';
    if (link) h += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>تفاصيل العملية</span>' + UI.ic('chev', 18) + '</button>';
    return h + '</div>';
  }
  S.orders = function () {
    var op = open().sort(function (a, b) { return a.date < b.date ? -1 : 1; }), dn = orders().filter(isDone).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 10);
    var h = '<div class="sect">مفتوحة ' + UI.ar(op.length) + '</div>' + (op.map(function (o) { return card(o, 1); }).join('') || '<div class="empty">لا طلبيات مفتوحة. فعّل «طلبية بانتظار الوصول» من خيارات المصروف.</div>');
    if (dn.length) h += '<div class="sect">مكتملة</div>' + dn.map(function (o) { return card(o, 1); }).join('');
    return UI.page('طلبياتي', h + UI.err());
  };
  S.orderOne = function (p) {
    var o = E.op(UI.st, p.id); if (!o || !o.order) return UI.page('طلبية', '<div class="empty">غير موجود</div>');
    return UI.page('طلبية', card(o, 1) + UI.err());
  };
  function act(t, fn, msg) { var o = E.op(UI.st, t.dataset.id), i = +t.dataset.i; norm(o); fn(o, o.order.items[i], i); stamp(o).then(function () { if (msg) UI.toast(msg); UI.render(); }); }
  UI.extra.ordDo = function (t) { act(t, function (o, it) { it.s = 'a'; it.d = UI.today(); }, 'سُجّل الوصول'); };
  UI.extra.ordAll = function (t) { act(t, function (o) { o.order.items.forEach(function (it) { if (it.s === 'w') { it.s = 'a'; it.d = UI.today(); } }); }, 'سُجّل وصول الكل'); };
  UI.extra.ordUndo = function (t) { act(t, function (o, it) { it.s = 'w'; delete it.d; delete it.owed; delete it.why; delete it.at; }, 'أُعيد إلى الانتظار'); };
  function back(t, why) {
    var o = E.op(UI.st, t.dataset.id), i = +t.dataset.i, sh = shares(o)[i] || { amt: o.amount };
    var v = prompt('المبلغ المنتظر استرداده', String(sh.amt)); if (v == null) return;
    var n = UI.pf(v); if (!(n > 0)) { UI.toast('اكتب مبلغاً صحيحاً'); return; }
    if (n > o.amount + 0.004) { UI.toast('المبلغ أكبر من العملية'); return; }
    act(t, function (o2, it) { it.s = 'x'; it.why = why; it.owed = Math.round(n * 100) / 100; it.at = new Date().toISOString(); });
  }
  UI.extra.ordCancel = function (t) { back(t, 'c'); };
  UI.extra.ordReturn = function (t) { back(t, 'r'); };
  UI.extra.ordRefund = function (t) {
    var o = E.op(UI.st, t.dataset.id), z = items(o)[+t.dataset.i], can = E.riyal(E.refundable(UI.st, o));
    UI.D = { refundFor: o.id, ramount: String(Math.min(z.left || z.it.owed, can) || ''), rdate: UI.today() < o.date ? o.date : UI.today(), raccount: o.accountId };
    UI.go('refundForm', { id: o.id });
  };

  /* ---- في المصروف: مفتاح في خيارات ص2 ---- */
  UI.orderOpts = function (D) {
    var h = UI.rowTog('طلبية بانتظار الوصول', 'orderOn', D.orderOn, 'يُتابع كل بند في «طلبياتي» حتى يصل أو يُسترد');
    if (D.orderOn) h += UI.rowDate('الوصول المتوقع (أبعد تاريخ، اختياري)', 'orderExp', D.orderExp || '');
    return h;
  };
  UI.orderInput = function (D) { return D.orderOn && !D.onCredit && !D.documentOnly ? { expected: D.orderExp || '', items: [] } : null; };

  /* ---- تفاصيل العملية ---- */
  UI.orderRow = function (o) {
    if (!o.order) return '';
    var s = isDone(o) ? 'مكتملة' : sumLine(o);
    return '<button class="item" data-go="orderOne" data-p=\'{"id":"' + o.id + '"}\'><span>الطلبية<div class="s">' + s + '</div></span>' + UI.ic('chev', 18) + '</button>';
  };

  /* ---- التذكير ---- */
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), dis = UI.st.settings.dismissed || {};
    open().filter(late).forEach(function (o) { var k = 'order' + o.id; if (!dis[k]) out.push({ key: k, text: 'طلبية متأخرة: ' + (E.item(UI.st, o.itemId) || {}).name + (o.supplier ? ' · ' + o.supplier : '') + ' (' + UI.ar(waiting(o).length) + ' بانتظار · منذ ' + UI.ar(days(o)) + ' يوماً)', go: 'orderOne', p: { id: o.id } }); });
    return out;
  };
})();
