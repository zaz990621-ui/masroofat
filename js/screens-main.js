(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;

  /* ---------- الرئيسية ---------- */
  S.main = function () {
    var s = UI.st, t = UI.today(), dn = E.dailyNumber(s, t), ym = E.monthOf(t), nb = UI.badgeCount(), ba = UI.backupAge();
    var h = '<div class="home"><div class="hd"><button class="ibtn" data-go="menu" aria-label="القائمة">' + UI.ic('menu', 28) + '</button><div style="font-size:16px">' + UI.monthName(ym) + '</div>' +
      (nb ? '<button class="badge" data-go="pending" aria-label="' + nb + ' تحتاج إجراء">' + UI.ic('warn', 18) + UI.ar(nb) + ' إجراء</button>' : '<span style="width:48px"></span>') + '</div>';
    h += '<button class="chipb" data-go="backup" aria-label="النسخة الاحتياطية"><span class="dot ' + ba.cls + '"></span>' + ba.text + '</button>';
    if (!dn.ok) {
      h += '<div class="num"><div style="font-size:18px">الرقم اليومي غير محدد</div><button class="mini" style="margin-top:14px;background:#fff;color:#1557b0" data-go="settingsMoney">حدّده الآن</button></div><div style="height:100px"></div>';
    } else {
      h += '<div class="num"><div style="font-size:18px">متاح اليوم</div><h1>' + f0(dn.number) + '</h1></div>';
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
    var rows = [['pending', 'بانتظار إجراء', nb], ['debts', 'الديون والسلف', nd], ['jars', 'حصالاتي', 0], ['closeMonth', 'إقفال الشهر', 0], ['history', 'السجل الكامل', 0], ['settings', 'الإعدادات', 0]];
    return UI.page('القائمة', rows.map(function (r) { return '<button class="item" data-go="' + r[0] + '"><span>' + r[1] + (r[2] ? ' <span class="pill" style="background:#fde7e7;color:#a12626">' + UI.ar(r[2]) + '</span>' : '') + '</span>' + UI.ic('chev', 18) + '</button>'; }).join('') +
      '<div class="empty" style="font-size:13px">قريباً: السيارات، أغراضي، الملفات، الطلبات، الأرشيف، الأرقام السرية</div>');
  };

  S.plus = function () {
    var rows = [['refundList', 'مرتجع', 'استرداد مبلغ عملية سابقة'], ['transfer', 'تحويل', 'بين الحسابات، أو سلفة لشخص'], ['income', 'دخل آخر', 'مبلغ يدخل أحد الحسابات (ليس راتباً)']];
    return UI.page('إضافة', rows.map(function (r) { return '<button class="item" data-go="' + r[0] + '"><span>' + r[1] + '<div class="s">' + r[2] + '</div></span>' + UI.ic('chev', 18) + '</button>'; }).join(''));
  };

  /* ---------- اختيار البند ---------- */
  var ICON = function (n) { return '<span class="ic">' + esc(n.trim().charAt(0)) + '</span>'; };
  S.categories = function (p) {
    var s = UI.st, annual = p.annual;
    var items = s.items.filter(function (i) { return !i.archived && (annual ? i.pot === 'annual' : i.pot === 'monthly'); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var h = '<div class="grid">' + items.map(function (i) { return '<button class="cat" data-pick="' + i.id + '">' + ICON(i.name) + '<span>' + esc(i.name) + '</span></button>'; }).join('') + '</div>';
    if (!annual) h += '<button class="item" data-go="categories" data-p=\'{"annual":1}\' style="margin-top:8px"><span>بنود سنوية</span>' + UI.ic('chev', 18) + '</button>';
    else {
      h += '<div class="sect">خارج الميزانيات · يُدفع من الاحتياط</div><button class="item" data-pick="big"><span>شراء كبير<div class="s">سيارة، جوال، أثاث</div></span>' + UI.ic('chev', 18) + '</button><div class="empty" style="font-size:13px;text-align:right;padding:6px 0">الاستثنائي ليس بنداً: هو مفتاح داخل أي بند سنوي، يُدفع من الاحتياط ولا يُحسب من ميزانية البند.</div>';
    }
    return UI.page(annual ? 'البنود السنوية' : 'وش صرفت؟', h);
  };

  /* ---------- لوحة المبلغ ---------- */
  S.amount = function () {
    var D = UI.D, it = E.item(UI.st, D.itemId), amt = D.amountStr || '0';
    var h = '<div class="amount" id="amtdisp">' + esc(amt) + '</div>' +
      UI.rowDate('التاريخ', 'date', D.date) + UI.rowSel('الدفع', 'accountId', UI.accOpts(), D.accountId) + UI.rowText('ملاحظة', 'note', D.note, 'اختياري');
    var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
    return '<div class="page"><div class="top"><button class="ibtn" data-act="back">' + UI.ic('back', 26) + '</button><h1>' + esc(it.name) + '</h1></div><div class="body" style="flex:0">' + h + UI.err() + '</div><div style="flex:1"></div><div class="keys">' + keys.map(function (k) { return '<button data-key="' + k + '">' + k + '</button>'; }).join('') + '</div><div class="foot"><button class="cta" data-act="amountNext">التالي</button></div></div>';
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
    var D = UI.D, amt = parseFloat(D.amountStr);
    var input = { kind: 'expense', amount: amt, date: D.date, itemId: D.itemId, accountId: D.accountId, note: D.note || undefined, isExceptional: !!D.isExceptional, onCredit: !!D.onCredit, documentOnly: !!D.documentOnly };
    if (D.onCredit) { var nm = (D.supplier || '').trim(), pr = nm && UI.st.people.filter(function (x) { return x.name === nm; })[0]; if (pr) input.personId = pr.id; else if (nm) input.personId = '__pending'; }
    else if (D.supplier) input.supplier = D.supplier;
    if (D.jarId) input.jarId = D.jarId;
    return input;
  };
  function entry(kind) {
    var D = UI.D, it = E.item(UI.st, D.itemId), s = UI.st;
    var h = '<div class="amount">' + f2(parseFloat(D.amountStr) || 0) + '</div>';
    h += '<div class="row"><span class="l">البند</span><span class="v">' + esc(it.name) + '</span></div>';
    if (!D.onCredit && !D.documentOnly) h += UI.rowSel('دفعت بـ', 'accountId', UI.accOpts(), D.accountId);
    h += UI.rowDate('التاريخ', 'date', D.date);
    if (kind === 'big') {
      var jr = E.jars(s).filter(function (i) { return i.complete; });
      if (jr.length) h += UI.rowSel('من حصالة؟', 'jarId', [{ v: '', t: 'بدون' }].concat(jr.map(function (i) { return { v: i.jar.id, t: i.jar.name + ' · ' + f0(i.balance) }; })), D.jarId || '', 'يظهر هذا السطر فقط إن وُجدت حصالة مكتملة');
    }
    h += UI.rowText('المورّد' + (D.onCredit ? ' (الدائن)' : ''), 'supplier', D.supplier, D.onCredit ? 'اسم من أخذت منه' : 'اكتب أو اختر', 'peoplelist');
    h += '<datalist id="peoplelist">' + s.people.map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join('') + '</datalist>';
    if (kind === 'annual') h += UI.rowTog('استثنائي (من الاحتياط)', 'isExceptional', D.isExceptional);
    h += UI.rowTog('لم أدفع حسابه بعد', 'onCredit', D.onCredit, 'الدائن هو حقل المورّد أعلاه');
    h += UI.rowTog('ليس من حساباتي (للتوثيق فقط)', 'documentOnly', D.documentOnly, 'لا يمس أي وعاء ولا رقم اليوم');
    h += UI.rowText('ملاحظة', 'note', D.note, 'اختياري');
    var impact = impactHtml(D, it);
    return UI.page('تفاصيل المصروف', h, impact + UI.err() + '<button class="cta" data-act="saveExpense">حفظ</button>');
  }
  S.entry = function () { return entry('monthly'); };
  S.entryAnnual = function () { return entry('annual'); };
  S.entryBig = function () { return entry('big'); };
})();
