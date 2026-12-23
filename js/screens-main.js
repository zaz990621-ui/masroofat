(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;

  /* ---------- الرئيسية ---------- */
  function lastLine() {
    var ls = UI.lastSaved; if (!ls || Date.now() - ls.at > 6000) return '';
    var o = UI.st.ops.filter(function (x) { return x.id === ls.id && !x.voided; })[0]; if (!o) return '';
    var it = E.item(UI.st, o.itemId);
    clearTimeout(UI._lastT); UI._lastT = setTimeout(function () { var e = document.querySelector('.lastop'); if (e) { e.style.opacity = 0; setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 600); } UI.lastSaved = null; }, Math.max(300, 6000 - (Date.now() - ls.at)));
    return '<div class="lastop">' + f0(o.amount) + ' · ' + UI.esc(it ? it.name : '') + '</div>';
  }
  S.main = function () {
    var s = UI.st, t = UI.today(), dn = E.dailyNumber(s, t), ym = E.monthOf(t), nb = UI.badgeCount(), ba = UI.backupAge();
    var h = '<div class="home' + (dn.ok && dn.number < 0 ? ' neg' : '') + '"><div class="hd"><button class="ibtn" data-go="menu" aria-label="القائمة">' + UI.ic('menu', 28) + '</button><div class="mt">' + UI.monthName(ym) +
      '<button class="bdot ' + ba.cls + '" data-go="backup" aria-label="النسخة الاحتياطية: ' + ba.text + '"></button></div>' +
      (nb ? '<button class="badge" data-go="pending" aria-label="' + nb + ' تحتاج إجراء"><b>' + UI.ar(nb) + '</b> إجراء</button>' : '<span style="width:48px"></span>') + '</div>';
    var due = UI.closeDue(); if (due) h += '<button class="chipb" data-go="closeMonth" style="margin-top:6px"><span class="dot r"></span>جرد ' + UI.monthName(due).split(' ')[0] + ' مستحق</button>';
    if (!dn.ok) {
      h += '<div class="num"><div style="font-size:18px">الرقم اليومي غير محدد</div><button class="mini" style="margin-top:14px;background:#fff;color:#1557b0" data-go="settingsMoney">حدّده الآن</button></div><div style="height:100px"></div>';
    } else {
      var pn = UI.lastNum, anim = pn != null && Math.abs(pn - dn.number) >= 0.005; UI.lastNum = dn.number;
      h += '<div class="num"><div style="font-size:18px">متاح اليوم</div><h1 class="sr" id="dnum" style="font-size:' + (f0(Math.max(Math.abs(dn.number), Math.abs(pn == null ? 0 : pn))).length <= 8 ? 66 : f0(Math.max(Math.abs(dn.number), Math.abs(pn == null ? 0 : pn))).length <= 10 ? 54 : 46) + 'px;white-space:nowrap"' + (anim ? ' data-from="' + pn + '" data-to="' + dn.number + '"' : '') + '>' + f0(anim ? pn : dn.number) + '</h1>' + lastLine() + '</div>';
      var cols = '', vals = [];
      [0, 1, 2].forEach(function (i) {
        var d = UI.addDays(t, i), v = dn.number + dn.rate * i;
        if (E.monthOf(d) !== ym) { var r2 = (s.settings.dailyRates || {})[E.monthOf(d)]; v = r2 ? dn.number + dn.rate * (dn.days - dn.day) + r2 * E.dayOf(d) : null; }
        vals.push({ d: d, v: v });
      });
      var mx = Math.max.apply(null, vals.map(function (x) { return x.v == null ? 0 : Math.abs(x.v); }).concat([1]));
      vals.forEach(function (x, i) {
        var label = i === 0 ? 'اليوم' : UI.dayName(x.d), v = x.v;
        if (v == null) { cols += '<div class="dcol"><div class="lb"><div>' + label + '</div><div>—</div></div></div>'; return; }
        var n = Math.abs(v) < 1 ? 0 : Math.max(1, Math.min(9, Math.ceil(8 * Math.abs(v) / mx))), blocks = new Array(n + 1).join('<i></i>');
        cols += '<div class="dcol"><div class="st' + (v < 0 ? ' neg' : '') + '">' + blocks + '</div><div class="lb' + (v < 0 ? ' up' : '') + '"><div>' + label + '</div><div>' + f0(v) + '</div></div></div>';
      });
      h += '<button class="days" data-go="history" aria-label="سجل المصروفات الشهرية">' + cols + '</button>';
    }
    h += '<div class="circles"><button class="circ" data-go="categories" aria-label="مصروف">' + UI.ic('minus', 36) + '</button><button class="circ o" data-go="plus" aria-label="مرتجع أو تحويل">' + UI.ic('plus', 36) + '</button></div></div>';
    return h;
  };

  S.menu = function () {
    var s = UI.st, nb = UI.badgeCount(), nd = E.debts(s).filter(function (d) { return d.outstanding > 0; }).length;
    var rows = [['pending', 'بانتظار إجراء', nb], ['transfers', 'التحويلات', E.pendingTransfers(UI.st).length], ['debts', 'الديون والسلف', nd], ['cars', 'السيارات', UI.carDue ? UI.carDue() : 0], ['accountsView', 'حساباتي', 0], ['jars', 'حصالاتي', 0], ['projects', 'مشاريعي', 0], ['closeMonth', 'إقفال الشهر', 0], ['history', 'السجل الكامل', 0], ['settings', 'الإعدادات', 0]];
    return UI.page('القائمة', rows.map(function (r) { return '<button class="item" data-go="' + r[0] + '"><span>' + r[1] + (r[2] ? ' <span class="pill" style="background:#fde7e7;color:#a12626">' + UI.ar(r[2]) + '</span>' : '') + '</span>' + UI.ic('chev', 18) + '</button>'; }).join('') +
      '<div class="empty" style="font-size:13px">قريباً: أغراضي، الملفات، الطلبات، الأرشيف، الأرقام السرية</div>');
  };

  S.plus = function () {
    var rows = [['refundList', 'مرتجع', 'استرداد مبلغ عملية سابقة'], ['transfer', 'تحويل', 'بين الحسابات، أو سلفة لشخص'], ['income', 'دخل آخر', 'مبلغ يدخل أحد الحسابات (ليس راتباً)']];
    return UI.page('إضافة', rows.map(function (r) { return '<button class="item" data-go="' + r[0] + '"><span>' + r[1] + '<div class="s">' + r[2] + '</div></span>' + UI.ic('chev', 18) + '</button>'; }).join(''));
  };

  /* ---------- اختيار البند ---------- */
  var PATHS = {
    'مقاضي': 'M4 9h16l-1.5 10h-13zM9 9l3-5 3 5', 'مطاعم': 'M7 3v18M4 3v5a3 3 0 006 0V3M17 3c-2 2-3 5-3 8h3v10', 'بنزين': 'M5 21V5a2 2 0 012-2h6a2 2 0 012 2v16M4 21h12M5 10h10M15 8l4 3v7a1.5 1.5 0 01-3 0v-4h-1',
    'تنقل': 'M5 5h14v12H5zM5 11h14M8 20v-3M16 20v-3M8 14h.01M16 14h.01', 'صيدلية': 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z', 'حلاق': 'M6 6a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM6 13a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM8 10l12 8M8 14L20 6',
    'صدقة': 'M12 20s-8-5-8-11a4.5 4.5 0 018-2.5A4.5 4.5 0 0120 9c0 6-8 11-8 11z', 'أخرى': 'M6 12h.01M12 12h.01M18 12h.01',
    house: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', car: 'M5 16l1.5-5h11L19 16M4 16h16v3H4zM7 19v1.5M17 19v1.5', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', plane: 'M3 13l18-8-6 15-3-6z',
    gift: 'M4 9h16v4H4zM6 13v7h12v-7M12 9v11M12 9c-3 0-4-4-1-4 2 0 1 4 1 4zM12 9c3 0 4-4 1-4-2 0-1 4-1 4z', shirt: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3c-1 2-5 2-6 0z',
    book: 'M5 4h10a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h10', people: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 8a2.5 2.5 0 110 5M18 15c2 .5 3 2 3 5',
    cart: 'M4 5h2l2 10h10l2-7H7M10 20h.01M17 20h.01', game: 'M4 9h16v8H4zM8 11v4M6 13h4M16 12h.01M18 14h.01', doc: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
    star: 'M12 4l2.5 5 5.5.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.5-.8z', wallet: 'M4 7h16v12H4zM4 7l2-3h12l2 3M15 13h.01'
  };
  var KW = [['سكن', 'house'], ['بيت', 'house'], ['ملابس', 'shirt'], ['سيار', 'car'], ['فواتير', 'bolt'], ['تموين', 'cart'], ['سفر', 'plane'], ['عائلة', 'people'], ['إخوة', 'people'], ['تعليم', 'book'], ['ترفيه', 'game'], ['ألعاب', 'game'], ['هوايات', 'game'], ['صحة', 'صيدلية'], ['مواسم', 'gift'], ['عطاء', 'صدقة'], ['رسوم', 'doc'], ['متفرقات', 'star'], ['شراء كبير', 'wallet']];
  UI.itemIcon = function (name, size) {
    var k = PATHS[name] ? name : null; if (!k) KW.some(function (w) { if (name.indexOf(w[0]) >= 0) { k = w[1]; return true; } });
    var d = PATHS[k] || PATHS[PATHS[k]] || PATHS.star; if (PATHS[k] === undefined && k) d = PATHS[k] || PATHS.star;
    return '<svg width="' + (size || 34) + '" height="' + (size || 34) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  };
  S.categories = function (p) {
    var s = UI.st, annual = p.annual;
    var items = s.items.filter(function (i) { return !i.archived && (annual ? i.pot === 'annual' : i.pot === 'monthly'); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var h = '<div class="grid">' + items.map(function (i) { return '<button class="cat' + (annual ? ' an' : '') + '" data-pick="' + i.id + '">' + UI.itemIcon(i.name) + '<span>' + esc(i.name) + '</span></button>'; }).join('') + '</div>';
    if (!annual) h += '<button class="item" data-go="categories" data-p=\'{"annual":1}\' style="margin-top:8px"><span>بنود سنوية</span>' + UI.ic('chev', 18) + '</button>';
    else {
      h += '<div class="sect">خارج الميزانيات · يُدفع من الاحتياط</div><button class="item" data-pick="big"><span>شراء كبير<div class="s">سيارة، جوال، أثاث</div></span>' + UI.ic('chev', 18) + '</button><div class="empty" style="font-size:13px;text-align:right;padding:6px 0">الاستثنائي ليس بنداً: هو مفتاح داخل أي بند سنوي، يُدفع من الاحتياط ولا يُحسب من ميزانية البند.</div>';
    }
    return UI.page(annual ? 'البنود السنوية' : 'وش صرفت؟', h);
  };

  function carRows(D, it) {
    var cs = UI.cars ? UI.cars() : []; if (!cs.length || !UI.isCarItem(it)) return '';
    return UI.rowSel('السيارة', 'carId', cs.map(function (c) { return { v: c.id, t: c.name }; }).concat([{ v: '', t: 'بدون سيارة' }]), D.carId === undefined ? UI.defCarId() : D.carId) + UI.rowText('العداد (كلم)', 'odo', D.odo, 'اختياري', '', 'numeric');
  }
  /* ---------- لوحة المبلغ ---------- */
  S.amount = function () {
    var D = UI.D, it = E.item(UI.st, D.itemId), amt = D.amountStr || '0.00';
    var h = '<div class="ico">' + UI.itemIcon(it.name, 34) + '</div><div class="qname">' + esc(it.name) + '</div><div class="bigamt sr" id="amtdisp">' + esc(amt) + '</div>' +
      UI.rowDate('التاريخ', 'date', D.date) + UI.rowSel('الدفع', 'accountId', UI.accOpts(null, true), D.accountId) + carRows(D, it) + UI.tagChips(it, D.tagIds) + UI.rowText('ملاحظة', 'note', D.note, 'اختياري');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'];
    return '<div class="page dbp qa' + UI.potCls(it) + '"><div class="top"><button class="ibtn" data-act="back">' + UI.ic('back', 26) + '</button></div><div class="body" style="flex:0">' + h + UI.err() + '</div><div style="flex:1"></div><div class="keys k4">' + keys.map(function (k) { return '<button data-key="' + k + '">' + k + '</button>'; }).join('') + '<button class="kdet" data-act="amountNext"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg><span>تفاصيل</span></button><button class="ksave" data-act="quickSave">' + UI.ic('check', 30) + '<span>حفظ</span></button></div></div>';
  };

  /* ---------- تفاصيل المصروف (شهري/سنوي/كبير) ---------- */
  function impactHtml(D, it) {
    var input = UI.buildExpense(); if (!input) return '';
    var pv = UI.preview(input); if (!pv) return '';
    var o = pv.r.ops[0], h = '';
    if (D.documentOnly) return '<div class="impact"><b>توثيق فقط</b><div>لا يمس أي وعاء ولا رقم اليوم.</div></div>';
    if (D.onCredit) h += '<div>دين على «' + esc(UI.personName(o.personId || (pv.r.ops[1] || {}).personId)) + '» · يُحجز ' + f2(o.amount) + ' ولا ينقص الرصيد حتى تسدد.</div>';
    var burden = E.burdenPot(UI.st, o);
    if (burden === 'monthly') h += '<div>يُخصم ' + f2(o.amount) + ' من المتاح اليوم</div><div dir="ltr" style="text-align:right">' + f0(pv.before.number) + ' ← ' + f0(pv.after.number) + '</div>';
    else if (burden === 'annual') {
      var ar = E.annualRemaining(UI.st, it.id, E.yearOf(o.date));
      h += '<div>بند سنوي' + (ar && ar.budget ? ' · المتبقي من «' + esc(it.name) + '» ' + f0(ar.remaining - o.amount) + ' بعد هذا المبلغ' : '') + '</div>';
    } else h += '<div>' + (D.isExceptional ? 'استثنائي: يُحسب على الاحتياط ولا يُحسب من ميزانية البند' : 'شراء كبير: من الاحتياط، خارج ميزانيات الشهر والسنة') + '</div>';
    pv.r.transfers.forEach(function (t) { h += '<div>تحويل معلّق ' + f2(t.amount) + ' من ' + esc(UI.accName(t.fromAccountId)) + ' إلى ' + esc(UI.accName(t.toAccountId)) + '</div>'; });
    if (pv.r.transfers.length && burden !== 'monthly' && E.potOfAccount(UI.st, o.accountId) === 'monthly' && pv.after.ok && pv.after.number !== pv.before.number) h += '<div>رقم اليوم ينخفض مؤقتاً حتى تضغط «تم»</div>';
    return '<div class="impact"><b>الأثر</b>' + h + '</div>';
  }
  UI.buildExpense = function () {
    var D = UI.D, amt = UI.pf(D.amountStr);
    var input = { kind: 'expense', amount: amt, date: D.date, itemId: D.itemId, accountId: D.accountId, note: D.note || undefined, isExceptional: !!D.isExceptional, onCredit: !!D.onCredit, documentOnly: !!D.documentOnly };
    if (D.paidMonthly && !D.isExceptional) input.paidMonthly = true;
    if (D.onCredit) { var nm = (D.supplier || '').trim(), pr = nm && UI.st.people.filter(function (x) { return x.name === nm; })[0]; if (pr) input.personId = pr.id; else if (nm) input.personId = '__pending'; }
    else if (D.supplier) input.supplier = D.supplier;
    if (D.jarId) input.jarId = D.jarId;
    var cs = UI.cars ? UI.cars() : [], cit = E.item(UI.st, D.itemId);
    if (cs.length && UI.isCarItem(cit)) { var cid = D.carId === undefined ? UI.defCarId() : D.carId; if (cid) { input.carId = cid; var od = UI.pf(D.odo); if (od > 0) input.odo = od; } }
    var det = [], n = D.nlines || 1;
    for (var i = 0; i < n; i++) { var d = (D['ld_' + i] || '').trim(), q = UI.pf(D['lq_' + i]), pr = UI.pf(D['lp_' + i]); if (d || pr > 0) det.push({ desc: d, qty: q > 0 ? q : 1, price: pr > 0 ? pr : 0, tagId: D['lt_' + i] || undefined }); }
    (D.qk || []).forEach(function (k) { if (!k.t) det.push({ desc: k.d, qty: 1, price: 0 }); });
    if (det.length) input.details = det;
    if ((D.tagIds || []).length) input.tagIds = D.tagIds.slice();
    return input;
  };
  /* موردون سابقون: اقتراح أثناء الكتابة، الأقرب للبند أولاً ثم الأكثر استعمالاً */
  UI.suppliers = function (it) {
    var m = {};
    UI.st.ops.forEach(function (o) {
      var n = (o.supplier || '').trim(); if (!n || o.voided) return;
      var r = m[n] = m[n] || { name: n, c: 0, ic: 0, last: '', lastItemOp: null };
      r.c++; if (o.date > r.last) r.last = o.date;
      if (it && o.itemId === it.id) { r.ic++; if (!r.lastItemOp || o.date > r.lastItemOp.date) r.lastItemOp = o; }
    });
    return Object.keys(m).map(function (k) { return m[k]; });
  };
  UI.supSugHtml = function (it, q) {
    q = (q || '').trim().toLowerCase(); if (!q) return '';
    var l = UI.suppliers(it).filter(function (r) { var n = r.name.toLowerCase(); return n !== q && (!q || n.indexOf(q) >= 0); });
    l.sort(function (a, b) {
      var as = q && a.name.toLowerCase().indexOf(q) === 0 ? 0 : 1, bs = q && b.name.toLowerCase().indexOf(q) === 0 ? 0 : 1;
      return as - bs || b.ic - a.ic || b.c - a.c || (a.last < b.last ? 1 : -1);
    });
    l = l.slice(0, 6); if (!l.length) return '';
    return '<div class="chips sug">' + l.map(function (r) { return '<button class="chip" data-act="pickSupplier" data-name="' + esc(r.name) + '">' + esc(r.name) + '</button>'; }).join('') + '</div>';
  };
  UI.extra = UI.extra || {};
  UI.extra.pickSupplier = function (t) {
    var D = UI.D, it = E.item(UI.st, D.itemId), r = it && UI.suppliers(it).filter(function (x) { return x.name === t.dataset.name; })[0];
    D.supplier = t.dataset.name;
    if (r && r.lastItemOp && !(D.tagIds || []).length) D.tagIds = (r.lastItemOp.tagIds || []).filter(function (id) { return (it.tags || []).some(function (x) { return x.id === id && !x.archived; }); });
    UI.render();
  };
  /* أصناف سريعة: اقتراح من أصناف سابقة لنفس البند ومن وسومه، بصف واحد لا يزاحم الشاشة */
  UI.lineDescs = function (it) {
    var m = {};
    UI.st.ops.forEach(function (o) {
      if (o.voided || o.itemId !== it.id) return;
      (o.details || []).forEach(function (d) { var n = (d.desc || '').trim(); if (n) { var r = m[n] = m[n] || { d: n, c: 0, last: '' }; r.c++; if (o.date > r.last) r.last = o.date; } });
    });
    return Object.keys(m).map(function (k) { return m[k]; });
  };
  UI.qkTagOf = function (it, name) { var n = (name || '').trim(); var t = (it.tags || []).filter(function (x) { return !x.archived && x.name === n; })[0]; return t ? t.id : ''; };
  UI.qkSugHtml = function (it, q) {
    var D = UI.D, used = {}; (D.qk || []).forEach(function (k) { used[k.d] = 1; });
    q = (q || '').trim().toLowerCase();
    var seen = {}, l = [];
    UI.lineDescs(it).sort(function (a, b) { return b.c - a.c || (a.last < b.last ? 1 : -1); }).forEach(function (r) { l.push({ d: r.d, t: UI.qkTagOf(it, r.d) }); });
    (it.tags || []).forEach(function (t) { if (!t.archived) l.push({ d: t.name, t: t.id }); });
    l = l.filter(function (r) { if (seen[r.d] || used[r.d]) return false; seen[r.d] = 1; return !q || r.d.toLowerCase().indexOf(q) >= 0; });
    if (q) l.sort(function (a, b) { return (a.d.toLowerCase().indexOf(q) === 0 ? 0 : 1) - (b.d.toLowerCase().indexOf(q) === 0 ? 0 : 1); });
    l = l.slice(0, q ? 12 : 6); if (!l.length) return '';
    return '<div class="chips sug">' + l.map(function (r) { return '<button class="chip" data-act="qkPick" data-d="' + esc(r.d) + '" data-t="' + (r.t || '') + '">' + esc(r.d) + '</button>'; }).join('') + '</div>';
  };
  UI.qkHtml = function (it) {
    var D = UI.D;
    if (!D.qkInit) { D.qk = D.qk || []; (D.tagIds || []).forEach(function (id) { var nm = UI.tagName(it.id, id); if (nm && !D.qk.some(function (k) { return k.t === id; })) D.qk.push({ d: nm, t: id }); }); D.qkInit = 1; }
    var toks = (D.qk || []).map(function (k, i) { return '<span class="tok">' + esc(k.d) + '<button data-act="qkDel" data-i="' + i + '" aria-label="حذف">×</button></span>'; }).join('');
    return '<div class="sect">الأصناف (اختياري)</div>' + (toks ? '<div class="toks">' + toks + '</div>' : '') +
      '<div class="qkin"><input id="qkt" placeholder="اكتب أول حرف أو اختر" autocomplete="off" enterkeyhint="done"><button class="qkadd" data-act="qkAdd" aria-label="إضافة">＋</button></div><div id="qksug">' + UI.qkSugHtml(it, D.qk_q) + '</div>';
  };
  UI.extra = UI.extra || {};
  function qkFocus() { var el = document.getElementById('qkt'); if (el) { try { el.focus(); } catch (e) {} } }
  function qkAddTok(name, tid) {
    var D = UI.D, it = E.item(UI.st, D.itemId), n = (name || '').trim(); if (!n || !it) return;
    D.qk = D.qk || []; if (D.qk.some(function (k) { return k.d === n; })) return;
    var t = tid || UI.qkTagOf(it, n); D.qk.push({ d: n, t: t || '' });
    if (t) { D.tagIds = D.tagIds || []; if (D.tagIds.indexOf(t) < 0) D.tagIds.push(t); }
    D.qk_q = ''; UI.render(); qkFocus();
  }
  UI.extra.qkPick = function (t) { qkAddTok(t.dataset.d, t.dataset.t); };
  UI.extra.qkAdd = function () { var el = document.getElementById('qkt'); qkAddTok(el ? el.value : '', ''); };
  UI.extra.qkDel = function (t) {
    var D = UI.D, k = (D.qk || [])[Number(t.dataset.i)]; if (!k) return;
    D.qk.splice(Number(t.dataset.i), 1);
    if (k.t && D.tagIds) D.tagIds = D.tagIds.filter(function (x) { return x !== k.t; });
    UI.render();
  };
  document.addEventListener('keydown', function (e) { if (e.target && e.target.id === 'qkt' && e.key === 'Enter') { e.preventDefault(); UI.extra.qkAdd(); } });
  function entry(kind) {
    var D = UI.D, it = E.item(UI.st, D.itemId), s = UI.st;
    var h = '<div class="hero2"><div class="ico">' + UI.itemIcon(it.name, 36) + '</div><div class="hn"><div class="bigamt sr">' + f2(UI.pf(D.amountStr) || 0) + '</div><div class="qname" style="margin:0;text-align:start">' + esc(it.name) + UI.potPill(it) + '</div></div></div>';
    h += '<div class="g2">' + (!D.onCredit && !D.documentOnly ? UI.rowSel('الدفع', 'accountId', UI.accOpts(null, true), D.accountId) : '') + UI.rowDate('التاريخ', 'date', D.date) + '</div>';
    h += carRows(D, it);
    if (kind === 'big') {
      var jr = E.jars(s).filter(function (i) { return i.complete && i.jar.kind !== 'project'; });
      if (jr.length) h += UI.rowSel('من حصالة؟', 'jarId', [{ v: '', t: 'بدون' }].concat(jr.map(function (i) { return { v: i.jar.id, t: i.jar.name + ' · ' + f0(i.balance) }; })), D.jarId || '', 'يظهر هذا السطر فقط إن وُجدت حصالة مكتملة');
    }
    var famItem = !D.onCredit && UI.FAMILY_ITEMS.indexOf(it.name) >= 0;
    if (famItem) {
      var fam = s.people.filter(function (p) { return p.isFamily; });
      h += '<div class="chips"><span class="l">المستلم</span>' + fam.map(function (p) { return '<button class="chip' + (D.supplier === p.name ? ' on' : '') + '" data-act="pickRecip" data-name="' + esc(p.name) + '">' + esc(p.name) + '</button>'; }).join('') + '<button class="chip" data-act="newRecip">＋ فرد جديد</button></div>';
    }
    h += UI.rowText(famItem ? 'المستلم' : 'المورّد' + (D.onCredit ? ' (الدائن)' : ''), 'supplier', D.supplier, D.onCredit ? 'اسم من أخذت منه' : famItem ? 'اختر من الأعلى أو اكتب الاسم' : 'اكتب أو اختر', 'peoplelist');
    h += '<div id="supsug">' + (D.onCredit || famItem ? '' : UI.supSugHtml(it, D.supplier)) + '</div>';
    h += '<datalist id="peoplelist">' + s.people.map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist>';
    var n = D.nlines || 1, sum = 0, anyNum = false; for (var z = 0; z < n; z++) if (UI.pf(D['lq_' + z]) > 0 || UI.pf(D['lp_' + z]) > 0 || (D['ld_' + z] || '').trim()) anyNum = true;
    h += UI.qkHtml(it);
    h += '<button class="item" data-act="toggleLines"><span>بكمية وسعر لكل سطر' + (anyNum ? ' <span class="pill" style="background:#e8f0fe;color:#1557b0">مُدخل</span>' : '') + '</span>' + UI.ic(D.showLines || anyNum ? 'prev' : 'chev', 18) + '</button>';
    var showL = D.showLines || anyNum;
    for (var i = 0; showL && i < n; i++) {
      var q = UI.pf(D['lq_' + i]), pr = UI.pf(D['lp_' + i]); if (pr > 0) sum += (q > 0 ? q : 1) * pr;
      h += '<div class="dl"><input id="ld_' + i + '" value="' + esc(D['ld_' + i] || '') + '" placeholder="الوصف" style="flex:3"><input id="lq_' + i + '" inputmode="decimal" value="' + esc(D['lq_' + i] || '') + '" placeholder="كمية" style="flex:1;direction:ltr"><input id="lp_' + i + '" inputmode="decimal" value="' + esc(D['lp_' + i] || '') + '" placeholder="سعر" style="flex:1.2;direction:ltr"></div>' + UI.lineTag(it, i, D);
    }
    if (showL) h += '<button class="del" data-act="addLine">＋ سطر</button>';
    var amt = UI.pf(D.amountStr) || 0; if (sum > 0) h += '<div style="font-size:13px;color:rgba(255,255,255,.85);margin:4px 0">مجموع السطور ' + f2(sum) + (amt - sum > 0.004 ? ' · بدون تفصيل ' + f2(amt - sum) : sum - amt > 0.004 ? ' · أكبر من المبلغ بـ ' + f2(sum - amt) : '') + '</div>';
    var pm26 = kind === 'annual' && D.date && D.date < '2027-01-01', act = [kind === 'annual' && D.isExceptional ? 'استثنائي' : '', pm26 && D.paidMonthly ? 'من الشهري' : '', D.onCredit ? 'لم أدفع بعد' : '', D.documentOnly ? 'توثيق فقط' : ''].filter(Boolean);
    h += '<button class="item" data-act="toggleOpts"><span>خيارات' + (act.length ? ' <span class="pill" style="background:#e8f0fe;color:#1557b0">' + act.join(' · ') + '</span>' : '') + '</span>' + UI.ic(D.showOpts ? 'prev' : 'chev', 18) + '</button>';
    if (D.showOpts || act.length) {
      if (kind === 'annual') h += UI.rowTog('استثنائي (من الاحتياط)', 'isExceptional', D.isExceptional);
      if (pm26) h += UI.rowTog('دُفع من الشهري بلا تعويض', 'paidMonthly', D.paidMonthly, '2026 فقط: لا يُحسب على السنوي ولا يظهر تحويل');
      h += UI.rowTog('لم أدفع حسابه بعد', 'onCredit', D.onCredit, 'الدائن هو حقل المورّد أعلاه');
      h += UI.rowTog('ليس من حساباتي (للتوثيق فقط)', 'documentOnly', D.documentOnly, 'لا يمس أي وعاء ولا رقم اليوم');
    }
    h += UI.rowText('ملاحظة', 'note', D.note, 'اختياري');
    if (UI.attEntryRow) h += UI.attEntryRow();
    var impact = impactHtml(D, it);
    return UI.page('', h, impact + UI.err() + '<button class="cta" data-act="saveExpense">حفظ</button>', null, ' dbp fx' + UI.potCls(it));
  }
  S.entry = function () { return entry('monthly'); };
  S.entryAnnual = function () { return entry('annual'); };
  S.entryBig = function () { return entry('big'); };
})();
