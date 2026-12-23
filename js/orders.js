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

  /* ---- العرض: بطاقات مطوية، شريط تقدم مقسّم بعدد البنود، والبنود تظهر عند الفتح ---- */
  function dd(a, b) { return Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000); }
  function tone(o) { var z = items(o); if (isDone(o)) return 'done'; if (late(o)) return 'late'; if (z.some(function (x) { return x.st === 'x'; }) && !waiting(o).length) return 'refund'; return 'wait'; }
  function chip(o) {
    var t = tone(o), r = o.order, td = UI.today();
    if (t === 'done') return 'مكتملة';
    if (t === 'refund') return 'ينتظر استرداداً';
    if (r.expected && r.expected < td) return (function (n) { return n === 1 ? 'تأخرت يوماً' : n === 2 ? 'تأخرت يومين' : 'تأخرت ' + UI.ar(n) + (n <= 10 ? ' أيام' : ' يوماً'); })(dd(td, r.expected));
    if (r.expected) { var n = dd(r.expected, td); return n === 0 ? 'تصل اليوم' : n === 1 ? 'تصل غداً' : n === 2 ? 'تصل بعد يومين' : 'تصل بعد ' + UI.ar(n) + (n <= 10 ? ' أيام' : ' يوماً'); }
    return 'منذ ' + UI.ar(days(o)) + ' يوماً';
  }
  function seg(o) { return '<span class="odseg">' + items(o).map(function (x) { return '<i class="' + x.st + '"></i>'; }).join('') + '</span>'; }
  function line(o) {
    var z = items(o), n = z.length, ok = z.filter(function (x) { return x.st === 'a' || x.st === 'r'; }).length;
    return n === 1 ? (z[0].st === 'w' ? 'بانتظار الوصول' : z[0].st === 'a' ? 'وصل' : z[0].st === 'x' ? 'بانتظار الاسترداد' : 'استُرد') : 'حُسم ' + UI.ar(ok) + ' من ' + UI.ar(n);
  }
  function ib(act, o, i, label, cls) { return '<button class="odb ' + (cls || '') + '" data-act="' + act + '" data-id="' + o.id + '" data-i="' + i + '">' + label + '</button>'; }
  function rowOf(o, x) {
    var name = x.sh.desc || (E.item(UI.st, o.itemId) || {}).name || 'البند', st = x.st, tx, ac = '', more = '';
    if (st === 'w') { tx = 'بانتظار الوصول'; ac = ib('ordDo', o, x.i, 'وصل', 'p') + '<button class="odm" data-act="ordMore" data-id="' + o.id + '" data-i="' + x.i + '" aria-label="المزيد">⋯</button>'; if (UI.ordMore === o.id + ':' + x.i) more = '<div class="odmore">' + ib('ordCancel', o, x.i, 'ألغِ البند') + ib('ordReturn', o, x.i, 'استرجع') + '</div>'; }
    else if (st === 'a') { tx = 'وصل ' + UI.dateShort(x.it.d); ac = ib('ordUndo', o, x.i, 'تراجع', 'g'); }
    else if (st === 'x') { tx = (x.it.why === 'c' ? 'أُلغي' : 'استُرجع') + ' · ينتظر ' + f2(x.left); ac = ib('ordRefund', o, x.i, 'استرددت', 'p') + ib('ordUndo', o, x.i, 'تراجع', 'g'); }
    else { tx = (x.it.why === 'c' ? 'أُلغي' : 'استُرجع') + ' · استُرد ' + f2(x.it.owed); }
    return '<div class="odi ' + st + '"><span class="dot"></span><div class="odn"><div>' + esc(name) + (x.sh.q > 1 ? ' <small>× ' + UI.ar(x.sh.q) + '</small>' : '') + '</div><small>' + tx + '</small></div><div class="oda2">' + f2(x.sh.amt) + '</div><div class="odac">' + ac + '</div>' + more + '</div>';
  }
  function card(o, force) {
    var r = o.order, t = tone(o), op = force || UI.ordOpen === o.id, h = '';
    h += '<div class="od ' + t + (op ? ' open' : '') + '"><button class="odh" data-act="ordTog" data-id="' + o.id + '"><div class="odt"><b>' + (o.supplier ? esc(o.supplier) : title(o)) + '</b><span class="odchip">' + chip(o) + '</span></div>';
    h += '<div class="ods"><span>' + (o.supplier ? title(o).replace(/ · .*$/, '') + ' · ' : '') + line(o) + ' · ' + UI.dateShort(o.date) + '</span><span class="odm2">' + f2(o.amount) + '</span></div>' + seg(o) + '</button>';
    if (op) {
      h += '<div class="odbody">' + items(o).map(function (x) { return rowOf(o, x); }).join('');
      if (waiting(o).length > 1) h += '<button class="odall" data-act="ordAll" data-id="' + o.id + '" data-i="0">وصلت كلها</button>';
      h += '<button class="odlink" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'>تفاصيل العملية ' + UI.ic('chev', 16) + '</button></div>';
    }
    return h + '</div>';
  }
  S.orders = function () {
    var all = orders(), op = open(), dn = all.filter(isDone).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 10);
    var nItems = op.reduce(function (t, o) { return t + waiting(o).length; }, 0), nLate = op.filter(late).length;
    var h = '<div class="odsum"><div><b>' + UI.ar(op.length) + '</b><span>طلبية مفتوحة</span></div><div><b>' + UI.ar(nItems) + '</b><span>بند بانتظار الوصول</span></div><div class="' + (nLate ? 'bad' : '') + '"><b>' + UI.ar(nLate) + '</b><span>متأخرة</span></div></div>';
    var rank = { late: 0, refund: 1, wait: 2 }, srt = function (a, b) { var x = rank[tone(a)] - rank[tone(b)]; return x || ((a.order.expected || a.date) < (b.order.expected || b.date) ? -1 : 1); };
    op.sort(srt);
    h += op.length ? op.map(function (o) { return card(o); }).join('') : '<div class="empty">لا طلبيات مفتوحة. فعّل «طلبية بانتظار الوصول» من خيارات المصروف.</div>';
    if (dn.length) h += '<button class="msec' + (UI.ordDone ? ' open' : '') + '" data-act="ordDoneTog">المكتملة (' + UI.ar(dn.length) + ')' + UI.ic('chev', 18) + '</button>' + (UI.ordDone ? dn.map(function (o) { return card(o); }).join('') : '');
    return UI.page('طلبياتي', h + UI.err());
  };
  S.orderOne = function (p) {
    var o = E.op(UI.st, p.id); if (!o || !o.order) return UI.page('طلبية', '<div class="empty">غير موجود</div>');
    return UI.page('طلبية', card(o, 1) + UI.err());
  };
  UI.extra.ordTog = function (t) { UI.ordOpen = UI.ordOpen === t.dataset.id ? '' : t.dataset.id; UI.ordMore = ''; UI.render(); };
  UI.extra.ordMore = function (t) { var k = t.dataset.id + ':' + t.dataset.i; UI.ordMore = UI.ordMore === k ? '' : k; UI.render(); };
  UI.extra.ordDoneTog = function () { UI.ordDone = !UI.ordDone; UI.render(); };
  function act(t, fn, msg) { var o = E.op(UI.st, t.dataset.id), i = +t.dataset.i; norm(o); fn(o, o.order.items[i], i); stamp(o).then(function () { if (msg) UI.toast(msg); UI.render(); }); }
  UI.extra.ordDo = function (t) { act(t, function (o, it) { it.s = 'a'; it.d = UI.today(); UI.ordMore = ''; }, 'سُجّل الوصول'); };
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
