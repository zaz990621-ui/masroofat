/* الطلبيات أونلاين (المرحلة H، الميثاق 9)
   - الصرف يُسجَّل يوم الدفع كالمعتاد؛ الطلبية مجرد متابعة للوصول على العملية (حقل order) دون أي أثر محاسبي.
   - الحالات: waiting انتظار، partial وصل جزئياً، refund بانتظار الاسترداد، done مكتمل.
   - الاسترداد يمر على شاشة المرتجع القائمة (عملية refund على الأصل)، ويُغلق الطلبية تلقائياً عند بلوغ المسترد المبلغ المنتظر.
   - التذكير: طلبية مفتوحة مضى على دفعه 14 يوماً أو تجاوز تاريخه المتوقع. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var ST = { waiting: 'بانتظار الوصول', partial: 'وصل جزئياً', refund: 'بانتظار الاسترداد', done: 'مكتمل' };
  function refunded(o) { return E.riyal(UI.st.ops.filter(function (x) { return x.kind === 'refund' && !x.voided && x.originalOpId === o.id; }).reduce(function (t, x) { return t + E.cents(x.amount); }, 0)); }
  function eff(o) { var r = o.order; if (!r) return ''; if (r.state === 'refund' && refunded(o) + 0.004 >= r.owed) return 'done'; return r.state; }
  function days(o) { return Math.max(0, Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(o.date + 'T00:00:00Z')) / 86400000)); }
  function late(o) { var r = o.order, s = eff(o); return (s === 'waiting' || s === 'partial') && (days(o) >= 14 || (r.expected && r.expected < UI.today())); }
  function orders() { return UI.st.ops.filter(function (o) { return o.kind === 'expense' && !o.voided && o.order; }); }
  function open() { return orders().filter(function (o) { return eff(o) !== 'done'; }); }
  UI.orderOpenCount = function () { return open().length; };
  function stamp(o) { o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; return UI.save({ ops: [o] }); }
  function title(o) { var it = E.item(UI.st, o.itemId); return esc(it ? it.name : '') + (o.supplier ? ' · ' + esc(o.supplier) : ''); }

  /* ---- شاشة الطلبيات ---- */
  S.orders = function () {
    var op = open().sort(function (a, b) { return a.date < b.date ? -1 : 1; }), dn = orders().filter(function (o) { return eff(o) === 'done'; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 20);
    var row = function (o) {
      var s = eff(o), l = late(o);
      return '<button class="item" data-go="orderOne" data-p=\'{"id":"' + o.id + '"}\'><span>' + title(o) + (l ? ' <span class="pill" style="background:#fde7e7;color:#a12626">متأخر</span>' : '') + '<div class="s">' + ST[s] + ' · دُفع ' + UI.dateShort(o.date) + (s !== 'done' ? ' · منذ ' + UI.ar(days(o)) + ' يوماً' : '') + (s === 'refund' ? ' · ينتظر ' + f2(o.order.owed - refunded(o)) : '') + '</div></span><span class="amt">' + f2(o.amount) + '</span></button>';
    };
    var h = '<div class="sect">مفتوحة ' + UI.ar(op.length) + '</div>' + (op.map(row).join('') || '<div class="empty">لا طلبيات مفتوحة. فعّل «طلبية بانتظار الوصول» من خيارات المصروف.</div>');
    if (dn.length) h += '<div class="sect">مكتملة</div>' + dn.map(row).join('');
    return UI.page('طلبياتي', h);
  };
  S.orderOne = function (p) {
    var o = E.op(UI.st, p.id); if (!o || !o.order) return UI.page('طلبية', '<div class="empty">غير موجود</div>');
    var r = o.order, s = eff(o), D = UI.D;
    var h = '<div class="card" style="text-align:center"><div style="font-size:15px">' + title(o) + '</div><div style="font-size:32px;font-weight:300">' + f2(o.amount) + '</div><div style="font-size:13px;color:#5b6475">دُفع ' + UI.dateShort(o.date) + ' · ' + ST[s] + (s !== 'done' ? ' · منذ ' + UI.ar(days(o)) + ' يوماً' : '') + '</div></div>';
    if (r.expected) h += '<div class="row"><span class="l">الوصول المتوقع</span><span class="v">' + UI.dateShort(r.expected) + '</span></div>';
    (r.arr || []).forEach(function (d, i) { h += '<div class="row"><span class="l">وصلت دفعة ' + UI.ar(i + 1) + '</span><span class="v">' + UI.dateShort(d) + '</span></div>'; });
    if (r.owed) h += '<div class="row"><span class="l">ناقص أو مرجع</span><span class="v">' + f2(r.owed) + (s === 'refund' ? ' · المسترد ' + f2(refunded(o)) : ' · استُرد ' + f2(refunded(o))) + '</span></div>';
    var btn = function (act, label, cls) { return '<button class="cta ' + (cls || '') + '" data-act="' + act + '" data-id="' + o.id + '">' + label + '</button>'; };
    var foot = '';
    if (s === 'waiting' || s === 'partial') foot += btn('ordArrive', 'وصل') + btn('ordPartial', 'وصل جزئياً', 'sec') + (s === 'partial' ? btn('ordDone', 'اكتملت', 'sec') : '');
    if (s === 'waiting' || s === 'partial') foot += btn('ordShort', 'ناقص أو مرجع', 'sec');
    if (s === 'refund') foot += btn('ordRefund', 'استرددت') + btn('ordShort', 'تعديل المبلغ المنتظر', 'sec');
    if (s === 'done' && r.state !== 'done') foot += btn('ordDone', 'أغلق الطلبية', 'sec');
    foot += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>تفاصيل العملية</span>' + UI.ic('chev', 18) + '</button>';
    return UI.page('طلبية', h + UI.err(), foot);
  };
  UI.extra.ordArrive = function (t) { var o = E.op(UI.st, t.dataset.id); o.order.arr = (o.order.arr || []).concat([UI.today()]); o.order.state = 'done'; stamp(o).then(function () { UI.toast('سُجّل الوصول'); UI.render(); }); };
  UI.extra.ordPartial = function (t) { var o = E.op(UI.st, t.dataset.id); o.order.arr = (o.order.arr || []).concat([UI.today()]); o.order.state = 'partial'; stamp(o).then(function () { UI.toast('سُجّل وصول جزئي'); UI.render(); }); };
  UI.extra.ordDone = function (t) { var o = E.op(UI.st, t.dataset.id); o.order.state = 'done'; stamp(o).then(function () { UI.toast('اكتملت الطلبية'); UI.render(); }); };
  UI.extra.ordShort = function (t) {
    var o = E.op(UI.st, t.dataset.id), v = prompt('المبلغ الناقص أو المرجع المنتظر استرداده', String(o.order.owed || '')); if (v == null) return;
    var n = UI.pf(v), max = E.riyal(E.refundable(UI.st, o)) + refunded(o) * 0;
    if (!(n > 0)) { UI.toast('اكتب مبلغاً صحيحاً'); return; }
    if (n > o.amount + 0.004) { UI.toast('المبلغ أكبر من العملية'); return; }
    o.order.owed = n; o.order.state = 'refund'; stamp(o).then(function () { UI.render(); });
  };
  UI.extra.ordRefund = function (t) {
    var o = E.op(UI.st, t.dataset.id), left = Math.max(0, o.order.owed - refunded(o)), can = E.riyal(E.refundable(UI.st, o));
    UI.D = { refundFor: o.id, ramount: String(Math.min(left, can) || ''), rdate: UI.today() < o.date ? o.date : UI.today(), raccount: o.accountId };
    UI.go('refundForm', { id: o.id });
  };

  /* ---- في المصروف: مفتاح في خيارات ص2 ---- */
  UI.orderOpts = function (D) {
    var h = UI.rowTog('طلبية بانتظار الوصول', 'orderOn', D.orderOn, 'يظهر في «طلبياتي» حتى يصل أو يُسترد');
    if (D.orderOn) h += UI.rowDate('الوصول المتوقع (اختياري)', 'orderExp', D.orderExp || '');
    return h;
  };
  UI.orderInput = function (D) { return D.orderOn && !D.onCredit && !D.documentOnly ? { state: 'waiting', expected: D.orderExp || '', arr: [], owed: 0 } : null; };

  /* ---- تفاصيل العملية ---- */
  UI.orderRow = function (o) {
    if (!o.order) return '';
    var s = eff(o);
    return '<button class="item" data-go="orderOne" data-p=\'{"id":"' + o.id + '"}\'><span>الطلبية<div class="s">' + ST[s] + '</div></span>' + UI.ic('chev', 18) + '</button>';
  };

  /* ---- التذكير ---- */
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), dis = UI.st.settings.dismissed || {};
    open().filter(late).forEach(function (o) { var k = 'order' + o.id; if (!dis[k]) out.push({ key: k, text: 'طلبية متأخرة: ' + (E.item(UI.st, o.itemId) || {}).name + (o.supplier ? ' · ' + o.supplier : '') + ' (منذ ' + UI.ar(days(o)) + ' يوماً)', go: 'orderOne', p: { id: o.id } }); });
    return out;
  };
})();
