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
    if (on() && input && !isCur(E.account(UI.st, input.accountId))) { var oa = UI.pf(UI.D.origamt); if (oa > 0 && UI.D.origcur) { input.orig = { amt: oa, cur: UI.D.origcur }; } }
    if (!on() || !input || !isCur(E.account(UI.st, input.accountId))) return input;
    var units = input.amount; input.fx = units; input.cur = E.account(UI.st, input.accountId).cur;
    input.amount = E.fxToSar(UI.st, input.accountId, units) || 0;
    return input;
  };
  UI.fxLine = function () {
    var el = document.getElementById('fxline'); if (!el) return;
    var D = UI.D, a = E.account(UI.st, D.accountId), ad = document.getElementById('amtdisp'); if (ad) { var cs = on() && isCur(a); ad.classList.toggle('sr', !cs); ad.classList.toggle('cs', cs); if (cs) ad.dataset.s = sm(a.cur); } if (!on() || !isCur(a)) { el.innerHTML = ''; return; }
    var v = UI.pf(D.amountStr) || 0, st = E.fxState(UI.st, a.id), sar = v > 0 ? E.fxToSar(UI.st, a.id, v) : 0;
    el.innerHTML = '<b>' + esc(a.cur) + '</b> · ' + (v > st.units + 0.00005 ? '<span style="color:#c0392b">أكبر من رصيد المحفظة (' + u(st.units) + ')</span>' : (v > 0 ? 'يعادل ' + f2(sar) + ' ر.س · المتوسط ' + rate(st.avg) : 'المتاح ' + u(st.units) + ' · المتوسط ' + rate(st.avg)));
  };
  /* العملة الأجنبية لدفعة من حساب ريالي: سطر داخل «خيارات»، والمبلغ يظهر فقط إن اختيرت (توثيق فقط) */
  var origOn = function (D) { return on() && !D.editId && !D.documentOnly && !isCur(E.account(UI.st, D.accountId)); };
  var origRate = function (D) { var x = UI.pf(D.amountStr), y = UI.pf(D.origamt); return x > 0 && y > 0 ? 'السعر الفعلي ' + (x / y).toPrecision(4) + ' ر.س للوحدة (يشمل العمولة)' : ''; };
  UI.curOpts = function (D) {
    if (!origOn(D)) return '';
    var o = [{ v: '', t: 'ريال' }].concat(CURS.map(function (c) { return { v: c, t: sm(c) + ' ' + c }; }));
    var h = UI.rowSel('العملة', 'origcur', o, D.origcur || '');
    if (D.origcur) h += numRow('المبلغ بالعملة (' + sm(D.origcur) + ')', 'origamt', D.origamt, '0') + '<div class="origrate" id="origrate">' + origRate(D) + '</div>';
    return h;
  };
  UI.curPill = function (D) { return origOn(D) && D.origcur ? '<span dir="ltr">' + sm(D.origcur) + (UI.pf(D.origamt) > 0 ? ' ' + esc(String(D.origamt)) : '') + '</span>' : ''; };
  document.addEventListener('input', function (e) {
    var el = document.getElementById('origrate'); if (!el || e.target.id !== 'origamt') return;
    UI.D.origamt = e.target.value; el.textContent = origRate(UI.D);
  });
  S.entry = S.entryAnnual = S.entryBig = function () { return S.entryLines.apply(this, arguments); };
  var baseAmount = S.amount;
  S.amount = function () {
    var h = baseAmount.apply(this, arguments); if (!on() || typeof h !== 'string') return h;
    var i = h.indexOf('<div class="g2">'); if (i < 0) return h;
    setTimeout(UI.fxLine, 0);
    return h.slice(0, i) + '<div class="fxl" id="fxline"></div>' + h.slice(i);
  };

  /* سجل العملية: المبلغ بالعملة */

  /* ---- رموز العملات ---- */
  var SYM = { SAR: 'ر.س', USD: '$', EUR: '€', GBP: '£', JPY: '¥', AED: 'د.إ', KWD: 'د.ك', BHD: 'د.ب', EGP: 'ج.م', TRY: '₺', CNY: '元' };
  UI.curSym = function (c) { return SYM[c] || c || ''; };
  var CURS = ['USD', 'EUR', 'GBP', 'JPY', 'AED', 'KWD', 'BHD', 'EGP', 'TRY', 'CNY'];
  var sm = UI.curSym;
  var money = function (x, c) { return '<span dir="ltr">' + sm(c) + ' ' + u(x) + '</span>'; };

  /* ---- شاشة المحافظ: نظرة عامة فقط؛ الإنشاء من «حساب جديد» والتعديل والشحن من الحساب ---- */
  S.fxHome = function () {
    if (!on()) return UI.page('محافظ العملات',
      '<div class="card"><b>محافظ بعملات أخرى</b><div style="font-size:14px;line-height:1.7;margin-top:6px">عند التفعيل يظهر في «حساب جديد» خيار العملة (ريال أو دولار أو يورو...) وخيار «خارج هدف الاحتياط»، ويظهر زر «شحن» على حساب المحفظة. الشحن بعملة أخرى يطلب رقمين: ما وصل بالعملة وما خُصم بالريال. الشراء منها بعملتها ويُحوَّل للريال بمتوسط الشحنات. كما يظهر في «خيارات» سطر «العملة» عند الدفع بعملة أخرى من حساب ريالي. لا يتغير أي شيء قبل التفعيل.</div></div>',
      '<button class="cta" data-act="fxOn">تفعيل</button>');
    var s = UI.st, l = s.accounts.filter(function (a) { return !a.archived && (isCur(a) || a.noTarget); }), h = UI.err();
    if (!l.length) h += '<div class="empty">لا توجد محافظ بعد. أنشئ حساباً جديداً واختر عملته.</div>';
    var b = E.balances(s);
    h += l.map(function (a) {
      if (isCur(a)) { var st = E.fxState(s, a.id); return '<button class="prow fxw" data-go="accountEdit" data-p=\'{"id":"' + a.id + '"}\'><span>' + esc(a.name) + '<small>' + esc(a.cur) + ' · متوسط ' + rate(st.avg) + (a.noTarget ? ' · خارج هدف الاحتياط' : '') + '</small></span><span class="amt">' + money(st.units, a.cur) + '<small>≈ ' + f2(st.cost) + ' ر.س</small></span></button>'; }
      return '<button class="prow fxw" data-go="accountEdit" data-p=\'{"id":"' + a.id + '"}\'><span>' + esc(a.name) + '<small>ر.س · خارج هدف الاحتياط</small></span><span class="amt">' + f2(E.riyal(b[a.id] || 0)) + '</span></button>';
    }).join('');
    return UI.page('محافظ العملات', h, '<button class="cta" data-go="accountNew">حساب جديد</button>');
  };
  /* حساب جديد: العملة وخارج الهدف */
  var baseNew = S.accountNew;
  S.accountNew = function () {
    var h = baseNew.apply(this, arguments); if (!on() || typeof h !== 'string') return h;
    var D = UI.D; if (D.accur == null) { D.accur = 'SAR'; D.acnt = false; }
    var cur = [{ v: 'SAR', t: 'ريال' }].concat(CURS.map(function (c) { return { v: c, t: sm(c) + ' ' + c }; }));
    var x = UI.rowSel('العملة', 'accur', cur, D.accur) + UI.rowTog('خارج هدف الاحتياط', 'acnt', D.acnt, 'للمتاجر وأيتونز: رصيدها لا يُحسب من هدف الاحتياط');
    if (D.accur !== 'SAR') x += numRow('الرصيد الافتتاحي بالعملة', 'acopenfx', D.acopenfx, '0', 'اتركه فارغاً إن بدأت من صفر');
    var mark = '<div class="row" data-tog="acpay"', i = h.indexOf(mark); if (i < 0) return h;
    h = h.slice(0, i) + x + h.slice(i);
    if (D.accur !== 'SAR') h = h.replace(/الرصيد الافتتاحي(<\/label>)/, 'تكلفة الرصيد الافتتاحي بالريال$1');
    return h.replace('data-act="saveAccountNew"', 'data-act="fxSaveAcc"');
  };
  UI.extra.fxSaveAcc = function () {
    var D = UI.D, s = UI.st, n = (D.acname || '').trim(), errs = [], cur = D.accur || 'SAR';
    if (!n) errs.push('اكتب اسم الحساب.'); if (s.accounts.some(function (x) { return x.name === n; })) errs.push('يوجد حساب بهذا الاسم.');
    var oc = UI.pf(D.acopen), ou = UI.pf(D.acopenfx); oc = isNaN(oc) ? 0 : oc; ou = isNaN(ou) ? 0 : ou;
    if (cur !== 'SAR') { if (ou > 0 && !(oc > 0)) errs.push('اكتب تكلفة الرصيد الافتتاحي بالريال.'); if (ou <= 0 && oc > 0) errs.push('اكتب الرصيد الافتتاحي بالعملة أو امسح التكلفة.'); }
    if (errs.length) return fail(errs);
    var a = { id: E.newId('acc'), name: n, pot: D.acpot, payment: !!D.acpay, opening: oc };
    if (cur !== 'SAR') { a.cur = cur; a.openFx = ou; } if (D.acnt) a.noTarget = true;
    s.accounts.push(a);
    UI.save({ accounts: 1 }).then(function () { UI.toast('أُضيف'); UI.D = {}; UI.back(); });
  };
  S.fxCharge = function (p) {
    var s = UI.st, a = E.byId(s.accounts, p.id), D = UI.D; if (!a) return UI.page('شحن', '<div class="empty">غير موجود</div>');
    if (D.fxfrom == null) { D.fxfrom = s.settings.mainAccount.reserve; D.fxdate = UI.today(); }
    var cur = isCur(a), r = UI.pf(D.fxunits) > 0 && UI.pf(D.fxsar) > 0 ? UI.pf(D.fxsar) / UI.pf(D.fxunits) : 0;
    var h = UI.err() + '<div class="card"><b>' + esc(a.name) + '</b><div style="font-size:13px;color:#5b6475;margin-top:4px">الشحن تحويل من حساب إلى هذه المحفظة. الأصل أن يكون من الاحتياط، وتختار غيره عند الحاجة.</div></div>';
    h += UI.rowSel('من حساب', 'fxfrom', UI.accOpts(), D.fxfrom);
    if (cur) h += numRow('ما وصل (' + sm(a.cur) + ' ' + esc(a.cur) + ')', 'fxunits', D.fxunits, '0.00') + numRow('ما خُصم (ر.س)', 'fxsar', D.fxsar, '0.00');
    else h += numRow('المبلغ (ر.س)', 'fxsar', D.fxsar, '0.00');
    h += UI.rowDate('التاريخ', 'fxdate', D.fxdate) + UI.rowText('ملاحظة', 'fxnote', D.fxnote, 'اختياري');
    if (cur) h += '<div class="impact" style="margin:14px 0 0"><b>سعر هذه الشحنة</b><div id="fxrate" dir="ltr" style="text-align:right">' + (r ? rate(r) : '—') + '</div><div>السعر الفعلي لوقت الشحن فقط؛ لا يُستعمل سعر السوق.</div></div>';
    return UI.page('شحن ' + esc(a.name), h, '<button class="cta" data-act="fxChargeSave" data-id="' + a.id + '">حفظ</button>');
  };
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'fxunits' && e.target.id !== 'fxsar') return;
    var a = UI.pf((document.getElementById('fxunits') || {}).value), b = UI.pf((document.getElementById('fxsar') || {}).value), el = document.getElementById('fxrate');
    if (el) el.textContent = a > 0 && b > 0 ? rate(b / a) : '—';
  });

  UI.extra.fxOn = function () { UI.st.settings.fx = true; UI.save({ settings: 1 }).then(function () { UI.toast('فُعّلت محافظ العملات'); UI.render(); }); };
  UI.extra.fxChargeSave = function (t) {
    var s = UI.st, D = UI.D, cur = isCur(E.account(s, t.dataset.id)), input = { kind: 'transfer', amount: UI.pf(D.fxsar), date: D.fxdate, fromAccountId: D.fxfrom, toAccountId: t.dataset.id, note: D.fxnote || undefined };
    if (cur) input.fx = UI.pf(D.fxunits);
    if (!(input.amount > 0) || (cur && !(input.fx > 0))) return fail([cur ? 'اكتب ما وصل بالعملة وما خُصم بالريال.' : 'اكتب المبلغ.']);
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
  /* تعديل الحساب: بطاقة المحفظة وزر الشحن وخارج الهدف */
  var baseEdit = S.accountEdit;
  S.accountEdit = function (p) {
    var h = baseEdit.apply(this, arguments); if (!on() || typeof h !== 'string') return h;
    var s = UI.st, a = E.byId(s.accounts, p.id); if (!a) return h;
    var mark = '<div class="row"><span class="l">مصدر دفع', i = h.indexOf(mark); if (i < 0) return h;
    var row = '<div class="row"><span class="l">خارج هدف الاحتياط<small>للمتاجر وأيتونز مثل أمازون وأبل</small></span><button class="mini ' + (a.noTarget ? '' : 'sec') + '" data-act="fxNoT" data-id="' + a.id + '">' + (a.noTarget ? '✓ نعم' : 'لا') + '</button></div>';
    h = h.slice(0, i) + row + h.slice(i);
    var top = '';
    if (isCur(a)) {
      var st = E.fxState(s, a.id);
      top = '<div class="card"><div style="display:flex;justify-content:space-between"><span>الرصيد بالعملة</span><b>' + money(st.units, a.cur) + '</b></div><div style="display:flex;justify-content:space-between;margin-top:6px"><span>تكلفته بالريال</span><b>' + f2(st.cost) + '</b></div><div style="display:flex;justify-content:space-between;margin-top:6px"><span>متوسط التكلفة</span><b dir="ltr">' + rate(st.avg) + '</b></div></div>';
      var kn = { transfer: 'شحن', expense: 'شراء', refund: 'استرجاع' };
      var ops = s.ops.filter(function (o) { return !o.voided && (o.accountId === a.id || o.fromAccountId === a.id || o.toAccountId === a.id); }).slice(-5).reverse();
      if (ops.length) top += ops.map(function (o) { return '<div class="row"><span class="l">' + UI.dateLong(o.date) + ' · ' + (kn[o.kind] || o.kind) + '</span><span class="v">' + (o.fx ? money(o.fx, a.cur) + ' · ' : '') + f2(o.amount) + ' ر.س</span></div>'; }).join('');
    }
    if (isCur(a) || a.noTarget) top += '<button class="cta" style="margin:10px 0" data-go="fxCharge" data-p=\'{"id":"' + a.id + '"}\'>شحن</button>';
    return top ? h.replace('<div class="row">', top + '<div class="row">') : h;
  };
  UI.extra.fxNoT = function (t) { var a = E.byId(UI.st.accounts, t.dataset.id); a.noTarget = !a.noTarget; UI.save({ accounts: 1 }); UI.render(); };
})();
