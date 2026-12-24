/* I: بطاقة العملات (الميثاق 4 · 3.7). معزولة: لا يظهر شيء ولا يتغير شيء ما لم تُفعَّل من «محافظ العملات». */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  var on = function () { return !!(UI.st && UI.st.settings && UI.st.settings.fx); };
  var isCur = function (a) { return !!(a && a.cur && a.cur !== 'SAR'); };
  var rate = function (x) { return (Math.round(x * 10000) / 10000).toFixed(4); };
  var u = function (x) { return String(Math.round(x * 10000) / 10000); };
  var fail = function (errs) { UI.cur.err = errs; UI.render(); };
  var numRow = function (label, id, val, ph, sub) { return '<div class="row"><label class="l" for="' + id + '">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</label><input class="inl" id="' + id + '" inputmode="decimal" value="' + esc(val == null ? '' : val) + '" placeholder="' + (ph || '') + '"></div>'; };
  var wallets = function () { return UI.st.accounts.filter(function (a) { return isCur(a) && !a.archived; }); };

  /* القوائم العامة (تحويل، دخل...) لا تعرض حسابات العملات؛ تظهر فقط في «دفعت بـ» */
  var baseOpts = UI.accOpts;
  UI.accOpts = function (pots, payOnly) {
    var l = baseOpts.apply(this, arguments);
    if (payOnly) return l;
    return l.filter(function (x) { return !isCur(E.account(UI.st, x.v)); });
  };

  /* إدخال المصروف بعملة الحساب */
  var baseBuild = UI.buildExpense;
  UI.buildExpense = function () {
    var input = baseBuild.apply(this, arguments);
    if (!on() || !input || !isCur(E.account(UI.st, input.accountId))) return input;
    var units = input.amount; input.fx = units; input.cur = E.account(UI.st, input.accountId).cur;
    input.amount = E.fxToSar(UI.st, input.accountId, units) || 0;
    return input;
  };
  UI.fxLine = function () {
    var el = document.getElementById('fxline'); if (!el) return;
    var D = UI.D, a = E.account(UI.st, D.accountId), ad = document.getElementById('amtdisp'); if (ad) ad.classList.toggle('sr', !(on() && isCur(a))); if (!on() || !isCur(a)) { el.innerHTML = ''; return; }
    var v = UI.pf(D.amountStr) || 0, st = E.fxState(UI.st, a.id), sar = v > 0 ? E.fxToSar(UI.st, a.id, v) : 0;
    el.innerHTML = '<b>' + esc(a.cur) + '</b> · ' + (v > st.units + 0.00005 ? '<span style="color:#c0392b">أكبر من رصيد المحفظة (' + u(st.units) + ')</span>' : (v > 0 ? '≈ ' + f2(sar) + ' ر.س بمتوسط ' + rate(st.avg) : 'متاح ' + u(st.units) + ' ' + esc(a.cur) + ' · متوسط ' + rate(st.avg)));
  };
  var baseAmount = S.amount;
  S.amount = function () {
    var h = baseAmount.apply(this, arguments); if (!on() || typeof h !== 'string') return h;
    var i = h.indexOf('<div class="g2">'); if (i < 0) return h;
    setTimeout(UI.fxLine, 0);
    return h.slice(0, i) + '<div class="fxl" id="fxline"></div>' + h.slice(i);
  };

  /* سجل العملية: المبلغ بالعملة */

  /* ---- شاشة المحافظ ---- */
  S.fxHome = function () {
    if (!on()) return UI.page('محافظ العملات',
      '<div class="card"><b>بطاقة العملات</b><div style="font-size:14px;line-height:1.7;margin-top:6px">محافظ بعملات غير الريال (يورو، دولار، حساب ايتونز...). الشحن يكون من الاحتياط بإدخال رقمين: ما وصل بالعملة وما خُصم بالريال. الشراء يُسجَّل بالعملة ويُحوَّل للريال بمتوسط تكلفة الشحنات. لا يتغير أي شيء في بقية التطبيق قبل التفعيل.</div></div>',
      '<button class="cta" data-act="fxOn">تفعيل محافظ العملات</button>');
    var s = UI.st, h = UI.err(), l = wallets();
    if (!l.length) h += '<div class="empty">لا توجد محافظ بعد. أضف محفظة ثم اشحنها.</div>';
    h += l.map(function (a) {
      var st = E.fxState(s, a.id);
      return '<button class="prow fxw" data-go="fxWallet" data-p=\'{"id":"' + a.id + '"}\'><span>' + esc(a.name) + '<small>' + esc(a.cur) + ' · متوسط ' + rate(st.avg) + (a.noTarget ? ' · خارج هدف الاحتياط' : '') + '</small></span><span class="amt">' + u(st.units) + ' ' + esc(a.cur) + '<small>≈ ' + f2(st.cost) + ' ر.س</small></span></button>';
    }).join('');
    return UI.page('محافظ العملات', h, '<button class="cta" data-go="fxNew">محفظة جديدة</button>');
  };
  S.fxNew = function () {
    var D = UI.D; if (D.fxcur == null) { D.fxcur = 'USD'; D.fxpay = true; D.fxnt = false; }
    var cur = ['USD', 'EUR', 'GBP', 'AED'].map(function (c) { return { v: c, t: c }; });
    return UI.page('محفظة جديدة', UI.err() + UI.rowText('الاسم', 'fxname', D.fxname || '', 'مثال: يورو سفر، ايتونز 1') + UI.rowSel('العملة', 'fxcur', cur, D.fxcur) +
      numRow('رصيد افتتاحي بالعملة', 'fxopen', D.fxopen, '0', 'اتركه فارغاً لمحفظة تبدأ من صفر') + numRow('تكلفته بالريال', 'fxcost', D.fxcost, '0.00', 'ما دفعته فعلاً لهذا الرصيد') +
      UI.rowTog('خارج هدف الاحتياط', 'fxnt', D.fxnt, 'للمتاجر وايتونز: رصيدها لا يُحسب من هدف الاحتياط') + UI.rowTog('مصدر دفع', 'fxpay', D.fxpay, 'يظهر في «دفعت بـ»'),
      '<button class="cta" data-act="fxSaveNew">حفظ</button>');
  };
  S.fxWallet = function (p) {
    var s = UI.st, a = E.byId(s.accounts, p.id); if (!a) return UI.page('المحفظة', '<div class="empty">غير موجودة</div>');
    var st = E.fxState(s, a.id), h = UI.err();
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>الرصيد</span><b>' + u(st.units) + ' ' + esc(a.cur) + '</b></div><div style="display:flex;justify-content:space-between;margin-top:6px"><span>تكلفته بالريال</span><b>' + f2(st.cost) + '</b></div><div style="display:flex;justify-content:space-between;margin-top:6px"><span>متوسط التكلفة</span><b dir="ltr">' + rate(st.avg) + '</b></div></div>';
    h += UI.rowText('الاسم', 'fxname', UI.D.fxname == null ? a.name : UI.D.fxname, '') + UI.rowTog('خارج هدف الاحتياط', 'fxnt', UI.D.fxnt == null ? !!a.noTarget : UI.D.fxnt, 'رصيدها لا يُحسب من هدف الاحتياط') + UI.rowTog('مصدر دفع', 'fxpay', UI.D.fxpay == null ? UI.isPay(a) : UI.D.fxpay);
    var ops = s.ops.filter(function (o) { return !o.voided && (o.accountId === a.id || o.fromAccountId === a.id || o.toAccountId === a.id); }).slice(-10).reverse();
    var kn = { transfer: 'شحن', expense: 'شراء', refund: 'استرجاع' };
    if (ops.length) h += '<div class="sect">آخر الحركات</div>' + ops.map(function (o) { return '<div class="row"><span class="l">' + UI.dateLong(o.date) + ' · ' + (kn[o.kind] || o.kind) + '</span><span class="v">' + (o.fx ? (o.kind === 'transfer' && o.fromAccountId === a.id ? '−' : o.kind === 'expense' ? '−' : '+') + u(o.fx) + ' ' + esc(a.cur) + ' · ' + f2(o.amount) + ' ر.س' : f2(o.amount)) + '</span></div>'; }).join('');
    return UI.page(esc(a.name), h, '<button class="cta" data-go="fxCharge" data-p=\'{"id":"' + a.id + '"}\'>شحن</button><button class="cta sec" data-act="fxWSave" data-id="' + a.id + '">حفظ الاسم والخيارات</button>');
  };
  S.fxCharge = function (p) {
    var s = UI.st, a = E.byId(s.accounts, p.id), D = UI.D; if (!a) return UI.page('شحن', '<div class="empty">غير موجودة</div>');
    if (D.fxfrom == null) { D.fxfrom = s.settings.mainAccount.reserve; D.fxdate = UI.today(); }
    var r = UI.pf(D.fxunits) > 0 && UI.pf(D.fxsar) > 0 ? UI.pf(D.fxsar) / UI.pf(D.fxunits) : 0;
    var h = UI.err() + '<div class="card"><b>' + esc(a.name) + '</b><div style="font-size:13px;color:#5b6475;margin-top:4px">الشحن من الاحتياط فقط، ويُثبَّت رصيده في وعاء الاحتياط.</div></div>';
    h += UI.rowSel('من حساب', 'fxfrom', UI.accOpts(['reserve']), D.fxfrom);
    h += numRow('ما وصل (' + esc(a.cur) + ')', 'fxunits', D.fxunits, '0.00') + numRow('ما خُصم (ر.س)', 'fxsar', D.fxsar, '0.00') + UI.rowDate('التاريخ', 'fxdate', D.fxdate) + UI.rowText('ملاحظة', 'fxnote', D.fxnote, 'اختياري');
    h += '<div class="impact" style="margin:14px 0 0"><b>سعر هذه الشحنة</b><div id="fxrate" dir="ltr" style="text-align:right">' + (r ? rate(r) : '—') + '</div><div>السعر الفعلي لوقت الشحن فقط؛ لا يُستعمل سعر السوق.</div></div>';
    return UI.page('شحن ' + esc(a.name), h, '<button class="cta" data-act="fxChargeSave" data-id="' + a.id + '">حفظ</button>');
  };
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'fxunits' && e.target.id !== 'fxsar') return;
    var a = UI.pf((document.getElementById('fxunits') || {}).value), b = UI.pf((document.getElementById('fxsar') || {}).value), el = document.getElementById('fxrate');
    if (el) el.textContent = a > 0 && b > 0 ? rate(b / a) : '—';
  });

  UI.extra.fxOn = function () { UI.st.settings.fx = true; UI.save({ settings: 1 }).then(function () { UI.toast('فُعّلت محافظ العملات'); UI.render(); }); };
  UI.extra.fxSaveNew = function () {
    var D = UI.D, n = (D.fxname || '').trim(), errs = [], s = UI.st;
    if (!n) errs.push('اكتب اسم المحفظة.'); if (s.accounts.some(function (x) { return x.name === n; })) errs.push('يوجد حساب بهذا الاسم.');
    var ou = UI.pf(D.fxopen), oc = UI.pf(D.fxcost); ou = isNaN(ou) ? 0 : ou; oc = isNaN(oc) ? 0 : oc;
    if (ou > 0 && !(oc > 0)) errs.push('اكتب تكلفة الرصيد الافتتاحي بالريال.');
    if (ou <= 0 && oc > 0) errs.push('اكتب الرصيد الافتتاحي بالعملة أو امسح التكلفة.');
    if (errs.length) return fail(errs);
    s.accounts.push({ id: E.newId('acc'), name: n, pot: 'reserve', cur: D.fxcur, openFx: ou, opening: oc, noTarget: !!D.fxnt, payment: !!D.fxpay });
    UI.save({ accounts: 1 }).then(function () { UI.toast('أُضيفت المحفظة'); UI.D = {}; UI.back(); });
  };
  UI.extra.fxWSave = function (t) {
    var a = E.byId(UI.st.accounts, t.dataset.id), D = UI.D, n = (D.fxname == null ? a.name : D.fxname).trim();
    if (!n) return fail(['اكتب الاسم.']);
    if (UI.st.accounts.some(function (x) { return x.id !== a.id && x.name === n; })) return fail(['يوجد حساب بهذا الاسم.']);
    a.name = n; if (D.fxnt != null) a.noTarget = !!D.fxnt; if (D.fxpay != null) a.payment = !!D.fxpay;
    UI.save({ accounts: 1 }).then(function () { UI.toast('تم الحفظ'); UI.D = {}; UI.back(); });
  };
  UI.extra.fxChargeSave = function (t) {
    var s = UI.st, D = UI.D, input = { kind: 'transfer', amount: UI.pf(D.fxsar), fx: UI.pf(D.fxunits), date: D.fxdate, fromAccountId: D.fxfrom, toAccountId: t.dataset.id, note: D.fxnote || undefined };
    if (!(input.fx > 0) || !(input.amount > 0)) return fail(['اكتب ما وصل بالعملة وما خُصم بالريال.']);
    var lw = UI.lowBalance(input.fromAccountId, input.amount); if (lw && !confirm(lw)) return;
    var r = E.create(s, input); if (!r.ok) return fail(r.errors);
    E.commit(s, r); UI.sortOps();
    UI.save({ ops: r.ops, transfers: 1 }).then(function () { UI.toast('تم الشحن'); UI.D = {}; UI.back(); });
  };

  /* الإعدادات والقائمة */
  var baseSettings = S.settings;
  S.settings = function () {
    var h = baseSettings.apply(this, arguments), mark = '<div class="sect">البيانات</div>';
    var row = '<button class="item" data-go="fxHome"><span>محافظ العملات<div class="s">' + (on() ? 'مفعّلة' : 'غير مفعّلة') + '</div></span>' + UI.ic('chev', 18) + '</button>';
    return typeof h === 'string' && h.indexOf(mark) > -1 ? h.replace(mark, row + mark) : h;
  };
  /* حساب الإيداع الوحيد خارج الهدف: ميزان الاحتياط في الحسابات */
  var baseEdit = S.accountEdit;
  S.accountEdit = function (p) {
    var h = baseEdit.apply(this, arguments); if (!on() || typeof h !== 'string') return h;
    var a = E.byId(UI.st.accounts, p.id); if (!a || isCur(a)) return h;
    var mark = '<div class="row"><span class="l">مصدر دفع', i = h.indexOf(mark); if (i < 0) return h;
    var row = '<div class="row"><span class="l">خارج هدف الاحتياط<small>لمحافظ المتاجر مثل أمازون وأبل</small></span><button class="mini ' + (a.noTarget ? '' : 'sec') + '" data-act="fxNoT" data-id="' + a.id + '">' + (a.noTarget ? '✓ نعم' : 'لا') + '</button></div>';
    return h.slice(0, i) + row + h.slice(i);
  };
  UI.extra.fxNoT = function (t) { var a = E.byId(UI.st.accounts, t.dataset.id); a.noTarget = !a.noTarget; UI.save({ accounts: 1 }); UI.render(); };
})();
