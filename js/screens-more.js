(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  var numRow = function (label, id, val, ph) { return '<div class="row"><label class="l" for="' + id + '">' + label + '</label><input class="inl" id="' + id + '" inputmode="decimal" value="' + esc(val == null ? '' : val) + '" placeholder="' + (ph || '') + '" style="direction:ltr"></div>'; };
  UI.numRow = numRow;

  /* ---------- تحويل / دخل ---------- */
  S.transfer = function () {
    var D = UI.D; if (D.tmode == null) UI.D = D = { tmode: 'between', tdate: UI.today(), tfrom: UI.st.settings.mainAccount.annual, tto: UI.st.settings.mainAccount.monthly };
    var h = '<div class="seg"><button data-tmode="between" class="' + (D.tmode === 'between' ? 'on' : '') + '">بين الحسابات</button><button data-tmode="loan" class="' + (D.tmode === 'loan' ? 'on' : '') + '">سلفة</button></div>';
    if (D.tmode === 'between') h += UI.rowSel('من', 'tfrom', UI.accOptsBal(), D.tfrom) + UI.rowSel('إلى', 'tto', UI.accOptsBal(), D.tto);
    else h += UI.rowSel('الشخص', 'tperson', UI.personOpts(), D.tperson || '', 'يستلم السلفة') + '<div class="row"><span class="l">من</span><span class="v">' + esc(UI.accName(UI.st.settings.mainAccount.loans)) + '<bdi class="rbal" dir="ltr">' + esc(UI.balText(UI.st.settings.mainAccount.loans)) + '</bdi></span></div>';
    h += numRow('المبلغ', 'tamount', D.tamount, '0.00') + UI.rowDate('التاريخ', 'tdate', D.tdate) + UI.rowText('ملاحظة', 'tnote', D.tnote, 'اختياري');
    h += '<div class="impact" style="margin:14px 0 0"><b>' + (D.tmode === 'between' ? 'لا يُعدّ مصروفاً' : 'السلفة ليست مصروفاً') + '</b><div>' + (D.tmode === 'between' ? 'يُسجَّل كنقل بين وعاءين دون أثر على الميزانيات.' : 'تخرج من وعاء السلف ولا تدخل رقم اليوم، وتُحسب «لي عند الناس».') + '</div></div>';
    return UI.page('تحويل', h, UI.err() + '<button class="cta" data-act="saveTransfer">حفظ</button>');
  };
  S.income = function () {
    var D = UI.D; if (D.imode == null) UI.D = D = { imode: 1, idate: UI.today(), iacc: UI.st.settings.mainAccount.monthly };
    return UI.page('دخل آخر', numRow('المبلغ', 'iamount', D.iamount, '0.00') + UI.rowSel('إلى حساب', 'iacc', UI.accOpts(), D.iacc) + UI.rowDate('التاريخ', 'idate', D.idate) + UI.rowText('ملاحظة', 'inote', D.inote, 'مثال: هدية، تعويض') +
      '<div class="impact" style="margin:14px 0 0">يزيد رصيد الحساب فقط. لا يغيّر رقم اليوم ولا الميزانيات؛ الراتب يدخل عبر إقفال الشهر.</div>', UI.err() + '<button class="cta" data-act="saveIncome">حفظ</button>');
  };

  /* ---------- بانتظار إجراء ---------- */
  S.tools = function () {
    var s = UI.st, b = E.balances(s), h = '<div class="sect">فحص</div><button class="item" data-go="audit"><span>فحص سلامة البيانات<div class="s">يفحص الروابط بين العمليات والأرصدة والتحويلات</div></span>' + UI.ic('chev', 18) + '</button><button class="item" data-go="diffFind"><span>تتبّع الفرق<div class="s">لماذا رصيد التطبيق يختلف عن الفعلي؟</div></span>' + UI.ic('chev', 18) + '</button><div class="sect">مراجعة</div>';
    [['decReview', 'مراجعة ديسمبر', 'تقارن عمليات التطبيق بملف التهجير']].forEach(function (r) { h += '<button class="item" data-go="' + r[0] + '"><span>' + r[1] + '<div class="s">' + r[2] + '</div></span>' + UI.ic('chev', 18) + '</button>'; });
    /* «ضبط الرصيد من الفعلي» (S.openActual) أُخفي من الواجهة في 0.2.98: يغيّر الافتتاحي بلا عملية؛ الجرد هو الطريق */
    return UI.page('أدوات متقدمة', h);
  };
  /* ضبط الافتتاحي من رصيد فعلي في تاريخ محدد (الميثاق 6) */
  S.openActual = function (p) {
    var s = UI.st, a = E.byId(s.accounts, p.id), D = UI.D;
    if (!D.oadate) D.oadate = UI.today();
    var h = UI.err() + '<div class="card"><b>' + esc(a.name) + '</b><div style="font-size:13px;color:#5b6475;margin-top:4px">في التطبيق الآن ' + f2(E.riyal(E.balances(s)[a.id] || 0)) + ' · الافتتاحي الحالي ' + f2(a.opening || 0) + '</div></div>';
    h += UI.rowText('الرصيد الفعلي', 'oaamt', D.oaamt || '', 'مثال: 1250.50', '', 'decimal') + UI.rowDate('تاريخ هذا الرصيد', 'oadate', D.oadate);
    h += '<div style="font-size:13px;color:#5b6475;margin:10px 0">اكتب الرصيد كما كان في البنك أو الكاش في نهاية ذلك اليوم. تُحسب الحركات حتى ذلك التاريخ فقط، فلا تُحسب حركات ما بعده مرتين. ستظهر لك النتيجة قبل الحفظ.</div>';
    return UI.page('ضبط من الرصيد الفعلي', h, '<button class="cta" data-act="oaSave" data-id="' + a.id + '">حفظ</button>');
  };
  UI.extra = UI.extra || {};
  UI.extra.oaSave = function (t) {
    var s = UI.st, a = E.byId(s.accounts, t.dataset.id), g = function (id) { var n = document.getElementById(id); return n ? n.value : ''; };
    var amt = UI.pf(g('oaamt')), date = g('oadate') || UI.D.oadate, errs = [];
    if (isNaN(amt)) errs.push('اكتب الرصيد الفعلي رقماً صحيحاً.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) errs.push('اختر تاريخ الرصيد.'); else if (date > UI.today()) errs.push('تاريخ الرصيد لا يكون في المستقبل.');
    if (errs.length) { UI.cur.err = errs; return UI.render(); }
    var atDate = E.balancesAsOf(s, date)[a.id] || 0, moved = atDate - E.cents(a.opening || 0);
    var newOpen = E.riyal(E.cents(amt) - moved), now = E.balances(s)[a.id] || 0, newNow = now + E.cents(newOpen) - E.cents(a.opening || 0);
    if (!confirm('«' + a.name + '» بتاريخ ' + date + ' = ' + f2(amt) + '\nالافتتاحي: ' + f2(a.opening || 0) + ' ← ' + f2(newOpen) + '\nرصيده في التطبيق الآن: ' + f2(E.riyal(now)) + ' ← ' + f2(E.riyal(newNow)) + '\nمتابعة؟')) return;
    a.opening = newOpen;
    UI.save({ accounts: 1 }).then(function () { UI.D = {}; UI.toast('الافتتاحي = ' + f2(newOpen)); UI.back(); });
  };
  /* K27: التحويل ثم السداد ثم التذكيرات؛ القسم الفارغ لا يظهر، ولكل عنصر إجراء واحد ظاهر */
  var cnt = function (n, one, two, few, many) { return n === 1 ? one : n === 2 ? two : UI.ar(n) + ' ' + (n <= 10 ? few : many); };
  var remIcon = function (k) { return /^due-/.test(k) ? 'cal' : /^(charity|zk)/.test(k) ? 'heart' : /^budget/.test(k) ? 'cal' : /^maint/.test(k) ? 'car' : /^(backup|ds-)/.test(k) ? 'cloud' : /^order/.test(k) ? 'box' : /^trip/.test(k) ? 'plane' : /^ren/.test(k) ? 'loop' : 'bell'; };
  S.pending = function () {
    var s = UI.st, h = '', tr = E.pendingTransfers(s), rem = UI.reminders();
    var due = E.debts(s).filter(UI.payNow).sort(function (a, b) { return (a.debt.dueDate || a.debt.date) < (b.debt.dueDate || b.debt.date) ? -1 : 1; });
    var why = { reimburse: 'تعويض', refundLanding: 'هبوط مرتجع', tripSupport: 'دعم رحلة', salary: 'الراتب', jarPurchase: 'من الحصالة', jarExcess: 'الزائد للاحتياط', deposit: 'إيداع' };
    var sum = [];
    if (tr.length) sum.push(cnt(tr.length, 'تحويل واحد', 'تحويلان', 'تحويلات', 'تحويلاً'));
    if (due.length) sum.push(cnt(due.length, 'دين واحد', 'دينان', 'ديون', 'ديناً'));
    if (rem.length) sum.push(cnt(rem.length, 'تذكير واحد', 'تذكيران', 'تذكيرات', 'تذكيراً'));
    if (!sum.length) return UI.page('بانتظار إجراء', '<div class="empty">ما فيه شي مطلوب</div>');
    h += '<div class="pa-sum">' + sum.join(' · ') + '</div>';
    if (tr.length) h += '<div class="pa-h tr">حوّل في البنك</div>' + tr.map(function (t) {
      var src = t.sourceOpId && E.op(s, t.sourceOpId);
      return '<div class="pa-tr"><div class="pa-amt">' + f2(t.amount) + '</div>' +
        '<div class="pa-ft"><span class="k">من</span><span>' + UI.trSrc(t) + '</span><span class="k">إلى</span><span>' + (UI.trDest(t) || esc(UI.accName(t.toAccountId))) + '</span></div>' +
        '<div class="pa-why">' + esc(src ? UI.opTitle(src) : (t.label || why[t.reason] || t.reason)) + '</div>' +
        '<button class="cta" data-act="done" data-id="' + t.id + '">تم التحويل</button></div>';
    }).join('');
    if (due.length) h += '<div class="pa-h debt">سدّد</div>' + due.map(function (d) {
      var x = d.debt, t = UI.today(), when = !x.dueDate ? 'من ' + UI.dateShort(x.date) : x.dueDate < t ? 'متأخر · كان موعده ' + UI.dateShort(x.dueDate) : x.dueDate === t ? 'موعده اليوم' : 'موعده ' + UI.dateShort(x.dueDate);
      return '<div class="pa-card pa-row"><span class="pa-txt">' + (x.itemId ? esc(UI.itemName(x.itemId)) + ' · ' : 'دين لـ ') + esc(UI.personName(x.personId)) + '<small' + (x.dueDate && x.dueDate < t ? ' style="color:#a12626"' : '') + '>' + f2(d.outstanding) + ' · ' + when + '</small></span><button class="mini pa-pay" data-go="debtPay" data-p=\'{"id":"' + d.debt.id + '"}\'>سدّدت</button></div>';
    }).join('');
    if (rem.length) h += '<div class="pa-h">تذكيرات</div><div class="pa-card">' + rem.map(function (r) {
      var charity = /^charity/.test(r.key), open = UI.D.rmore === r.key;
      var tap = r.due ? 'data-act="logDue" data-rkey="' + esc(r.key) + '"' : r.go ? 'data-go="' + r.go + '"' + (r.p ? " data-p='" + esc(JSON.stringify(r.p)) + "'" : '') : charity ? 'data-act="logCharity"' : '';
      return '<div class="pa-rem"><div class="pa-row"><button class="pa-main" ' + tap + '><i class="pa-ic">' + (UI.gicon ? UI.gicon(remIcon(r.key)) : '') + '</i><span class="pa-txt">' + esc(r.text) + '</span>' + (tap ? '<b>' + (charity || r.due ? 'سجّل' : 'افتح') + '</b>' : '') + '</button>' +
        '<button class="pa-more" data-act="remMore" data-rkey="' + esc(r.key) + '" aria-label="خيارات التذكير" aria-expanded="' + open + '">⋯</button></div>' +
        (open ? '<div class="pa-opts"><button class="mini sec" data-act="remSnooze" data-rkey="' + esc(r.key) + '">لاحقاً (٣ أيام)</button><button class="mini sec" data-act="dismiss" data-rkey="' + esc(r.key) + '">إيقاف هذا التذكير</button></div>' : '') + '</div>';
    }).join('') + '</div>';
    return UI.page('بانتظار إجراء', h);
  };
  UI.extra.remMore = function (t) { UI.D.rmore = UI.D.rmore === t.dataset.rkey ? '' : t.dataset.rkey; UI.render(); };

  /* ---------- الديون والسلف ---------- */
  S.debts = function () {
    var s = UI.st, D = UI.D; var tab = D.dtab || 'owe', h = '<div class="seg"><button data-dtab="owe" class="' + (tab === 'owe' ? 'on' : '') + '">عليّ</button><button data-dtab="owed" class="' + (tab === 'owed' ? 'on' : '') + '">لي عند الناس</button></div>';
    if (tab === 'owe') {
      var ds = E.debts(s).filter(function (d) { return d.outstanding > 0; }), tot = ds.reduce(function (a, d) { return a + d.outstanding; }, 0);
      h += '<div class="card" style="display:flex;justify-content:space-between"><span>إجمالي ما عليّ</span><b>' + f2(tot) + '</b></div>';
      h += ds.map(function (d) { var late = d.debt.dueDate && d.debt.dueDate < UI.today(); return '<div class="item"><span>' + esc(UI.personName(d.debt.personId)) + (late ? '<span class="pill" style="background:#fde7e7;color:#a12626">متأخر</span>' : '') + '<div class="s">' + UI.dateShort(d.debt.date) + (d.debt.dueDate ? ' · يحل ' + UI.dateShort(d.debt.dueDate) : '') + (d.debt.debtKind === 'goods' ? ' · غرض/خدمة' : ' · مبلغ') + '</div></span><span style="display:flex;align-items:center;gap:10px"><span class="amt">' + f2(d.outstanding) + '</span><button class="mini" data-go="debtPay" data-p=\'{"id":"' + d.debt.id + '"}\'>سدّدت</button></span></div>'; }).join('') || '<div class="empty">لا ديون عليك</div>';
      h += '<div style="height:12px"></div><button class="cta" data-go="debtNew">استلمت مبلغاً</button><div style="font-size:13px;color:#5b6475;margin:8px 0">الغرض الذي أخذته ولم تدفع حسابه يُسجَّل من شاشة المصروف بتفعيل «لم أدفع حسابه بعد».</div>';
    } else {
      var by = {}; s.ops.forEach(function (o) { if (o.voided) return; if (o.kind === 'loan') by[o.personId] = (by[o.personId] || 0) + E.cents(o.amount); if (o.kind === 'loanRepayment') by[o.personId] = (by[o.personId] || 0) - E.cents(o.amount); });
      var ids = Object.keys(by).filter(function (k) { return by[k] > 0; });
      h += '<div class="card" style="display:flex;justify-content:space-between"><span>إجمالي لي عند الناس</span><b>' + f2(E.riyal(ids.reduce(function (a, k) { return a + by[k]; }, 0))) + '</b></div>';
      h += ids.map(function (k) { return '<div class="item"><span>' + esc(UI.personName(k)) + '</span><span style="display:flex;align-items:center;gap:10px"><span class="amt">' + f2(E.riyal(by[k])) + '</span><button class="mini" data-go="loanRepay" data-p=\'{"person":"' + k + '"}\'>سداد</button></span></div>'; }).join('') || '<div class="empty">لا سلف قائمة</div>';
      h += '<div style="height:12px"></div><button class="cta sec" data-go="transfer" data-p=\'{"loan":1}\'>سلفة جديدة</button>';
    }
    return UI.page('الديون والسلف', h);
  };
  S.debtNew = function () {
    var D = UI.D; if (D.dnew == null) UI.D = D = { dnew: 1, ddate: UI.today(), dacc: UI.st.settings.mainAccount.monthly };
    return UI.page('استلمت مبلغاً', UI.rowSel('من', 'dperson', UI.personOpts(), D.dperson || '') + numRow('المبلغ', 'damount', D.damount, '0.00') + UI.rowSel('دخل إلى', 'dacc', UI.accOpts(), D.dacc) + UI.rowDate('التاريخ', 'ddate', D.ddate) +
      '<div class="row"><span class="l">موعد السداد</span><span class="v">' + (D.ddue ? UI.dateShort(D.ddue) : 'اختياري') + UI.ic('chev', 18) + '</span><input class="ov" type="date" id="ddue" value="' + (D.ddue || '') + '"></div>' + UI.rowText('ملاحظة', 'dnote', D.dnote, 'اختياري') +
      '<div class="impact" style="margin:14px 0 0">ليس دخلاً: يزيد رصيد الحساب ويُحجز المبلغ نفسه داخل وعائه، فلا يتغير المتاح ولا رقم اليوم. لو صرفته على بند صار مصروفاً عادياً.</div>', UI.err() + '<button class="cta" data-act="saveDebt">حفظ</button>');
  };
  S.debtPay = function (p) {
    var s = UI.st, d = E.op(s, p.id), D = UI.D, left = E.riyal(E.debtOutstanding(s, d));
    if (D.payFor !== d.id) UI.D = D = { payFor: d.id, pamount: String(left), pdate: UI.today(), pacc: s.settings.mainAccount[d.reservePot] || s.settings.mainAccount.monthly };
    return UI.page('تسجيل سداد', '<div class="card" style="display:flex;justify-content:space-between"><span>المتبقي لـ ' + esc(UI.personName(d.personId)) + '</span><b>' + f2(left) + '</b></div>' + numRow('المبلغ', 'pamount', D.pamount) + UI.rowSel('سدّدت من', 'pacc', UI.accOpts(), D.pacc) + UI.rowDate('التاريخ', 'pdate', D.pdate) +
      '<div class="impact" style="margin:14px 0 0">السداد ليس مصروفاً ولا يمس رقم اليوم؛ ينزل الرصيد والمحجوز معاً.</div>', UI.err() + '<button class="cta" data-act="savePay" data-id="' + d.id + '">تسجيل السداد</button><button class="cta danger" data-act="forgive" data-id="' + d.id + '">إسقاط الدين (سامحني)</button>');
  };
  S.loanRepay = function (p) {
    var s = UI.st, D = UI.D, left = E.riyal(E.loanOutstanding(s, p.person));
    if (D.lrFor !== p.person) UI.D = D = { lrFor: p.person, lamount: String(p.amt ? Math.min(p.amt, left) : left), ldate: UI.today(), lacc: p.acc || s.settings.mainAccount.loans };
    return UI.page('تسجيل سداد', '<div class="card" style="display:flex;justify-content:space-between"><span>القائم على ' + esc(UI.personName(p.person)) + '</span><b>' + f2(left) + '</b></div>' + numRow('المبلغ', 'lamount', D.lamount) + UI.rowSel('وصل إلى', 'lacc', UI.accOpts(), D.lacc) + UI.rowDate('التاريخ', 'ldate', D.ldate), UI.err() + '<button class="cta" data-act="saveLoanRepay" data-id="' + p.person + '">تسجيل</button>');
  };

  /* ---------- الأشخاص ---------- */
  S.people = function () {
    var s = UI.st, h = s.people.map(function (p) { return '<div class="item"><span>' + esc(p.name) + '</span><button class="mini sec" data-act="renamePerson" data-id="' + p.id + '">الاسم</button><button class="mini ' + (p.isFamily ? '' : 'sec') + '" data-act="fam" data-id="' + p.id + '">' + (p.isFamily ? 'عائلة' : 'غيرهم') + '</button></div>'; }).join('') || '<div class="empty">لا أشخاص بعد. يُضافون عند الإدخال أو من هنا.</div>';
    return UI.page('الأشخاص', h, '<button class="cta" data-act="addPerson">شخص أو جهة جديدة</button>');
  };

  /* ---------- الحصالات ---------- */
  S.jars = function () {
    var s = UI.st, h = '', act = E.jars(s), done = s.jars.filter(function (j) { return j.state === 'executed' || j.state === 'cancelled'; });
    h += '<div class="sect">نشطة ' + UI.ar(act.length) + '</div>';
    h += act.map(function (i) {
      var j = i.jar; if (UI.jarCardUI) return UI.jarCardUI(i);
      return '<div class="card"><div style="display:flex;justify-content:space-between"><b>' + esc(j.name) + '</b><span>' + (i.complete ? 'مكتملة · بانتظار الشراء' : 'تجميع') + '</span></div><div class="bar"><i style="width:' + Math.min(100, i.balance / j.target * 100) + '%"></i></div><div style="display:flex;justify-content:space-between;font-size:14px;color:#5b6475"><span>' + f0(i.balance) + ' / ' + f0(j.target) + '</span><span>' + (i.complete ? 'الأقساط متوقفة' : 'القسط ' + f0(i.installment) + ' · يبقى ' + f0(i.remaining) + ' · ' + UI.ar(i.months) + ' أشهر') + '</span></div><div style="display:flex;gap:8px;margin-top:10px">' +
        (i.complete ? '<button class="mini" data-act="jarBuy" data-id="' + j.id + '">اشترِ</button>' : '<button class="mini" data-go="jarDeposit" data-p=\'{"id":"' + j.id + '"}\'>إيداع إضافي</button>') + '<button class="mini sec" data-go="jarEdit" data-p=\'{"id":"' + j.id + '"}\'>تفاصيل وتعديل</button><button class="mini sec" data-act="jarCancel" data-id="' + j.id + '">إلغاء</button></div></div>';
    }).join('') || '<div class="empty">لا حصالات نشطة</div>';
    if (done.length) h += '<div class="sect">منفَّذة / ملغاة ' + UI.ar(done.length) + '</div>' + done.map(function (j) { return '<div class="item"><span>' + esc(j.name) + '</span><span class="s">' + (j.state === 'executed' ? 'منفَّذة' : 'ملغاة') + '<button class="mini sec" data-act="jarPurge" data-id="' + j.id + '" style="margin-inline-start:8px">حذف نهائي</button></span></div>'; }).join('');
    return UI.page('حصالاتي', h, '<button class="cta" data-go="jarNew">حصالة جديدة</button>');
  };
  S.jarNew = function () {
    var D = UI.D; if (D.jn == null) UI.D = D = { jn: 1, jmode: 'months', jmonths: '12' };
    var t = UI.pf(D.jtarget) || 0, calc = '';
    if (t > 0 && D.jmode === 'months' && UI.pf(D.jmonths) > 0) calc = f0(t - (UI.pf(D.jopen) || 0)) + ' ÷ ' + D.jmonths + ' = ' + f0(Math.ceil((t - (UI.pf(D.jopen) || 0)) / UI.pf(D.jmonths))) + ' ريال شهرياً';
    if (t > 0 && D.jmode === 'inst' && UI.pf(D.jinst) > 0) calc = 'يكتمل بعد ' + UI.ar(Math.ceil((t - (UI.pf(D.jopen) || 0)) / UI.pf(D.jinst))) + ' شهراً';
    return UI.page('حصالة جديدة', UI.rowText('الاسم', 'jname', D.jname, 'مثال: جوال جديد') + numRow('الهدف', 'jtarget', D.jtarget, '0') + numRow('رصيد افتتاحي', 'jopen', D.jopen, 'إن كان فيها مبلغ') +
      '<div class="seg"><button data-jmode="months" class="' + (D.jmode === 'months' ? 'on' : '') + '">عدد الأشهر</button><button data-jmode="inst" class="' + (D.jmode === 'inst' ? 'on' : '') + '">القسط الشهري</button></div>' +
      (D.jmode === 'months' ? numRow('عدد الأشهر', 'jmonths', D.jmonths) : numRow('القسط الشهري', 'jinst', D.jinst)) + (calc ? '<div class="impact" style="margin:14px 0 0">' + calc + '<br>يظهر كسطر في تحويلات إقفال الشهر حتى تضغط «تم»</div>' : ''), UI.err() + '<button class="cta" data-act="saveJar">إنشاء</button>');
  };
  S.jarDeposit = function (p) {
    var s = UI.st, i = E.jarInfo(s, p.id), D = UI.D; if (D.jdFor !== p.id) UI.D = D = { jdFor: p.id, jdamount: '', jddate: UI.today(), jdfrom: s.settings.mainAccount.reserve };
    var a = UI.pf(D.jdamount) || 0, after = i.balance + a;
    return UI.page('إيداع إضافي', '<div class="card"><b>' + esc(i.jar.name) + '</b><div class="s" style="font-size:14px;color:#5b6475">الرصيد ' + f0(i.balance) + ' من ' + f0(i.jar.target) + ' · أعلى مبلغ مسموح ' + f0(i.remaining) + '</div></div>' + numRow('المبلغ', 'jdamount', D.jdamount) + UI.rowSel('من أين؟', 'jdfrom', UI.accOpts(['reserve', 'future', 'monthly']), D.jdfrom) + UI.rowDate('التاريخ', 'jddate', D.jddate) +
      (a > 0 ? '<div class="impact" style="margin:14px 0 0">الرصيد بعد الإيداع <b>' + f0(after) + '</b> من ' + f0(i.jar.target) + '<br>تحويل، وليس مصروفاً: لا يمس الشهري ولا السنوي</div>' : ''), UI.err() + '<button class="cta" data-act="saveJarDeposit" data-id="' + p.id + '">إيداع</button>');
  };

  /* ---------- إقفال الشهر ---------- */
  /* المبالغ المكتوبة لكل حساب في شاشة الإقفال */
  /* الحساب الذي ينزل فيه الراتب: الجاري */
  UI.salAcc = function (s) {
    var l = E.closeAccounts(s), m = E.mainAccount(s, 'monthly');
    var a = l.filter(function (x) { return x.id === 'acc_cur'; })[0] || l.filter(function (x) { return x.id !== m && x.id !== 'acc_cash' && x.type !== 'cash'; })[0];
    return a ? a.id : null;
  };
  UI.cmBy = function (s) {
    var map = {}, all = true, short = false, sa = UI.D.cmInc ? UI.salAcc(s) : null, sal = UI.pf(UI.D.cmsal);
    E.closeAccounts(s).forEach(function (a) {
      var v = UI.D['cma_' + a.id]; if (v == null || v === '' || isNaN(UI.pf(v))) all = false; map[a.id] = UI.pf(v) || 0;
      if (a.id === sa) { if (!(sal > 0)) all = false; else { map[a.id] = E.riyal(E.cents(map[a.id]) - E.cents(sal)); if (map[a.id] < 0) { if (v != null && v !== '') { all = false; short = true; } map[a.id] = 0; } } }
    });
    return { map: map, all: all, short: short };
  };
  S.closeMonth = function (p) {
    var s = UI.st, D = UI.D; if (D.cmFor == null) {
      var ym = (p && p.m) || UI.closeDue() || E.monthOf(UI.today());
      var cur = (s.settings.dailyRates || {})[UI.shiftMonth(ym, 1)] || (s.settings.dailyRates || {})[ym];
      UI.D = D = { cmFor: ym, cmactual: '', cmrate: cur ? String(cur) : '', cmsal: '' };
    }
    var ym2 = D.cmFor, cl = E.closeOf(s, ym2), h = '<div class="seg"><button data-cmshift="-1">الشهر السابق</button><button data-cmshift="1">الشهر التالي</button></div>';
    var N = E.daysInMonth(ym2), dn = E.dailyNumber(s, ym2 + '-' + String(N).padStart(2, '0'));
    if (cl) {
      h += '<div class="card"><b>' + UI.monthName(ym2) + ' مُقفل</b><div style="font-size:14px;color:#5b6475">' + (cl.book != null ? 'الدفتر ' + f2(cl.book) : 'المتوقع ' + f0(cl.expectedRemaining)) + ' · الفعلي ' + f0(cl.actualHoldings) + ' · تسوية ' + f0(cl.settlement) + '</div></div><button class="cta sec" data-go="closeTransfers" data-p=\'{"m":"' + ym2 + '"}\'>تحويلات الراتب</button>';
      return UI.page('إقفال ' + UI.monthName(ym2), h);
    }
    if (!dn.ok) return UI.page('إقفال الشهر', h + '<div class="empty">حدّد الرقم اليومي لهذا الشهر من الإعدادات أولاً</div>');
    var by = UI.cmBy(s), pv = UI.closePv = E.closePreview(s, ym2, by.map, UI.pf(D.cmrate) || 0);
    D.cmactual = by.all ? String(pv.actual) : '';
    h += '<div class="card"><div style="font-size:14px;color:#5b6475">المتبقي المتوقع</div><div class="amount" style="padding:0;font-size:40px">' + f0(dn.remaining) + '</div><div style="font-size:13px;color:#5b6475;text-align:center">صُرف ' + f0(dn.spent) + ' من ' + f0(dn.ceiling) + ' · يومية ' + f0(dn.rate) + ' × ' + N + ' يوماً</div></div>';
    var pg = E.potGap ? E.potGap(s, ym2) : null;
    if (pg && pg.ok) {
      h += '<button class="item" data-act="toggleGap"><span>المقارنة بالمتوقع<div class="s">وعاء الشهري الآن ' + f2(pg.actual) + ' · المتوقع ' + f2(pg.expected) + ' · الفرق ' + (pg.gap > 0 ? '+' : '') + f2(pg.gap) + '</div></span>' + UI.ic(D.showGap ? 'prev' : 'chev', 18) + '</button>';
      if (D.showGap) {
        var sg = function (v) { return (v > 0 ? '+' : '') + f2(v); }, row = function (r) { return '<' + (r.opId ? 'button data-go="opDetail" data-p=\'{"id":"' + r.opId + '"}\'' : 'div') + ' class="item"><span>' + esc(r.label) + '</span><b class="amt">' + sg(r.amount) + '</b></' + (r.opId ? 'button' : 'div') + '>'; };
        var first = pg.rows.filter(function (r) { return r.label.indexOf('رصيد الوعاء أول الشهر') === 0; }), rest = pg.rows.filter(function (r) { return first.indexOf(r) < 0; });
        var tot = rest.reduce(function (x, r) { return x + r.amount; }, 0);
        h += '<div style="font-size:13px;color:#5b6577;margin:2px 0 6px">وعاء الشهري في أول الشهر ' + f2(pg.open) + ' · سقف الشهر ' + f2(pg.ceiling) + '</div>';
        h += first.map(row).join('') || '';
        if (rest.length) {
          h += '<button class="item" data-act="toggleGapAll"><span>' + (Math.abs(tot) < 0.005 ? 'بنود تعادلت مع بعضها (' + UI.ar(rest.length) + ')' : 'بنود أخرى (' + UI.ar(rest.length) + ')') + '</span><b class="amt">' + sg(Math.round(tot * 100) / 100) + '</b></button>';
          if (D.showGapAll) h += rest.map(row).join('');
        }
        if (!first.length && !rest.length) h += '<div class="empty">لا فرق</div>';
        h += '<div style="font-size:12px;color:#8b94a5;margin:4px 0 8px">مجموع البنود = الفرق. هذا تفسير للمقارنة بالمتوقع، وليس هو التسوية.</div>';
      }
    }
    if (ym2.slice(5) === '12' && !UI.budgetLocked(Number(ym2.slice(0, 4)) + 1)) h += '<div class="err" style="margin:8px 0">اقفل ميزانية ' + (Number(ym2.slice(0, 4)) + 1) + ' أولاً، عشان تطلع تحويلات الراتب بقسطها.</div>';
    if (pv.salaryPending.length) h += '<div class="err" style="margin:8px 0">فيه تحويل راتب للشهري ما انضغط عليه «تم». نفّذه أولاً ثم أقفل.</div>';
    var prev = (s.closes || [])[(s.closes || []).length - 1];
    h += numRow('الراتب النازل', 'cmsal', D.cmsal) + (prev && prev.salary ? '<div style="font-size:12px;color:#8b94a5;margin:0 0 6px">آخر إقفال ' + f2(prev.salary) + '</div>' : '');
    var sid = UI.salAcc(s), salV = UI.pf(D.cmsal);
    h += '<div style="font-size:14px;font-weight:700;margin:10px 0 2px">الموجود فعلاً في كل حساب</div><div style="font-size:12px;color:#8b94a5;margin:0 0 4px">' + (pv.late ? 'رصيده الحين كما تشوفه' : 'رصيده آخر يوم في الشهر') + (D.cmInc ? '. الجاري: رصيد البنك كما هو، والتطبيق يطرح الراتب' : '، دون الراتب الجديد') + '. الحساب الفاضي اكتب 0.</div>';
    h += pv.rows.map(function (r) {
      var v = D['cma_' + r.id], inc = D.cmInc && r.id === sid, has = v != null && v !== '' && (!inc || (salV > 0 && !by.short)), d = has ? E.cents(by.map[r.id]) - E.cents(r.book) : 0;
      var tg = r.id === sid ? UI.rowTog('يشمل الراتب', 'cmInc', !!D.cmInc, 'رصيد البنك وفيه الراتب كاملاً') : '';
      var note = !inc ? '' : !(salV > 0) ? 'اكتب الراتب النازل أولاً · ' : v == null || v === '' ? '' : by.short ? 'الرصيد أقل من الراتب، راجعه · ' : 'بعد طرح الراتب ' + f2(by.map[r.id]) + ' · ';
      return numRow(esc(r.name), 'cma_' + r.id, v || '', '') + tg + '<div style="font-size:12px;color:' + ((has && d) || (inc && note) && (!(salV > 0) || by.short) ? '#b45309' : '#8b94a5') + ';margin:0 0 6px">' + note + 'الدفتر ' + f2(r.book) + (has ? (d ? ' · الفرق ' + (d > 0 ? '+' : '') + f2(E.riyal(d)) : ' · مطابق') : '') + '</div>';
    }).join('');
    if (D.cmactual !== '') h += '<div class="impact"><b>تسوية ' + (pv.settlement > 0 ? '+' : '') + f2(pv.settlement) + '</b><div>' + (!pv.diffs.length ? 'كل الحسابات مطابقة' : 'تُسجَّل على كل حساب بفرقه') + '</div></div>';
    h += numRow('يومية ' + UI.monthName(pv.nextMonth || UI.shiftMonth(ym2, 1)).split(' ')[0], 'cmrate', D.cmrate);
    if (D.cmactual !== '' && UI.pf(D.cmrate) > 0) h += '<div class="impact"><b>حوّل إلى الشهري ' + f0(pv.monthlyTransfer) + '</b><div>' + f0(pv.nextCeiling) + ' (' + f0(UI.pf(D.cmrate)) + ' × ' + UI.ar(pv.nextDays) + ' يوماً) − ' + f0(pv.actual) + (pv.pendingIn ? ' − تعويضات جاية ' + f2(pv.pendingIn) : '') + (pv.pendingOut ? ' + تعويضات طالعة ' + f2(pv.pendingOut) : '') + (pv.tripSupport > 0 ? ' + ' + f0(pv.tripSupport) + ' دعم أيام الرحلة' : '') + '</div></div>';
    if (pv.tripSupport > 0) {
      var tpend = 0; (UI.st.transfers || []).forEach(function (x) { if (x.status === 'pending' && x.reason === 'reimburse') { var so = E.op(UI.st, x.sourceOpId); if (so && so.fileId && so.tripCharge) tpend += x.amount; } });
      h += '<div class="impact"><b>دعم أيام الرحلة ' + f0(pv.tripSupport) + '</b><div>يُحوَّل من الشهري إلى «السفر»' + (tpend > 0 ? '، وتعويضات رحلات معلّقة ' + f0(tpend) + ' (الصافي ' + f0(tpend - pv.tripSupport) + ')' : '') + '</div></div>';
    }
    return UI.page('إقفال ' + UI.monthName(ym2), h, UI.err() + '<button class="cta" data-act="doClose">التالي · التحويلات</button>');
  };
  S.closeTransfers = function (p) {
    var s = UI.st, rec = E.closeOf(s, p.m), next = UI.shiftMonth(p.m, 1);
    var list = s.transfers.filter(function (t) { return t.reason === 'salary' && t.forMonth === next; }), tot = list.reduce(function (a, t) { return a + E.cents(t.amount); }, 0);
    var h = '<div style="color:#5b6475;font-size:14px;margin:6px 0">راتب ' + f0(rec ? rec.salary : 0) + ' · حوّل من البنك ثم اضغط «تم»</div>';
    h += list.map(function (t) { return '<div class="item"><span>' + esc(t.label || '') + '<div class="s">إلى ' + esc(UI.accName(t.toAccountId)) + '</div></span><span style="display:flex;align-items:center;gap:10px"><span class="amt">' + f2(t.amount) + '</span>' + (t.status === 'done' ? '<span class="pill">تم</span>' : '<button class="mini" data-act="done" data-id="' + t.id + '">تم</button>') + '</span></div>'; }).join('');
    h += '<div class="item"><b>مجموع التحويلات</b><b>' + f2(E.riyal(tot)) + '</b></div>';
    if (rec && rec.shortfall) h += '<div class="err" style="margin:10px 0">تنبيه: الراتب لا يكفي بمقدار ' + f2(rec.shortfall) + '؛ لم يتبق شيء للاحتياط.</div>';
    h += '<div style="font-size:13px;color:#5b6475">تحويل، وليس مصروفاً. ما لم تضغط عليه «تم التحويل» يبقى في «بانتظار إجراء».</div>';
    return UI.page('تحويلات الراتب', h, '<button class="cta" data-act="home">إنهاء</button>');
  };

  /* ---------- النسخ الاحتياطي ---------- */
  S.backup = function () {
    var ba = UI.backupAge(), le = UI.st.settings.lastExport;
    var h = '<div class="card"><div style="display:flex;align-items:center;gap:8px"><span style="width:10px;height:10px;border-radius:5px;background:' + (ba.cls === 'g' ? '#1f8f5a' : ba.cls === 'r' ? '#c0392b' : '#e0a020') + '"></span><b>' + ba.text + '</b></div><div style="font-size:13px;color:#5b6475;margin-top:4px">بياناتك محفوظة في هذا الجوال فقط. صدّر نسخة بانتظام وخزّنها في «الملفات» أو iCloud.</div></div>';
    h += '<div class="row"><span class="l">آخر تصدير</span><span class="v">' + (le ? new Date(le).toLocaleString('ar-SA-u-ca-gregory-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }) : '—') + '</span></div>';
    h += '<div class="row"><span class="l">عدد العمليات</span><span class="v">' + UI.st.ops.length + '</span></div>';
    if (UI.attBackupNote) h += UI.attBackupNote();
    h += '<div style="font-size:13px;color:#5b6475;margin:12px 0">التصدير يدوي حالياً: تتحول النقطة في الرئيسية للأحمر بعد ٣ أيام، ويظهر تذكير بعد ٧ أيام. الرفع إلى درايف من «الإعدادات ← النسخ إلى درايف». «تصدير للقراءة» ملفات CSV تُفتح في Excel، وليست نسخة احتياطية ولا تغيّر عدّاد الأيام.</div>';
    h += '<div class="sect">استعادة</div><button class="cta sec" data-act="pickImport">استعادة من ملف</button><input id="impfile" type="file" accept=".json,application/json" hidden>';
    return UI.page('النسخة الاحتياطية', h + UI.err(), '<button class="cta" data-act="export">تصدير نسخة الآن</button><button class="cta sec" data-act="exportDownload">تنزيل مباشر (إن ظهر الملف صغيراً)</button><button class="cta sec" data-act="exportCsv">تصدير للقراءة (CSV)</button>');
  };

  /* ---------- الإعدادات ---------- */
  S.settings = function () {
    var T = UI.budgetTarget(), ba = UI.backupAge(), er = E.audit(UI.st).filter(function (r) { return r.level === 'err'; }).length, lk = UI.budgetLocked(T);
    var dot = function (c) { return '<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:' + c + ';margin-left:8px"></span>'; };
    var ok = '#1f8f5a', bad = '#c0392b', mid = '#e0a020';
    var row = function (go, title, sub, lead) { return '<button class="item" data-go="' + go + '"><span>' + (lead || '') + title + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + UI.ic('chev', 18) + '</button>'; };
    var h = '<div class="sect">الحالة</div>';
    h += row('backup', 'النسخة الاحتياطية', ba.text, dot(ba.cls === 'g' ? ok : ba.cls === 'r' ? bad : mid));
    h += row('audit', 'سلامة البيانات', er ? UI.ar(er) + ' خطأ يحتاج مراجعة' : 'سليمة', dot(er ? bad : ok));
    h += row('budgetWindow', 'ميزانية السنة', (UI.yearSetup() && !UI.budgetLocked(UI.yearSetup())) ? 'تجهيز ' + UI.yearSetup() : 'المعتمد والمصروف', dot((UI.yearSetup() && !UI.budgetLocked(UI.yearSetup())) ? mid : ok));
    h += '<div class="sect">المال</div>';
    h += row('settingsMoney', 'الرقم اليومي والراتب', 'اليومية لكل شهر، الراتب، قسط السنوي، سقف الاحتياط');
    h += row('settingsAccounts', 'الحسابات والأرصدة', 'الأرصدة الافتتاحية ومصادر الدفع');
    h += row('settingsItems', 'البنود والميزانيات', 'الأسماء والوسوم وما يُسأل عنه عند الإدخال وميزانيات السنة');
    h += '<div class="sect">البيانات</div>';
    h += row('tools', 'الاستيراد والفحص والإصلاح', 'استيراد، تتبّع الفرق، ضبط الرصيد من الفعلي');
    h += '<div class="sect">عن التطبيق</div>';
    h += row('charter', 'سياسة الاستخدام', 'الميثاق، الإصدار ' + CHARTER_VERSION);
    h += row('about', 'عن التطبيق', 'الإصدار ' + APP_VERSION);
    return UI.page('الإعدادات', h);
  };
  S.audit = function () {
    var res = E.audit(UI.st), er = res.filter(function (r) { return r.level === 'err'; }), wr = res.filter(function (r) { return r.level === 'warn'; }), h = '';
    h += '<div class="card" style="text-align:center"><div style="font-size:34px;font-weight:300;color:' + (er.length ? '#d23a52' : '#1a8f5a') + '">' + (er.length ? UI.ar(er.length) + ' خطأ' : 'سليمة') + '</div><div style="font-size:13px;color:#5b6475">' + UI.ar(UI.st.ops.length) + ' عملية · ' + UI.ar(UI.st.transfers.length) + ' تحويل · ' + UI.ar(wr.length) + ' تنبيه</div></div>';
    if (er.length) h += '<div class="sect">أخطاء</div>' + er.map(function (r) { return '<div class="item"><span style="color:#a12626">' + esc(r.text) + '</span></div>'; }).join('');
    if (wr.length) h += '<div class="sect">تنبيهات</div>' + wr.map(function (r) { return '<div class="item"><span>' + esc(r.text) + '</span></div>'; }).join('');
    if (!res.length) h += '<div class="empty">كل الروابط سليمة: كل عملية لها بند وحساب، وكل تحويل له أصل، وكل رصيد رقم صحيح.</div>';
    return UI.page('فحص سلامة البيانات', h);
  };
  S.settingsMoney = function () {
    var s = UI.st, set = s.settings, cur = E.monthOf(UI.today()), start = E.monthOf(set.systemStart), months = [], m = start;
    while (m <= UI.shiftMonth(cur, 1) && months.length < 40) { months.push(m); m = UI.shiftMonth(m, 1); }
    var h = '<div class="sect">اليومية لكل شهر</div>' + months.map(function (m) { return numRow(UI.monthName(m), 'rate_' + m, (set.dailyRates || {})[m] || '', 'اليومية'); }).join('');
    h += '<div class="sect">الراتب والتوزيع</div>' + numRow('الراتب الشهري', 'set_salary', set.salary || '') + numRow('قسط السنوي الشهري', 'set_annualTransfer', set.annualTransfer || '') + '<div class="row"><span class="l">الميزانية السنوية المعتمدة<small>القسط × ١٢، تُحسب وحدها</small></span><span class="v"><b>' + f0(UI.annualTotal()) + '</b></span></div>' + numRow('سقف الاحتياط', 'set_reserveCap', set.reserveCap || '');
    h += '<div class="sect">بداية النظام</div><div class="row"><span class="l">لا تُقبل عمليات قبل</span><span class="v">' + UI.dateShort(set.systemStart) + '</span><input class="ov" type="date" id="set_systemStart" value="' + set.systemStart + '"></div>';
    return UI.page('الرقم اليومي والراتب', h, '<button class="cta" data-act="saveMoney">حفظ</button>');
  };
  S.settingsAccounts = function () {
    var s = UI.st, b = E.balances(s), pots = {};
    var h = '<div style="font-size:13px;color:#5b6475;margin:6px 0">الوعاء قد يمتد على عدة حسابات (مثل الاحتياط في بنك١ وبرق وSTC). علامة «مصدر دفع» تتحكم بظهور الحساب في «دفعت بـ». الأرصدة الافتتاحية تُدخل مرة واحدة ثم تُقفل.</div>';
    var order = ['monthly', 'annual', 'reserve', 'jars', 'future', 'loans'], any = false;
    order.forEach(function (pot) {
      var l = s.accounts.filter(function (a) { return a.pot === pot; }); if (!l.length) return;
      var tot = l.reduce(function (t, a) { return t + (b[a.id] || 0); }, 0);
      h += '<div class="sect">وعاء ' + UI.potNames[pot] + ' · ' + f2(E.riyal(tot)) + '</div>';
      l.forEach(function (a) {
        h += '<div class="card" style="padding:10px 14px"><div style="display:flex;justify-content:space-between;align-items:center"><b>' + esc(a.name) + (a.archived ? ' (مؤرشف)' : '') + '</b><span style="color:#5b6475">' + f2(E.riyal(b[a.id] || 0)) + '</span></div>' +
          '<div style="display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap"><button class="mini" data-go="accountEdit" data-p=\'{"id":"' + a.id + '"}\'>تفاصيل وتعديل</button><button class="mini ' + (UI.isPay(a) ? '' : 'sec') + '" data-act="togglePay" data-id="' + a.id + '">' + (UI.isPay(a) ? '✓ مصدر دفع' : 'ليس مصدر دفع') + '</button><button class="mini sec" data-act="archiveAcc" data-id="' + a.id + '">' + (a.archived ? 'تفعيل' : 'أرشفة') + '</button></div>' +
          openingBlock(a, 'افتتاحي', 'open_' + a.id) + '</div>';
      });
    });
    h += '<button class="item" data-go="accountNew"><span style="color:#1557b0">＋ حساب جديد</span></button>';
    var un = s.accounts.some(function (a) { return !a.locked; });
    return UI.page('الحسابات والأرصدة', h, un ? '<div style="display:flex;gap:8px"><button class="cta sec" data-act="saveAccounts">حفظ مؤقت</button><button class="cta" data-act="lockAccounts">اعتماد وقفل</button></div>' : '');
  };
  S.accountNew = function () {
    var D = UI.D; if (D.acpot == null) D.acpot = 'reserve'; if (D.acpay == null) D.acpay = false;
    var pots = Object.keys(UI.potNames).map(function (k) { return { v: k, t: UI.potNames[k] }; });
    return UI.page('حساب جديد', UI.err() + UI.rowText('اسم الحساب', 'acname', D.acname || '', 'مثال: برق') + UI.rowSel('الوعاء الذي يتبعه', 'acpot', pots, D.acpot) + UI.rowTog('مصدر دفع', 'acpay', D.acpay, 'يظهر في «دفعت بـ»') + numRow('الرصيد الافتتاحي', 'acopen', D.acopen || '', '0.00') + UI.openWarn, '<button class="cta" data-act="saveAccountNew">حفظ</button>');
  };
  S.settingsItems = function () {
    var s = UI.st, h = '';
    [['monthly', 'بنود شهرية'], ['annual', 'بنود سنوية']].forEach(function (g) {
      h += '<div class="sect">' + g[1] + '</div>' + s.items.filter(function (i) { return i.pot === g[0]; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (i) {
        return '<div class="row"><input class="inl" id="iname_' + i.id + '" value="' + esc(i.name) + '" style="width:54%;text-align:right">' + (g[0] === 'annual' ? (UI.budgetLocked(E.yearOf(UI.today())) ? '<span class="v" style="width:30%;direction:ltr;text-align:left" title="مقفلة">' + f0(E.annualBudgetOf(s, i, E.yearOf(UI.today()))) + '</span>' : '<input class="inl" id="ibud_' + i.id + '" inputmode="decimal" placeholder="الميزانية" value="' + esc(i.annualBudget || '') + '" style="width:30%;direction:ltr">') : '') + '<button class="mini sec" data-go="itemTags" data-p=\'{"id":"' + i.id + '"}\'>وسوم' + ((i.tags || []).length ? ' ' + (i.tags || []).length : '') + '</button><button class="mini sec" data-act="archiveItem" data-id="' + i.id + '">' + (i.archived ? 'تفعيل' : 'أرشفة') + '</button></div>';
      }).join('') + '<button class="item" data-act="addItem" data-pot="' + g[0] + '"><span style="color:#1557b0">＋ بند جديد</span></button>';
    });
    var alloc = s.items.filter(function (i) { return i.pot === 'annual' && !i.archived; }).reduce(function (t, i) { return t + (i.annualBudget || 0); }, 0);
    h = UI.err() + '<div class="card"><div style="display:flex;justify-content:space-between"><span>موزَّع على البنود السنوية</span><b>' + f0(alloc) + ' / ' + f0(UI.annualTotal()) + '</b></div><div style="font-size:13px;color:#5b6475">غير الموزَّع: ' + f0(UI.annualTotal() - alloc) + '. '+(UI.budgetLocked(E.yearOf(UI.today()))?'ميزانية السنة مقفلة. بند جديد يُموَّل من «نقل ميزانية بين بنود».':'ميزانية السنة لم تُقفل بعد.')+'</div></div>' + h;
    return UI.page('البنود', h, '<button class="cta" data-act="saveItems">حفظ</button>');
  };
  S.itemTags = function (p) {
    var s = UI.st, it = E.item(s, p.id), yr = E.yearOf(UI.today()), h = '';
    var ops = s.ops.filter(function (o) { return !o.voided && o.kind === 'expense' && o.itemId === it.id && E.yearOf(o.date) === yr; });
    h += '<div style="font-size:13px;color:#5b6475;padding:4px 2px 10px">وسوم «' + esc(it.name) + '». الاسم قابل للتعديل والعمليات القديمة تبقى مرتبطة به. الأرقام لسنة ' + UI.ar(yr) + '.</div>';
    if (it.pot === 'annual') h += '<button class="item" data-go="itemDues" data-p=\'{"id":"' + it.id + '"}\'><span>مواعيد الاستحقاق<div class="s">' + ((it.dues || []).length ? UI.ar(it.dues.length) + ' · تتكرر كل سنة' : 'لا شيء') + '</div></span>' + UI.ic('chev', 18) + '</button>';
    (it.tags || []).forEach(function (t) {
      var l = ops.filter(function (o) { return (o.tagIds || []).indexOf(t.id) >= 0; }), sum = l.reduce(function (a, o) { return a + o.amount; }, 0);
      h += '<div class="row"><input class="inl" id="tg_' + t.id + '" value="' + esc(t.name) + '" style="width:50%;text-align:right"><span class="v" style="width:30%">' + (l.length ? f0(sum) + ' · ' + UI.ar(l.length) : '—') + '</span><button class="mini sec" data-act="archiveTag" data-item="' + it.id + '" data-id="' + t.id + '">' + (t.archived ? 'إظهار' : 'إخفاء') + '</button></div>';
    });
    h += '<button class="item" data-act="addTagTo" data-id="' + it.id + '"><span style="color:#1557b0">＋ وسم جديد</span></button>';
    h += '<div class="sect">أغراضي وخدماتي</div><button class="item" data-go="itemEnt" data-p=\'{"id":"' + it.id + '"}\'><span>ما يُسأل عنه عند الإدخال<div class="s">' + (UI.entTypesOf(it).map(function (k) { return UI.ET[k]; }).join('، ') || 'لا شيء') + '</div></span>' + UI.ic('chev', 18) + '</button>';
    return UI.page('وسوم ' + it.name, h, '<button class="cta" data-act="saveTags" data-id="' + it.id + '">حفظ</button>');
  };
  S.exceptional = function () {
    var s = UI.st, yr = E.yearOf(UI.today()), l = s.ops.filter(function (o) { return !o.voided && o.kind === 'expense' && E.yearOf(o.date) === yr && E.burdenPot(s, o) === 'reserve'; }), tot = l.reduce(function (a, o) { return a + o.amount; }, 0);
    return UI.page('تقرير الاستثنائي', '<div class="card" style="display:flex;justify-content:space-between"><span>مجموع ما سُحب من الاحتياط</span><b>' + f2(tot) + '</b></div>' + (l.slice().reverse().map(function (o) { return '<div class="item"><span>' + esc(UI.itemName(o.itemId)) + '<div class="s">' + UI.dateShort(o.date) + (o.isExceptional ? ' · استثنائي' : ' · شراء كبير') + '</div></span><span class="amt">' + f2(o.amount) + '</span></div>'; }).join('') || '<div class="empty">لا شيء</div>'));
  };
  S.charter = function () {
    var h = '<div style="font-size:13px;color:#5b6475;margin:0 0 10px">الإصدار ' + CHARTER_VERSION + ' · يتحدّث مع كل تحديث للتطبيق.</div>';
    CHARTER.forEach(function (b) {
      if (b[0] === 'h2') h += '<div class="sect" style="font-size:17px;font-weight:700;margin-top:18px">' + esc(b[1]) + '</div>';
      else if (b[0] === 'h3') h += '<div style="font-weight:700;margin:12px 0 4px">' + esc(b[1]) + '</div>';
      else if (b[0] === 'li') h += '<div style="display:flex;gap:8px;margin:4px 0;line-height:1.7"><span>•</span><span>' + esc(b[1]) + '</span></div>';
      else h += '<div style="margin:6px 0;line-height:1.8">' + esc(b[1]) + '</div>';
    });
    return UI.page('سياسة الاستخدام', h);
  };
  S.about = function () {
    var h = '<div class="row"><span class="l">رقم الإصدار</span><span class="v">' + APP_VERSION + '</span></div><div class="row"><span class="l">صيغة البيانات</span><span class="v">' + Storage.SCHEMA + '</span></div>';
    h += '<div style="height:12px"></div><button class="cta sec" data-act="update">تحديث متاح؟</button><div style="font-size:13px;color:#5b6475;margin:8px 0">آخر التغييرات في ملف CHANGELOG.md على GitHub.</div>';
    return UI.page('عن التطبيق', h);
  };

  /* ---------- B8: حساباتي، تفاصيل الحساب، تفاصيل الحصالة ---------- */
  function accUsed(a) {
    var s = UI.st, id = a.id, ma = s.settings.mainAccount || {};
    return s.ops.some(function (o) { return o.accountId === id || o.fromAccountId === id || o.toAccountId === id; }) ||
      s.transfers.some(function (t) { return t.fromAccountId === id || t.toAccountId === id; }) ||
      Object.keys(ma).some(function (k) { return ma[k] === id; });
  }
  var PCOL = { monthly: '#1557b0', annual: '#e8801a', reserve: '#1f8f5a', jars: '#7a4fd0', future: '#0e8fa0', loans: '#8a6a45' };
  S.accountsView = function () {
    var s = UI.st, b = E.balances(s), h = '', groups = [], all = 0;
    ['monthly', 'annual', 'reserve', 'jars', 'future', 'loans'].forEach(function (pot) {
      var l = s.accounts.filter(function (a) { return a.pot === pot && !a.archived; }); if (!l.length) return;
      var tot = l.reduce(function (t, a) { return t + (b[a.id] || 0); }, 0); all += Math.max(0, tot); groups.push({ pot: pot, l: l, tot: tot });
    });
    groups.forEach(function (g, i) {
      var share = all > 0 ? Math.max(0, g.tot) / all * 100 : 0;
      h += '<div class="pgrp ' + (i % 2 ? 'alt' : '') + '" style="--c:' + PCOL[g.pot] + '"><div class="phead"><span class="pname"><i></i>' + esc(UI.potNames[g.pot]) + '</span><span class="ptot">' + f2(E.riyal(g.tot)) + '</span></div><div class="pbar"><b style="width:' + share.toFixed(1) + '%"></b></div><div class="pshare">' + UI.ar(Math.round(share)) + '٪ من الإجمالي · ' + UI.ar(g.l.length) + (g.l.length === 1 ? ' حساب' : ' حسابات') + '</div>' +
        g.l.map(function (a) { return '<button class="prow" data-go="accountEdit" data-p=\'{"id":"' + a.id + '"}\'><span>' + esc(a.name) + (UI.walletMark ? UI.walletMark(a) : '') + (UI.isPay(a) ? '<small>مصدر دفع</small>' : '') + '</span><span class="amt">' + f2(E.riyal(b[a.id] || 0)) + '</span></button>'; }).join('') + '</div>';
    });
    var arch = s.accounts.filter(function (a) { return a.archived; });
    if (arch.length) h += '<div class="sect">مؤرشفة</div>' + arch.map(function (a) { return '<button class="item" data-go="accountEdit" data-p=\'{"id":"' + a.id + '"}\'><span>' + esc(a.name) + '</span><span class="s">' + f2(E.riyal(b[a.id] || 0)) + '</span></button>'; }).join('');
    var total = groups.reduce(function (t, g) { return t + g.tot; }, 0);
    return UI.page('حساباتي', '<div class="ptotal"><span>إجمالي كل الأوعية</span><b>' + f2(E.riyal(total)) + '</b></div>' + h, '<button class="cta" data-go="accountNew">حساب جديد</button>');
  };
  /* الافتتاحي يتعدل لين أول إقفال أو جرد يشمل الحساب، وبعده التصحيح بتسوية رصيد بتاريخ يومها (الميثاق 6) */
  UI.sealedBy = function (a) { var l = E.seals(UI.st).filter(function (x) { return a.id in x.acc; }); return l.length ? l[l.length - 1] : null; };
  UI.openWarn = '<div style="font-size:12px;color:#b45309;margin:2px 0 6px">للمال اللي كان موجوداً وما تسجل. إذا جاء بتحويل من حساب ثاني فخله 0 وسجّل «تحويل».</div>';
  function openingBlock(a, label, id) {
    var sl = UI.sealedBy(a), isFx = a.cur && a.cur !== 'SAR';
    if (sl) return '<div class="row" style="margin-top:6px"><span class="l">الافتتاحي 🔒<small>' + (sl.inv ? 'معتمد بجرد ' : 'معتمد بإقفال ') + UI.monthName(sl.date.slice(0, 7)) + '</small></span><span class="v">' + f2(a.opening || 0) + '</span></div>' +
      (isFx ? '' : '<button class="mini sec" data-go="accountAdjust" data-p=\'{"id":"' + a.id + '"}\'>تسوية رصيد…</button>');
    if (a.locked) return '<div class="row" style="margin-top:6px"><span class="l">الافتتاحي 🔒</span><span class="v">' + f2(a.opening || 0) + '</span></div><button class="mini sec" data-act="unlockOpen" data-id="' + a.id + '">تعديل الافتتاحي…</button>';
    return numRow(label, id, a.opening || 0) + UI.openWarn;
  }
  S.accountAdjust = function (p) {
    var a = E.byId(UI.st.accounts, p.id); if (!a || !UI.sealedBy(a)) return UI.page('تسوية رصيد', '<div class="empty">غير متاحة</div>');
    var h = '<div class="card"><div style="display:flex;justify-content:space-between"><span>رصيد الدفتر</span><b>' + f2(E.riyal(E.balances(UI.st)[a.id] || 0)) + '</b></div></div>';
    h += numRow('الرصيد الفعلي', 'adj_actual', '', '') + UI.rowText('السبب', 'adj_why', '', 'مثال: رسوم بنك ما تسجلت');
    h += '<div style="font-size:12.5px;color:#5b6475;margin-top:8px">يتسجل الفرق «تسوية» بتاريخ اليوم، وما يدخل في مصروف أي بند. إذا تعرف العملية الناقصة فسجّلها هي بدل التسوية.</div>';
    return UI.page('تسوية ' + esc(a.name), h, '<button class="cta" data-act="adjSave" data-id="' + a.id + '">سجّل التسوية</button>');
  };
  UI.extra.adjSave = function (t) {
    var a = E.byId(UI.st.accounts, t.dataset.id); if (!a || !UI.sealedBy(a)) return;
    var raw = document.getElementById('adj_actual').value, why = document.getElementById('adj_why').value.trim();
    var v = UI.pf(raw); if (!String(raw).trim() || isNaN(v)) { UI.toast('اكتب الرصيد الفعلي'); return; }
    if (!why) { UI.toast('اكتب السبب'); return; }
    var d = E.cents(v) - (E.balances(UI.st)[a.id] || 0); if (!d) { UI.toast('الرصيد مطابق، ما فيه تسوية'); return; }
    if (!confirm('تسجيل تسوية ' + (d > 0 ? '+' : '−') + f2(E.riyal(Math.abs(d))) + ' على «' + a.name + '»؟')) return;
    var now = new Date().toISOString(), o = { id: E.newId('op'), kind: 'settlement', inv: true, manual: true, amount: E.riyal(Math.abs(d)), sign: d > 0 ? 1 : -1, date: UI.today(), accountId: a.id, note: why, createdAt: now, updatedAt: now, uploadedAt: '' };
    UI.st.ops.push(o); UI.sortOps();
    UI.save({ ops: [o] }).then(function () { UI.toast('سُجّلت التسوية'); UI.back(); });
  };
  S.accountEdit = function (p) {
    var s = UI.st, a = E.byId(s.accounts, p.id); if (!a) return UI.page('الحساب', '<div class="empty">غير موجود</div>');
    var b = E.balances(s), used = accUsed(a), h = UI.err();
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>الرصيد الآن</span><b>' + f2(E.riyal(b[a.id] || 0)) + '</b></div></div>';
    h += '<button class="cta sec" style="margin:8px 0" data-go="accountStatement" data-p=\'{"id":"' + a.id + '"}\'>كشف الحساب</button>';
    h += UI.rowText('الاسم', 'ae_name', a.name, 'اسم الحساب');
    if (used) h += '<div class="row"><span class="l">الوعاء<small>لا يتغير لحساب له حركات أو هو الحساب الرئيسي لوعاء. انقل الرصيد بتحويل إلى حساب في الوعاء الآخر.</small></span><span class="v">' + esc(UI.potNames[a.pot] || a.pot) + '</span></div>';
    else h += UI.rowSel('الوعاء', 'ae_pot', Object.keys(UI.potNames).map(function (k) { return { v: k, t: UI.potNames[k] }; }), a.pot);
    h += '<div class="row"><span class="l">مصدر دفع<small>يظهر في «دفعت بـ»</small></span><button class="mini ' + (UI.isPay(a) ? '' : 'sec') + '" data-act="togglePay" data-id="' + a.id + '">' + (UI.isPay(a) ? '✓ نعم' : 'لا') + '</button></div>';
    h += openingBlock(a, 'الرصيد الافتتاحي', 'ae_open');
    var foot = '<button class="cta" data-act="accSave" data-id="' + a.id + '">حفظ</button><button class="cta sec" data-act="archiveAcc" data-id="' + a.id + '">' + (a.archived ? 'تفعيل الحساب' : 'أرشفة الحساب') + '</button>';
    if (!used && Math.abs(b[a.id] || 0) < 1) foot += '<button class="cta danger" data-act="accDelete" data-id="' + a.id + '">حذف الحساب</button>';
    else h += '<div style="font-size:12.5px;color:#5b6475;margin-top:8px">الحذف متاح فقط لحساب بلا حركات ورصيده صفر. غير ذلك: أرشفة.</div>';
    return UI.page(esc(a.name), h, foot);
  };
  /* كشف الحساب: كل حركة أثّرت في رصيد الحساب مع الرصيد بعدها. أثر كل حركة يُحسب بدالة الأرصدة نفسها فلا يختلف الكشف عن الرصيد. */
  UI.ledger = function (s, id) {
    var a = E.byId(s.accounts, id), fx = !!(a.cur && a.cur !== 'SAR');
    var zero = s.accounts.map(function (x) { var c = Object.assign({}, x); c.opening = 0; c.openFx = 0; return c; });
    var rows = [];
    var one = function (ops, trs, ref) {
      var st = { accounts: zero, ops: ops, transfers: trs, settings: s.settings };
      var d = E.balances(st)[id] || 0, u = fx ? E.fxState(st, id).units : 0;
      if (d || u) rows.push({ d: d, u: u, date: ref.date, at: ref.at || '', op: ref.op, tr: ref.tr });
    };
    var touches = function (o) { return o.accountId === id || o.fromAccountId === id || o.toAccountId === id || o.kind === 'jarDeposit'; };
    s.ops.forEach(function (o) { if (!o.voided && touches(o)) one([o], [], { date: o.date, at: o.createdAt, op: o }); });
    s.transfers.forEach(function (t) { if (t.status === 'done' && (t.fromAccountId === id || t.toAccountId === id)) one([], [t], { date: t.doneDate || t.date || '', at: t.createdAt, tr: t }); });
    rows.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.at < y.at ? -1 : x.at > y.at ? 1 : 0; });
    var bal = Math.round((Number(a.opening) || 0) * 100), units = Number(a.openFx) || 0;
    rows.forEach(function (r) { bal += r.d; units = Math.round((units + r.u) * 10000) / 10000; r.bal = bal; r.units = units; });
    return { a: a, fx: fx, rows: rows, open: Number(a.opening) || 0, openFx: Number(a.openFx) || 0, end: bal, endUnits: units };
  };
  S.accountStatement = function (p) {
    var s = UI.st; if (!E.byId(s.accounts, p.id)) return UI.page('كشف الحساب', '<div class="empty">غير موجود</div>');
    var L = UI.ledger(s, p.id), a = L.a, D = UI.D;
    var money = function (c) { return f2(E.riyal(c)); };
    var sign = function (v, t) { return '<span dir="ltr">' + (v > 0 ? '+' : v < 0 ? '−' : '') + t + '</span>'; };
    var cur = function (u) { return '<bdi dir="ltr">' + f2(u) + ' ' + esc(a.cur) + '</bdi>'; };
    var h = '<div class="card"><div style="display:flex;justify-content:space-between"><span>الرصيد الآن</span><b>' + (L.fx ? cur(L.endUnits) + ' <span style="font-weight:400;font-size:13px">≈ ' + money(L.end) + ' ر.س</span>' : money(L.end)) + '</b></div></div>';
    var pend = s.transfers.filter(function (t) { return t.status === 'pending' && (t.fromAccountId === a.id || t.toAccountId === a.id); });
    if (pend.length) h += '<div class="sect">بانتظار «تم» (غير محسوبة في الرصيد)</div>' + pend.map(function (t) {
      var out = t.fromAccountId === a.id, o = out ? t.toAccountId : t.fromAccountId;
      return '<div class="row"><span class="l">' + (out ? 'إلى ' : 'من ') + esc(o ? UI.accName(o) : '—') + (t.label ? '<small>' + esc(t.label) + '</small>' : '') + '</span><span class="v">' + sign(out ? -1 : 1, f2(t.amount)) + '</span></div>';
    }).join('');
    var max = D.stmtAll ? L.rows.length : 150, list = L.rows.slice().reverse(), last = '';
    h += '<div class="sect">الحركات (الأحدث أولاً)</div>';
    list.slice(0, max).forEach(function (r) {
      if (r.date !== last) { last = r.date; h += '<div class="dsub" style="padding:8px 4px 0">' + (r.date ? UI.dateLong(r.date) : '—') + '</div>'; }
      var title, sub = '', oid = '';
      if (r.op) {
        var o = r.op; oid = o.id; title = UI.opTitle(o);
        if (o.kind === 'transfer') title = 'تحويل ' + (r.d < 0 || r.u < 0 ? 'إلى ' + esc(UI.accName(o.toAccountId)) : 'من ' + esc(UI.accName(o.fromAccountId)));
        sub = [o.supplier ? esc(o.supplier) : '', o.note ? esc(o.note) : ''].filter(Boolean).join(' · ');
      } else {
        var t = r.tr, ot = r.d < 0 ? t.toAccountId : t.fromAccountId;
        title = (t.reason === 'reimburse' ? 'تعويض ' : 'تحويل ') + (ot ? (r.d < 0 ? 'إلى ' : 'من ') + esc(UI.accName(ot)) : '');
        oid = t.sourceOpId && E.op(s, t.sourceOpId) ? t.sourceOpId : '';
        sub = t.label ? esc(t.label) : (oid ? UI.opTitle(E.op(s, oid)) : '');
      }
      var amt = (L.fx && r.u ? sign(r.u, cur(Math.abs(r.u))) + '<div class="s">' : '') + sign(r.d, money(Math.abs(r.d))) + (L.fx && r.u ? ' ر.س</div>' : '');
      h += (oid ? '<button class="item" data-go="opDetail" data-p=\'{"id":"' + oid + '"}\'>' : '<div class="item">') + '<span>' + title + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' +
        '<span style="text-align:left"><span class="amt' + (r.d > 0 ? ' in' : '') + '">' + amt + '</span><div class="s">الرصيد ' + (L.fx ? cur(r.units) : money(r.bal)) + '</div></span>' + (oid ? '</button>' : '</div>');
    });
    if (list.length > max) h += '<button class="cta sec" data-act="stmtAll">اعرض كل الحركات (' + UI.ar(list.length) + ')</button>';
    if (!list.length) h += '<div class="empty">لا حركات على هذا الحساب</div>';
    h += '<div class="row"><span class="l">الرصيد الافتتاحي<small>قبل أي حركة</small></span><span class="v">' + (L.fx ? cur(L.openFx) + ' <small>≈ ' + f2(L.open) + ' ر.س</small>' : f2(L.open)) + '</span></div>';
    return UI.page('كشف ' + esc(a.name), h);
  };
  UI.extra.stmtAll = function () { UI.D.stmtAll = true; UI.render(); };
  S.jarEdit = function (p) {
    var s = UI.st, j = E.byId(s.jars, p.id); if (!j) return UI.page('الحصالة', '<div class="empty">غير موجودة</div>');
    var i = E.jarInfo(s, j.id), h = UI.err();
    if (i.project) h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>المجمَّع</span><b>' + f2(i.contributed) + ' / ' + f2(j.target) + '</b></div><div class="bar"><i style="width:' + Math.min(100, i.contributed / j.target * 100) + '%"></i></div><div class="row"><span class="l">المسحوب (مشتريات المشروع)</span><span class="v">' + f2(i.drawn) + '</span></div><div class="row"><span class="l">المتاح</span><span class="v">' + f2(i.balance) + '</span></div></div>';
    else h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>الرصيد</span><b>' + f2(i.balance) + ' / ' + f2(j.target) + '</b></div><div class="bar"><i style="width:' + Math.min(100, i.balance / j.target * 100) + '%"></i></div></div>';
    h += UI.rowText('الاسم', 'je_name', j.name, 'اسم الحصالة') + numRow('السعر المستهدف', 'je_target', j.target) + numRow('القسط الشهري', 'je_inst', j.installment || 0);
    var dep = s.ops.filter(function (o) { return o.kind === 'jarDeposit' && o.jarId === j.id && !o.voided; }).sort(function (x, y) { return x.date < y.date ? 1 : -1; });
    if (dep.length) h += '<div class="sect">الإيداعات</div>' + dep.map(function (o) { return '<div class="row"><span class="l">' + UI.dateLong(o.date) + '</span><span class="v">' + f2(o.amount) + '</span></div>'; }).join('');
    if ((j.instHistory || []).length) h += '<div class="sect">تغيّرات القسط</div>' + j.instHistory.slice().reverse().map(function (x) { return '<div class="row"><span class="l">' + UI.dateLong(x.date) + '</span><span class="v">' + f2(x.from) + ' ← ' + f2(x.to) + '</span></div>'; }).join('') + '<div class="s" style="font-size:12.5px;color:#5b6475;margin:6px 4px">القسط الجديد يسري من إقفال الشهر التالي، والتحويل المعلّق الذي حُسب قبل التعديل يبقى كما هو.</div>';
    return UI.page(esc(j.name), h, '<button class="cta" data-act="jarSave" data-id="' + j.id + '">حفظ</button>');
  };
  var xv = function (id) { var e = document.getElementById(id); return e ? e.value : ''; };
  var xfail = function (errs) { UI.cur.err = errs; UI.render(); };
  UI.extra.accSave = function (t) {
    var s = UI.st, a = E.byId(s.accounts, t.dataset.id), n = xv('ae_name').trim(), errs = [];
    if (!n) errs.push('اكتب اسم الحساب.');
    if (s.accounts.some(function (x) { return x.id !== a.id && x.name === n; })) errs.push('يوجد حساب بهذا الاسم.');
    if (errs.length) return xfail(errs);
    a.name = n; var pe = document.getElementById('ae_pot'); if (pe && !accUsed(a)) a.pot = pe.value;
    var oe = document.getElementById('ae_open'); if (oe && !a.locked && !UI.sealedBy(a)) { var v = UI.pf(oe.value); a.opening = isNaN(v) ? 0 : v; }
    UI.save({ accounts: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };
  UI.extra.accDelete = function (t) {
    var s = UI.st, a = E.byId(s.accounts, t.dataset.id); if (!a || accUsed(a) || Math.abs(E.balances(s)[a.id] || 0) >= 1) return;
    if (!confirm('حذف «' + a.name + '» نهائياً؟')) return;
    s.accounts = s.accounts.filter(function (x) { return x.id !== a.id; });
    UI.store.deleteIds('accounts', [a.id]).then(function () { UI.toast('حُذف'); UI.back(); });
  };
  UI.extra.jarSave = function (t) {
    var s = UI.st, j = E.byId(s.jars, t.dataset.id), n = xv('je_name').trim(), tg = UI.pf(xv('je_target')), ins = UI.pf(xv('je_inst')), errs = [], bal = E.jarInfo(s, j.id).balance;
    if (!n) errs.push('اكتب اسم الحصالة.');
    if (isNaN(tg) || tg <= 0) errs.push('اكتب سعراً صحيحاً.'); else if (tg < bal && j.kind !== 'project') errs.push('السعر أقل من الرصيد الحالي ' + f2(bal) + '.');
    if (isNaN(ins) || ins < 0) errs.push('القسط غير صحيح.');
    if (errs.length) return xfail(errs);
    if (ins !== (j.installment || 0)) { j.instHistory = j.instHistory || []; j.instHistory.push({ date: UI.today(), from: j.installment || 0, to: ins }); }
    j.name = n; j.target = tg; j.installment = ins;
    UI.save({ jars: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };
})();
