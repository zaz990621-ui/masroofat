(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2;
  var KIND = { expense: 'مصروف', refund: 'مرتجع', income: 'دخل', transfer: 'تحويل', loan: 'سلفة', loanRepayment: 'سداد سلفة', debt: 'استلمت مبلغاً', debtPayment: 'سداد دين', debtForgive: 'إسقاط دين', settlement: 'تسوية إقفال', jarDeposit: 'إيداع حصالة' };
  var INFLOW = { refund: 1, income: 1, loanRepayment: 1, debt: 1 };

  /* السداد والإسقاط يرجعان لقيد الدين، ومنه للفاتورة الأصلية (للعرض فقط) */
  function debtRef(o) {
    if (o.kind !== 'debtPayment' && o.kind !== 'debtForgive') return null;
    var d = o.originalOpId && E.op(UI.st, o.originalOpId); if (!d) return null;
    var x = d.expenseOpId ? E.op(UI.st, d.expenseOpId) : null;
    return { d: d, exp: x, who: (x && x.supplier) || (d.personId ? UI.personName(d.personId) : '') };
  }
  function opTitle(o) {
    var r = debtRef(o);
    if (o.kind === 'settlement' && o.manual) return 'تسوية رصيد';
    if (r) return (r.exp ? (o.kind === 'debtPayment' ? 'سداد' : 'إسقاط') + ' · ' + UI.itemName(r.exp.itemId) : KIND[o.kind]) + (r.who ? ' · ' + esc(r.who) : '');
    if (o.itemId) return UI.itemName(o.itemId);
    if (o.kind === 'jarDeposit') return 'إيداع في «' + esc((E.byId(UI.st.jars, o.jarId) || {}).name) + '»';
    if (o.personId && (o.kind === 'loan' || o.kind === 'loanRepayment' || o.kind === 'debt' || o.kind === 'debtPayment')) return KIND[o.kind] + ' · ' + esc(UI.personName(o.personId));
    return KIND[o.kind] || o.kind;
  }
  UI.opTitle = opTitle;
  function opSub(o) {
    var b = [];
    if (o.kind === 'refund') b.push('مرتجع');
    if (o.supplier) b.push(esc(o.supplier)); else if (o.kind === 'expense' && o.personId) b.push(esc(UI.personName(o.personId)));
    if (o.kind === 'expense' && UI.forAll(o).length) b.push(esc(UI.forNames(UI.forAll(o))));
    if (o.ctx && o.ctx !== 'بيت') b.push(UI.esc(o.ctx));
    var tg = UI.tagNames(o); if (tg.length) b.push(tg.map(esc).join('، '));
    if (!o.itemId) {   /* «أخرى»: من أين وإلى أين */
      var nm = function (id) { return esc(UI.accName(id)); }, w = '';
      if (o.fromAccountId || o.toAccountId) w = [o.fromAccountId ? 'من ' + nm(o.fromAccountId) : '', o.toAccountId ? 'إلى ' + nm(o.toAccountId) : ''].filter(Boolean).join(' ');
      else if (o.accountId && !o.documentOnly) w = (o.kind === 'settlement' ? '' : INFLOW[o.kind] ? 'إلى ' : 'من ') + nm(o.accountId);
      if (w) b.push(w);
    }
    if (o.note) b.push(esc(o.note));
    return b.join(' · ');
  }
  /* «لم يُدفع» يظهر ما دام على العملية متبقٍّ. وقيد الدين نفسه داخلي لا يُعرض في الشهري والسنوي حتى لا يبان المصروف مرتين. */
  function unpaid(o) { var d = UI.st.ops.filter(function (x) { return x.kind === 'debt' && x.expenseOpId === o.id && !x.voided; })[0]; return !d || E.debtOutstanding(UI.st, d) > 0; }
  function opRow(o) {
    var tags = '';
    if (o.documentOnly) tags += '<span class="pill">توثيق</span>';
    if (o.onCredit && unpaid(o)) tags += '<span class="pill">لم يُدفع</span>';
    if (o.isExceptional) tags += '<span class="pill">استثنائي</span>';
    if (o.fileId) tags += '<span class="pill" style="background:#e8f0fe;color:#1557b0">' + (o.tripCharge ? 'ميزانية السفر' : 'رحلة') + '</span>';
    if (o.att && o.att.length) tags += '<span class="pill">📎</span>';
    if (o.voided) tags += '<span class="pill v">ملغاة</span>';
    var amt = o.kind === 'settlement' ? o.sign * o.amount : o.amount, plus = INFLOW[o.kind] || (o.kind === 'settlement' && o.sign > 0);
    return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\' style="' + (o.voided ? 'opacity:.55' : '') + '"><span>' + opTitle(o) + tags + '<div class="s">' + opSub(o) + '</div></span><span class="amt ' + (plus ? 'in' : '') + '">' + (plus ? '+' : '') + f2(amt) + '</span></button>';
  }
  /* نص إضافي للبحث: أسماء الوسوم ووصف سطور التفاصيل واسم السيارة */
  UI.opExtraText = function (o) {
    var it = E.item(UI.st, o.itemId), t = [];
    (o.tagIds || []).forEach(function (id) { var g = it && (it.tags || []).filter(function (x) { return x.id === id; })[0]; if (g) t.push(g.name); });
    (o.details || []).forEach(function (d) { if (d.desc) t.push(d.desc); if (d.tagId && it) { var g = (it.tags || []).filter(function (x) { return x.id === d.tagId; })[0]; if (g) t.push(g.name); } });
    if (o.carId) { var c = (UI.st.settings.cars || []).filter(function (x) { return x.id === o.carId; })[0]; if (c) t.push(c.name); }
    if (o.entityId && UI.entName) t.push(UI.entName(o.entityId));
    return t.join(' ');
  };
  function matches(o, q) { return !q || (opTitle(o) + ' ' + (o.note || '') + ' ' + (o.desc || '') + ' ' + (o.rawNote || '') + ' ' + (o.supplier || '') + ' ' + o.amount + ' ' + o.date + ' ' + (o.personId ? UI.personName(o.personId) : '') + ' ' + UI.forNames(UI.forAll(o)) + ' ' + UI.opExtraText(o)).toLowerCase().indexOf(String(q).toLowerCase()) >= 0; }
  function tabs(cur) { return '<div class="seg">' + [['monthly', 'شهري'], ['annual', 'سنوي'], ['other', 'أخرى']].map(function (t) { return '<button data-hist="' + t[0] + '" class="' + (cur === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>'; }

  /* إبراز كلمة البحث داخل نص الصف فقط (لا داخل الوسوم) */
  function hl(html, q) {
    var re = new RegExp('(' + esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
    return html.replace(/(<[^>]*>)|([^<]+)/g, function (m, tag, txt) { return tag ? tag : txt.replace(re, '<mark>$1</mark>'); });
  }
  /* البحث: نطاق (الشهر/السنة/كل الأرشيف)، العدد والمجموع فوق، النتائج مجمّعة بالشهور */
  function searchView(H, q) {
    var s = UI.st, sc = H.scope || 'all', ym = H.month, yr = ym.slice(0, 4), from = '0000-00-00', to = '9999-99-99';
    if (sc === 'month') { from = ym + '-01'; to = ym + '-31'; } else if (sc === 'year') { from = yr + '-01-01'; to = yr + '-12-31'; }
    var ents = [], ql = q.toLowerCase();
    s.ops.forEach(function (o) {
      if (o.date < from || o.date > to || (o.voided && !H.showVoid) || !matches(o, q)) return;
      var a = o.kind === 'expense' ? o.amount : o.kind === 'refund' ? -o.amount : 0;
      ents.push({ d: o.date, a: a, row: opRow(o) });
    });
    if (UI.arcFind) UI.arcFind(q, from, to).forEach(function (o) { ents.push({ d: o.date, a: (UI.arcSign[o.kind] || 0) * o.amount, row: UI.arcRow(o) }); });
    ents.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
    var tot = ents.reduce(function (t, x) { return t + x.a; }, 0), bym = {};
    ents.forEach(function (x) { var k = x.d.slice(0, 7); (bym[k] = bym[k] || { v: 0, l: [] }); bym[k].v += x.a; bym[k].l.push(x); });
    var mk = Object.keys(bym).sort().reverse(), op = H.sopen || {}, single = mk.length === 1;
    var chips = '<div class="chips">' + [['month', 'هذا الشهر'], ['year', 'هذه السنة'], ['all', 'كل الأرشيف']].map(function (c) { return '<button class="chip' + (sc === c[0] ? ' on' : '') + '" data-act="sscope" data-s="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>';
    var h = chips + '<div class="card" style="display:flex;justify-content:space-between;align-items:center"><span><b>' + UI.ar(ents.length) + '</b> نتيجة لـ «' + esc(q) + '»</span><span>المجموع <b>' + f2(tot) + '</b></span></div>';
    if (!ents.length) return h + '<div class="empty">لا نتائج. جرّب «كل الأرشيف» أو كلمة أقصر.</div>';
    return h + mk.map(function (k) {
      var m = bym[k], open = single || !!op[k], body = '';
      if (open) { var last = ''; m.l.slice(0, 300).forEach(function (x) { if (x.d !== last) { last = x.d; body += '<div class="dsub" style="padding:8px 14px 0">' + UI.dateLong(x.d) + '</div>'; } body += hl(x.row, q); }); if (m.l.length > 300) body += '<div class="dsub" style="padding:8px 14px">أعرض أحدث ٣٠٠ من ' + UI.ar(m.l.length) + '، ضيّق البحث لرؤية الباقي.</div>'; }
      return '<div class="dcard mcard' + (open ? ' open' : '') + '"><div class="mhead" data-act="sopen" data-m="' + k + '"><div><b>' + UI.monthName(k) + '</b><div class="dsub">' + UI.ar(m.l.length) + ' نتيجة</div></div><span class="dnet" style="color:#14213d">' + f2(m.v) + '</span></div>' + body + '</div>';
    }).join('');
  }

  S.history = function (p) {
    var s = UI.st, H = UI.H = UI.H || { tab: 'monthly', month: E.monthOf(UI.today()), q: '', search: false };
    var q = (H.q || '').trim(), h = '';
    var head = '<div class="top"><button class="ibtn" data-act="back">' + UI.ic('back', 26) + '</button><h1>السجل</h1><button class="ibtn" data-act="toggleSearch" aria-label="بحث">' + UI.ic('search', 24) + '</button></div>';
    var ym = H.month, vcount = s.ops.filter(function (o) { return o.voided && E.monthOf(o.date) === ym; }).length, ops = s.ops.filter(function (o) { return E.monthOf(o.date) === ym && (H.showVoid || !o.voided); });
    h += tabs(H.tab);
    if (H.search) h += '<input class="field" id="hq" placeholder="ابحث باسم البند أو المورّد أو الملاحظة" value="' + esc(H.q) + '">';
    if (H.search && q) return '<div class="page ' + (H.tab === 'annual' ? 'pot-annual' : H.tab === 'other' ? 'pot-off' : 'pot-monthly') + '">' + head + '<div class="body">' + h + searchView(H, q) + '</div></div>';
    var yr = Number(ym.slice(0, 4));
    h += '<div style="display:flex;align-items:center;justify-content:space-between"><button class="ibtn" data-hist-m="-1" aria-label="السابق">' + UI.ic('next', 22) + '</button><div style="text-align:center"><div style="font-size:18px;font-weight:600">' + (H.tab === 'annual' ? UI.ar(yr) : UI.monthName(ym)) + '</div></div><button class="ibtn" data-hist-m="1" aria-label="التالي">' + UI.ic('prev', 22) + '</button></div>';
    if (H.tab === 'monthly') {
      var dn = E.dailyNumber(s, ym + '-' + String(E.daysInMonth(ym)).padStart(2, '0'));
      var cl = E.closeOf(s, ym);
      if (dn.ok) h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>صُرف</span><span><b>' + f0(dn.spent) + '</b> <span style="color:#5b6475">/ ' + f0(dn.ceiling) + '</span></span></div><div class="bar"><i style="width:' + Math.max(0, Math.min(100, dn.spent / dn.ceiling * 100)) + '%"></i></div><div style="display:flex;justify-content:space-between;font-size:13px;color:#5b6475"><span>اليومية ' + f0(dn.rate) + ' × ' + UI.ar(dn.days) + ' يوماً</span><span>' + (cl ? 'مُقفل' : ym === E.monthOf(UI.today()) ? 'الشهر الحالي · مفتوح' : 'مفتوح') + '</span></div></div>';
      else h += '<div class="card" style="font-size:14px">لم يُحدَّد الرقم اليومي لهذا الشهر.</div>';
      var list = ops.filter(function (o) { if (o.kind === 'debt') return false; var it = o.itemId && E.item(s, o.itemId); return (it && it.pot === 'monthly') || ((o.kind === 'expense' || o.kind === 'refund') && E.burdenPot(s, o) === 'monthly') || (o.kind === 'settlement' && (!o.inv || ((E.byId(s.accounts, o.accountId) || {}).pot === 'monthly'))); }).filter(function (o) { return matches(o, q); });
      var days = {}; list.forEach(function (o) { (days[o.date] = days[o.date] || []).push(o); });
      var keys = Object.keys(days).sort().reverse();
      h += keys.map(function (d, idx) {
        var c = UI.closeOf(d), pc = E.dayOf(d) > 1 ? UI.closeOf(UI.addDays(d, -1)) : null;
        /* الترويسة من عمليات اليوم نفسها (لا من فرق رقمين محفوظين): الحد − ما صُرف، فتصح حسابياً دائماً */
        var rate = c ? c.rate : null, sp = 0;
        days[d].forEach(function (o) {
          if (o.documentOnly || o.voided) return;
          if (o.kind === 'settlement') { if (!o.inv) sp -= o.sign * Math.round(o.amount * 100) / 100; return; }
          if (E.burdenPot(s, o) !== 'monthly') return;
          if (o.kind === 'expense') sp += o.amount; else if (o.kind === 'refund') sp -= o.amount;
        });
        sp = Math.round(sp * 100) / 100;
        var net = c ? Math.round((rate - sp) * 100) / 100 : null;
        var nt = net == null ? '' : '<span class="dnet ' + (net < -0.004 ? 'neg' : 'pos') + '">' + (net < -0.004 ? 'عجز ' + f2(Math.abs(net)) : 'فائض ' + f2(net)) + '</span>';
        var sub = c ? '<div class="dsub">متاح ' + f2(c.n + sp) + ' · صُرف ' + f2(sp) + '</div>' : '';
        var gap = (c && pc) ? Math.round((c.n - (pc.n + rate - sp)) * 100) / 100 : 0;
        var gapHtml = Math.abs(gap) > 0.004 ? '<div class="dwarn">أثر تعويضات أو إدخالات متأخرة على أيام سابقة: ' + (gap > 0 ? '+' : '−') + f2(Math.abs(gap)) + '</div>' : '';
        var ft = c ? '<div class="dayft"><span>' + (c.frozen ? '🔒 أُغلق اليوم على' : 'حتى الآن') + '</span><b class="' + (c.n < 0 ? 'neg' : '') + '">' + f2(c.n) + '</b></div>' + gapHtml + (c.moved ? '<div class="dwarn">تغيّر بعد الإغلاق: الآن ' + f2(c.now) + ' (تعديل أو تعويض)</div>' : '') + '<button class="mini sec" data-go="dayDetail" data-p=\'{"date":"' + d + '"}\' style="margin:6px 0 2px">تفصيل الرقم</button>' : '';
        return '<details class="dcard ' + (net != null && net < -0.004 ? 'def' : 'sur') + '"' + (idx < 3 ? ' open' : '') + '><summary><div><b>' + UI.dateLong(d) + '</b>' + sub + '</div>' + nt + '</summary>' + days[d].slice().reverse().map(opRow).join('') + ft + '</details>';
      }).join('') || '<div class="empty">' + (q ? 'لا نتائج في هذا الشهر لـ «' + esc(q) + '». البحث هنا في شهر واحد، وللأرشيف «الأرشيف» من القائمة.' : 'لا مصروفات في هذا الشهر') + '</div>';
    } else if (H.tab === 'annual') {
      var yops = s.ops.filter(function (o) { return E.yearOf(o.date) === yr && o.itemId && o.kind !== 'debt' && (H.showVoid || !o.voided) && matches(o, q); });
      var total = 0, btotal = 0, atotal = 0, amissing = 0, chips = [], aids = {};
      s.items.filter(function (i) { return i.pot === 'annual' || i.pot === 'offBudget'; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).forEach(function (it) {
        var l = yops.filter(function (o) { return E.chargeItemId(s, o) === it.id; });
        var ar = E.annualRemaining(s, it.id, yr), used = ar ? ar.used : l.reduce(function (a, o) { return a + (o.voided ? 0 : (o.kind === 'refund' ? -o.amount : o.amount)); }, 0);
        var bud = ar ? ar.budget : 0;
        if (ar) { total += used; btotal += bud; atotal += ar.archive || 0; amissing += ar.archiveMissing || 0; }
        if (!l.length) return; aids[it.id] = 1;
        chips.push('<button class="chip' + (H.aitem === it.id ? ' on' : '') + '" data-act="aitem" data-i="' + it.id + '">' + esc(it.name) + ' · ' + f0(used) + '</button>');
      });
      var den = btotal || UI.annualTotal();
      h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>صُرف من ميزانية السنة</span><span><b>' + f0(total) + '</b> <span style="color:#5b6475">/ ' + f0(den) + '</span></span></div><div class="bar"><i style="width:' + Math.min(100, total / (den || 1) * 100) + '%"></i></div><div style="font-size:13px;color:#5b6475">' + (atotal ? 'يشمل ' + f0(atotal) + ' مما موّله السنوي في الأرشيف (يناير–نوفمبر). ' : '') + 'ما موّله الادخار لا يدخل ميزانية السنوي.' + (amissing ? ' <b style="color:#b3261e">الأرشيف لا يحمل بيانات الدعم لـ ' + UI.ar(amissing) + ' عملية: الإعدادات ← أدوات الاستيراد ← تحديث الدعم في الأرشيف.</b>' : '') + '</div></div>';
      var tcv = E.tripCover(s, yr); if (tcv > 0) h += '<div class="item"><span>مأخوذ من الاحتياط لتجاوز السفر<div class="s">يُحسب من تحويلات التعويض</div></span><span class="amt">' + f2(tcv) + '</span></div>';
      h += '<button class="item" data-go="exceptional"><span>تقرير الاستثنائي<div class="s">ما سُحب من الاحتياط هذه السنة</div></span>' + UI.ic('chev', 18) + '</button>';
      var ents = [];
      yops.forEach(function (o) { var ci = E.chargeItemId(s, o); if (!aids[ci] || E.burdenPot(s, o) === 'monthly') return; ents.push({ d: o.date, a: o.voided ? 0 : o.kind === 'refund' ? -o.amount : o.amount, n: UI.itemName(ci), row: opRow(o) }); });
      if (UI.arcAnnual) UI.arcAnnual(yr, q).forEach(function (o) { ents.push({ d: o.date, a: UI.arcSign[o.kind] * o.amount, n: o.item || '—', row: UI.arcRow(o) }); });
      var inames = {}; ents.forEach(function (x) { inames[x.n] = (inames[x.n] || 0) + x.a; });
      var inl = Object.keys(inames).sort(function (a, b) { return inames[b] - inames[a]; });
      var sel = ents.filter(function (x) { return !H.aitem || x.n === H.aitem; }).sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : 0; });
      var bym = {}; sel.forEach(function (x) { var k = x.d.slice(0, 7); (bym[k] = bym[k] || { v: 0, l: [] }); bym[k].v += x.a; bym[k].l.push(x); });
      var mk = Object.keys(bym).sort().reverse(), op = H.aopen || {}, SH = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'], mx = 1;
      mk.forEach(function (k) { mx = Math.max(mx, Math.abs(bym[k].v)); });
      if (inl.length) h += '<div class="chips sc"><button class="chip' + (!H.aitem ? ' on' : '') + '" data-act="aitem" data-i="">الكل</button>' + inl.map(function (n) { return '<button class="chip' + (H.aitem === n ? ' on' : '') + '" data-act="aitem" data-i="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>';
      var strip = '';
      for (var mi = 1; mi <= 12; mi++) { var ym2 = yr + '-' + String(mi).padStart(2, '0'), b2 = bym[ym2], hh = b2 ? Math.max(4, Math.round(Math.abs(b2.v) / mx * 60)) : 3;
        strip += '<button class="mcol' + (op[ym2] ? ' on' : '') + '"' + (b2 ? ' data-act="amonth" data-m="' + ym2 + '"' : ' disabled') + '><span class="mv">' + (b2 ? (Math.abs(b2.v) >= 1000 ? UI.ar(Math.round(b2.v / 100) / 10) + 'k' : UI.ar(Math.round(b2.v))) : '') + '</span><span class="mbar" style="height:' + hh + 'px' + (b2 ? '' : ';opacity:.25') + '"></span><span class="ml">' + SH[mi - 1] + '</span></button>'; }
      h += '<div class="mstrip">' + strip + '</div>';
      h += mk.map(function (k) {
        var m = bym[k], open = !!op[k], body = '';
        if (open) { var last = ''; m.l.forEach(function (x) { if (x.d !== last) { last = x.d; body += '<div class="dsub" style="padding:8px 14px 0">' + UI.dateLong(x.d) + '</div>'; } body += x.row; }); }
        return '<div class="dcard mcard' + (open ? ' open' : '') + '"><div class="mhead" data-act="amonth" data-m="' + k + '"><div><b>' + UI.monthName(k) + '</b><div class="dsub">' + UI.ar(m.l.length) + ' عملية' + (H.aitem ? ' · ' + esc(H.aitem) : '') + '</div></div><span class="dnet" style="color:#9a4f0a">' + f2(m.v) + '</span></div>' + body + '</div>';
      }).join('') || '<div class="empty">لا مصروفات سنوية في هذه السنة</div>';
    } else {
      var oth = ops.filter(function (o) { return !o.itemId && matches(o, q); }).slice().reverse();
      h += '<div style="height:8px"></div>' + (oth.map(opRow).join('') || '<div class="empty">لا عمليات أخرى (تحويلات، دخل، سلف…)</div>');
    }
    if (UI.archHist && !(H.tab === 'annual' && !q)) h += UI.archHist(H.tab, ym, yr, q);
    if (vcount) h += '<button class="mini sec" data-act="toggleVoided" style="margin:18px auto 0;display:block">' + (H.showVoid ? 'إخفاء الملغاة' : 'إظهار الملغاة (' + UI.ar(vcount) + ')') + '</button>';
    return '<div class="page ' + (H.tab === 'annual' ? 'pot-annual' : H.tab === 'other' ? 'pot-off' : 'pot-monthly') + '">' + head + '<div class="body">' + h + '</div></div>';
  };

  /* تفصيل رقم اليوم: ما الذي صنع الرقم كما كان عند نهاية اليوم، وما أُدخل بعده */
  S.dayDetail = function (p) {
    var s = UI.st, d = p.date, ym = d.slice(0, 7), A = UI.asOf(d), base = E.dailyNumber(A, d), now = E.dailyNumber(s, d);
    if (!base.ok) return UI.page('تفصيل الرقم', '<div class="empty">لا رقم يومي لهذا الشهر</div>');
    var cut = new Date(d + 'T23:59:59.999+03:00').toISOString(), rows = '';
    var R = function (l, v, c) { rows += '<div class="row"><span class="l">' + l + '</span><span class="v"' + (c ? ' style="color:' + c + '"' : '') + '>' + v + '</span></div>'; };
    function without(st, fn) { var o2 = Object.assign({}, st); fn(o2); return E.dailyNumber(o2, d).number; }
    function lines(st, num, filterOp) {
      var out = [];
      st.ops.forEach(function (o) {
        if (o.voided || E.monthOf(o.date) !== ym || o.date > d || !filterOp(o)) return;
        var dl = Math.round((num - without(st, function (x) { x.ops = st.ops.filter(function (y) { return y !== o; }); })) * 100) / 100;
        if (Math.abs(dl) > 0.004) out.push({ t: opTitle(o) + ' · ' + UI.dateLong(o.date), v: -dl });
      });
      return out;
    }
    var sp = lines(A, base.number, function () { return true; });
    var pend = [];
    A.transfers.forEach(function (t) {
      if (t.status !== 'pending') return;
      var dl = Math.round((base.number - without(A, function (x) { x.transfers = A.transfers.filter(function (y) { return y !== t; }); })) * 100) / 100;
      if (Math.abs(dl) > 0.004) { var so = t.sourceOpId && E.op(s, t.sourceOpId); pend.push({ t: (so ? opTitle(so) + ' · ' + UI.dateLong(so.date) : 'تحويل'), v: -dl }); }
    });
    R('السقف اليومي × ' + UI.ar(base.day), f2(base.rate * base.day));
    sp.forEach(function (x) { R(x.t, '− ' + f2(x.v)); });
    if (pend.length) rows += '<div class="sect">تعويضات معلّقة تُخصم من الرقم</div>';
    pend.forEach(function (x) { R(x.t, '− ' + f2(x.v), '#9a4f0a'); });
    rows += '<div class="sect">الرقم عند نهاية اليوم</div>';
    R('حسب حالة التعويضات وقتها', f2(base.number));
    var fz = (s.settings.dayClose || {})[d]; if (fz) R('المحفوظ في التطبيق', f2(fz.n));
    R('الآن بكل البيانات الحالية', f2(now.number));
    return UI.page('تفصيل رقم ' + UI.dateLong(d), rows, '<button class="cta sec" data-act="rebuildNow">إعادة بناء أرقام كل الأيام</button>');
  };

  S.opDetail = function (p) {
    var s = UI.st, o = E.op(s, p.id); if (!o) return UI.page('العملية', '<div class="empty">غير موجودة</div>');
    var it = o.itemId && E.item(s, o.itemId), rows = '';
    var R = function (l, v) { if (v) rows += '<div class="row"><span class="l">' + l + '</span><span class="v">' + v + '</span></div>'; };
    rows += (it ? '<div class="ico">' + UI.itemIcon(it.name, 44) + '</div>' : '') + '<div class="bigamt sr">' + f2(o.kind === 'settlement' ? o.sign * o.amount : o.amount) + '</div>';
    R('النوع', o.manual ? 'تسوية رصيد' : KIND[o.kind]); if (it) R('البند', esc(it.name) + ' · ' + (UI.potLabel[it.pot] || ''));
    R('التاريخ', UI.dateLong(o.date) + ' ' + UI.ar(o.date.slice(0, 4)));
    if (o.accountId && !o.documentOnly) R('الحساب', esc(UI.accName(o.accountId)));
    if (o.fx > 0) { var fc = o.cur || (E.account(UI.st, o.accountId || o.toAccountId || o.fromAccountId) || {}).cur || ''; R('المبلغ بالعملة', (UI.curSym ? UI.curSym(fc) : fc) + ' ' + esc(String(o.fx))); }
    if (o.orig && o.orig.amt > 0) R('المبلغ الأصلي', (UI.curSym ? UI.curSym(o.orig.cur) : o.orig.cur) + ' ' + esc(String(o.orig.amt)) + ' · السعر الفعلي ' + (o.amount / o.orig.amt).toPrecision(4) + ' ر.س');
    if (o.fromAccountId) R('من', esc(UI.accName(o.fromAccountId))); if (o.toAccountId) R('إلى', esc(UI.accName(o.toAccountId)));
    R('الجهة', UI.partyLink(o));
    var go = function (id, t) { return ' <button class="mini sec" data-go="opDetail" data-p=\'{"id":"' + id + '"}\'>' + t + '</button>'; };
    var ref = debtRef(o);
    if (ref) {
      if (ref.exp) R('البند', esc(UI.itemName(ref.exp.itemId)));
      R('المستلم', esc(ref.who));
      var src = ref.exp || ref.d;
      R(ref.exp ? 'تاريخ الفاتورة' : 'تاريخ الدين', UI.dateShort(src.date) + go(src.id, ref.exp ? 'افتح الفاتورة' : 'افتح'));
    }
    if (o.kind === 'expense' && UI.forAll(o).length) R('لمن', esc(UI.forNames(UI.forAll(o))));
    if (o.isExceptional) R('استثنائي', 'من الاحتياط'); if (o.paidMonthly) R('التمويل', 'من الشهري بلا تعويض (2026)'); if (o.convertedToLoanId) R('الحالة', 'حُوّلت إلى سلفة'); if (o.documentOnly) R('توثيق فقط', 'لا يمس الأرصدة'); if (o.onCredit) { if (unpaid(o)) R('لم يُدفع', 'دين قائم'); else R('الدفع', 'سُدّد'); }
    if (o.onCredit) s.ops.filter(function (x) { return x.kind === 'debt' && x.expenseOpId === o.id && !x.voided; }).forEach(function (d) {
      s.ops.filter(function (x) { return x.kind === 'debtPayment' && x.originalOpId === d.id && !x.voided; }).forEach(function (x) {
        R('سداد ' + f2(x.amount), UI.dateShort(x.date) + (x.accountId ? ' · ' + esc(UI.accName(x.accountId)) : '') + go(x.id, 'افتح'));
      });
    });
    if (o.fileId) { var tf = E.byId(UI.st.files || [], o.fileId); if (tf && tf.kind === 'trip') { R('الرحلة', esc(tf.name)); R('يُحمَّل على', o.tripCharge ? 'ميزانية السفر' : o.isExceptional ? 'الاحتياط' : 'بندها'); } }
    if (o.ctx) R('مع من', esc(o.ctx));
    var tgs = UI.tagNames(o); if (tgs.length) R('الوسوم', tgs.map(esc).join('، '));
    if (o.details && o.details.length) R('التفاصيل', o.details.map(function (d, di) { return esc(d.desc || '—') + (d.tagId ? ' [' + esc(UI.tagName(o.itemId, d.tagId)) + ']' : '') + (d.price ? ' · ' + (d.qty !== 1 ? d.qty + '×' : '') + f2(d.price) : d.qty !== 1 ? ' · ' + d.qty + '×' : '') + (d.ktype && UI.KT ? ' · ' + UI.KT[d.ktype] : '') + ((d.att || []).length ? ' ' + (d.att || []).map(function (a) { return '<button class="pill" data-act="attViewLine" data-oid="' + o.id + '" data-line="' + di + '" data-id="' + a.id + '">📎</button>'; }).join('') : ''); }).join('<br>'));
    if (o.entityId && UI.entName && UI.entName(o.entityId)) R('الغرض أو الخدمة', esc(UI.entName(o.entityId)));
    if (o.carId && UI.cars) { var cr = UI.cars().filter(function (c) { return c.id === o.carId; })[0]; if (cr) R('السيارة', esc(cr.name) + (o.odo ? ' · ' + f0(o.odo) + ' كلم' : '')); }
    if (UI.carOpRows) UI.carOpRows(o, R);
    R('ملاحظة', esc(o.note));
    if (UI.orderRow) rows += UI.orderRow(o);
    if (UI.attSection) rows += UI.attSection(o);
    if (UI.arcAttach && (o.img || o.img2 || o.file)) rows += UI.arcAttach(o);
    rows += '<button class="item" data-go="opLink" data-p=\'{"id":"' + o.id + '"}\' style="margin-top:10px"><span>' + ((o.img || o.img2 || o.file) ? 'تعديل رابط المرفق' : 'إرفاق رابط صورة أو ملف') + '<div class="s">رابط من درايف، يُعرض هنا مصغّراً</div></span>' + UI.ic('chev', 18) + '</button>';
    if (o.voided) R('الحالة', 'ملغاة · يمكن استرجاعها أو حذفها نهائياً');
    var tr = s.transfers.filter(function (t) { return t.sourceOpId === o.id; });
    tr.forEach(function (t) { R(t.reason === 'reimburse' ? 'التعويض' : 'تحويل', (t.status === 'pending' ? 'بانتظار التحويل ' + f2(t.amount) : t.status === 'done' ? 'تم · ' + f2(t.amount) : 'أُلغي') + (t.status !== 'cancelled' ? ' · ' + (t.fromAccountId ? esc(UI.accName(t.fromAccountId)) : 'البنك') + ' ← ' + esc(UI.accName(t.toAccountId)) + ' <button class="mini sec" data-go="trDetail" data-p=\'{"id":"' + t.id + '"}\'>فتح التحويل</button>' : '')); });
    if (o.kind === 'expense' && !o.voided && !o.onCredit) { var rf = E.refundable(s, o); if (rf < E.cents(o.amount)) R('المسترد', f2(E.riyal(E.cents(o.amount) - rf))); }
    if (o.kind === 'expense' && !o.voided) {
      var par = o.childOf && E.op(s, o.childOf), kids = E.childrenOf(s, o.id);
      if (par) R('تابعة لـ', esc(UI.opTitle(par)) + ' · ' + f2(par.amount) + go(par.id, 'الأصلية'));
      if (kids.length) {
        var net = function (x) { return E.cents(x.amount) - s.ops.filter(function (r) { return !r.voided && r.kind === 'refund' && r.originalOpId === x.id; }).reduce(function (t, r) { return t + E.cents(r.amount); }, 0); };
        kids.forEach(function (k) { R('تكلفة تابعة', esc(k.note || UI.opTitle(k)) + ' · ' + f2(k.amount) + go(k.id, 'عرض')); });
        R('التكلفة الإجمالية', f2(E.riyal(kids.concat([o]).reduce(function (t, x) { return t + net(x); }, 0))));
      }
    }
    var foot = UI.err(), A = [], X = [], D = [];
    function act(label, attrs, sub) { return '<button class="act" ' + attrs + '><span>' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span>' + UI.ic('chev', 18) + '</button>'; }
    var exp = !o.voided && o.kind === 'expense' && !o.onCredit;
    if (exp && E.refundable(s, o) > 0) A.push(act('مرتجع', 'data-go="refundForm" data-p=\'{"id":"' + o.id + '"}\''));
    if (exp && !o.jarId) A.push(act('تعديل البند والدفع', 'data-act="editOpOpen" data-id="' + o.id + '"'));
    if (!o.voided && o.kind === 'transfer') A.push(act('تعديل التحويل', 'data-act="editTrOpOpen" data-id="' + o.id + '"'));
    if (exp && !o.jarId && !o.documentOnly) X.push(act('تحويل إلى سلفة لشخص', 'data-go="toLoan" data-p=\'{"id":"' + o.id + '"}\'', 'إن دفعتَ عن شخص آخر'));
    if (o.kind === 'expense' && !o.voided && !o.extraOf) {
      var kn = E.childrenOf(s, o.id).length;
      if (o.childOf) X.push(act('فك الربط', 'data-act="lnUndo" data-id="' + o.id + '"', 'تبقى العملية ومبلغها'));
      else {
        X.push(act('＋ تكلفة تابعة', 'data-act="lnNew" data-id="' + o.id + '"', 'رسوم، توصيل، تركيب، قسط'));
        if (!kn) X.push(act('ربط بعملية سابقة', 'data-go="lnPick" data-p=\'{"id":"' + o.id + '"}\'', 'إن كانت تكلفة لعملية أخرى'));
      }
    }
    if (o.voided) A.push(act('استرجاع العملية', 'data-act="unvoidOp" data-id="' + o.id + '"'));
    if (X.length) A.push('<button class="act more" data-act="opMore"><span>' + (UI.D && UI.D.opmore ? 'أقل' : 'المزيد') + '</span><span class="mo">' + (UI.D && UI.D.opmore ? '﹀' : '›') + '</span></button>' + (UI.D && UI.D.opmore ? X.join('') : ''));
    if (!o.voided) D.push('<button class="act dn" data-act="voidOp" data-id="' + o.id + '"><span>إلغاء العملية</span></button>');
    else D.push('<button class="act dn" data-act="deleteOp" data-id="' + o.id + '"><span>حذف نهائي</span></button>');
    if (A.length) foot += '<div class="acts">' + A.join('') + '</div>';
    foot += '<div class="acts d">' + D.join('') + '</div>';
    return UI.page('تفاصيل العملية' + UI.potPill(it), rows, foot, it ? esc(it.name) : o.manual ? 'تسوية رصيد' : KIND[o.kind], it ? ' dbp' + UI.potCls(it) : '');
  };

  S.editOp = function (p) {
    var s = UI.st, o = E.op(s, p.id), D; if (!o) return UI.page('تعديل', '<div class="empty">غير موجودة</div>'); if (!UI.D || UI.D.eloaded !== o.id) UI.loadEdit(o); D = UI.D;
    var pots = { monthly: 'شهري', annual: 'سنوي', offBudget: 'خارج الميزانية' }, io = [];
    ['monthly', 'annual', 'offBudget'].forEach(function (pt) { s.items.filter(function (i) { return i.pot === pt && !i.archived; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).forEach(function (i) { io.push({ v: i.id, t: pots[pt] + ' · ' + i.name }); }); });
    var ao = UI.accOpts(null, true); if (o.accountId && !ao.some(function (a) { return a.v === o.accountId; })) ao.push({ v: o.accountId, t: UI.accName(o.accountId) });
    var it = E.item(s, D.eitem) || E.item(s, o.itemId);
    var h = '<div class="ico">' + UI.itemIcon(it.name, 44) + '</div><input class="bigamt sr" id="eamt" inputmode="decimal" value="' + esc(D.eamt) + '" aria-label="المبلغ">';
    h += UI.rowSel('البند', 'eitem', io, D.eitem);
    if (!o.documentOnly) h += UI.rowSel('دفعت بـ', 'eacc', ao, D.eacc);
    h += UI.rowDate('التاريخ', 'edate', D.edate) + UI.rowText('الوصف', 'enote', D.enote, 'اختياري');
    if (it.pot === 'annual' || it.pot === 'monthly') h += UI.rowTog('استثنائي', 'eexc', !!D.eexc, it.pot === 'monthly' ? 'يُخصم من الاحتياط ولا يُحسب على سقف الشهر' : 'يُخصم من الاحتياط لا من ميزانية البند');
    if (it.pot === 'annual' && D.edate && D.edate < '2027-01-01') h += UI.rowTog('دُفع من الشهري بلا تعويض', 'epm', !!D.epm, '2026 فقط: لا يُحسب على السنوي ولا يظهر تحويل');
    var cs = UI.cars ? UI.cars() : [];
    if (cs.length && UI.isCarItem && UI.isCarItem(it)) h += UI.rowSel('السيارة', 'ecar', cs.map(function (c) { return { v: c.id, t: c.name }; }).concat([{ v: '', t: 'بدون سيارة' }]), D.ecar || '') + UI.rowText('العداد (كلم)', 'eodo', D.eodo, 'اختياري', '', 'numeric');
    h += UI.tagChips(it, D.tagIds);
    h += '<div class="sect" style="color:#fff;margin-top:14px">تفاصيل المشتريات</div>';
    for (var i = 0; i < (D.nlines || 1); i++) h += '<div class="dl"><input id="ld_' + i + '" value="' + esc(D['ld_' + i] || '') + '" placeholder="الوصف" style="flex:3"><input id="lq_' + i + '" inputmode="decimal" value="' + esc(D['lq_' + i] || '') + '" placeholder="كمية" style="flex:1;direction:ltr"><input id="lp_' + i + '" inputmode="decimal" value="' + esc(D['lp_' + i] || '') + '" placeholder="سعر" style="flex:1.2;direction:ltr"></div>' + UI.lineTag(it, i, D);
    h += '<button class="del" data-act="addLine">＋ سطر</button>';
    var tmp = Object.assign({}, o, { itemId: D.eitem, accountId: D.eacc, isExceptional: !!D.eexc, paidMonthly: !!D.epm }), B = E.burdenPot(s, tmp), P = E.potOfAccount(s, D.eacc), PL = { monthly: 'الشهري', annual: 'السنوي', reserve: 'الاحتياط', jars: 'الحصالات', future: 'المستقبل', loans: 'السلف' };
    if (!o.documentOnly) h += '<div style="font-size:13px;color:rgba(255,255,255,.85);padding:10px 0">يتحمّله وعاء <b>' + (PL[B] || '—') + '</b>' + (B && P && B !== P ? ' وسيظهر تحويل معلّق لتعويضه' : ' ولا يلزم تحويل') + '.</div>';
    h += '<button class="del" data-act="voidOp" data-id="' + o.id + '">' + 'إلغاء العملية</button>' + UI.err();
    return '<div class="page dbp' + UI.potCls(it) + '"><div class="top"><button class="ibtn" data-act="back" aria-label="رجوع">' + UI.ic('back', 26) + '</button><h1>' + esc(it.name) + UI.potPill(it) + '</h1><button class="sv" data-act="saveEditOp" data-id="' + o.id + '">حفظ</button></div><div class="body">' + h + '</div></div>';
  };
  /* ---------- تحويل مصروف إلى سلفة ---------- */
  S.lnPick = function (p) {
    var s = UI.st, o = E.op(s, p.id); if (!o) return UI.page('ربط', '<div class="empty">غير موجودة</div>');
    var l = s.ops.filter(function (x) { return !x.voided && x.kind === 'expense' && x.id !== o.id && x.itemId === o.itemId && !x.childOf && !x.extraOf; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }).slice(0, 60);
    var h = '<div style="font-size:13px;color:#5b6475;margin:4px 0 8px">اختر العملية الأصلية من بند «' + esc(UI.itemName(o.itemId)) + '». الربط لا يغيّر أي رصيد.</div>';
    h += l.map(function (x) { return '<button class="item" data-act="lnDo" data-id="' + o.id + '" data-to="' + x.id + '"><span>' + esc(x.supplier || x.note || UI.opTitle(x)) + '<div class="s">' + UI.dateShort(x.date) + '</div></span><span class="amt">' + f2(x.amount) + '</span></button>'; }).join('') || '<div class="empty">لا توجد عمليات في هذا البند</div>';
    return UI.page('ربط بعملية سابقة', h, UI.err());
  };
  UI.extra.lnDo = function (t) {
    var r = E.linkOp(UI.st, t.dataset.id, t.dataset.to); if (!r.ok) return UI.fail(r.errors);
    UI.save({ ops: r.changed }).then(function () { UI.toast('تم الربط'); UI.back(); });
  };
  UI.extra.lnUndo = function (t) {
    var r = E.unlinkOp(UI.st, t.dataset.id); if (!r.ok) return UI.fail(r.errors);
    UI.save({ ops: r.changed }).then(function () { UI.toast('فُك الربط'); UI.render(); });
  };
  UI.extra.lnNew = function (t) {
    var s = UI.st, o = E.op(s, t.dataset.id); if (!o) return;
    var it = E.item(s, o.itemId), pot = it.pot === 'monthly' ? 'monthly' : it.pot === 'offBudget' ? 'offBudget' : 'annual';
    UI.D = { itemId: it.id, amountStr: '', date: UI.today(), accountId: (s.settings.lastAcc || {})[pot] || s.settings.mainAccount[pot] || o.accountId, note: '', childOf: o.id };
    UI.go('amount');
  };
  S.toLoan = function (p) {
    var s = UI.st, o = E.op(s, p.id); if (!o) return UI.page('سلفة', '<div class="empty">غير موجودة</div>');
    var D = UI.D; if (D.lloaded !== o.id) UI.D = D = { lloaded: o.id };
    var done = s.transfers.filter(function (t) { return t.sourceOpId === o.id && t.status === 'done' && t.fromAccountId; })[0];
    var src = done ? done.fromAccountId : o.accountId;
    var h = '<div class="row"><span class="l">العملية</span><span class="v">' + esc(UI.opTitle(o)) + ' · ' + f2(o.amount) + ' · ' + esc(o.date) + '</span></div>' + UI.rowSel('الشخص', 'lperson', UI.personOpts(), D.lperson || '', 'يستلم السلفة') +
      '<div class="row"><span class="l">تخرج السلفة من</span><span class="v">' + esc(UI.accName(src)) + '</span></div>' +
      '<div class="impact" style="margin:14px 0 0"><b>ماذا يحدث</b><div>تُلغى العملية وتحويلها، وتُسجَّل سلفة بنفس المبلغ والتاريخ من ' + esc(UI.accName(src)) + '. الأرصدة لا تتغير، وتخرج من المصروفات وتظهر في «لي عند الناس».</div></div>';
    return UI.page('تحويل إلى سلفة', h, UI.err() + '<button class="cta" data-act="toLoanSave" data-id="' + o.id + '">تحويل</button>');
  };
  /* ---------- المرتجع ---------- */
  S.refundList = function () {
    var s = UI.st, q = (UI.D.rq || '').trim();
    var list = s.ops.filter(function (o) { return o.kind === 'expense' && !o.voided && !o.onCredit && E.refundable(s, o) > 0 && matches(o, q); }).slice().reverse().slice(0, 60);
    var h = '<input class="field" id="rq" placeholder="ابحث باسم المورّد أو البند" value="' + esc(UI.D.rq || '') + '"><div style="font-size:14px;color:#5b6475;margin:6px 0">اختر العملية، ثم اكتب المبلغ المسترد كله أو جزءاً منه</div>';
    h += list.map(function (o) { return '<button class="item" data-go="refundForm" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(UI.itemName(o.itemId)) + '<div class="s">' + UI.dateShort(o.date) + ' · ' + UI.potLabel[E.item(s, o.itemId).pot] + (o.supplier ? ' · ' + esc(o.supplier) : '') + '</div></span><span class="amt">' + f2(o.amount) + '</span></button>'; }).join('') || '<div class="empty">لا عمليات قابلة للاسترداد</div>';
    h += '<div style="font-size:13px;color:#5b6475;margin-top:12px">الشهري: يدخل <b>رقم اليوم</b> فوراً. السنوي: يرجع لرصيد بنده الأصلي مهما كان تاريخ العملية.</div>';
    return UI.page('مرتجع', h);
  };
  S.refundForm = function (p) {
    var s = UI.st, o = E.op(s, p.id), D = UI.D;
    if (D.refundFor !== o.id) { UI.D = D = { refundFor: o.id, ramount: String(E.riyal(E.refundable(s, o))), rdate: UI.today() < o.date ? o.date : UI.today(), raccount: o.accountId }; }
    var it = E.item(s, o.itemId), amt = UI.pf(D.ramount) || 0;
    var input = { kind: 'refund', amount: amt, date: D.rdate, originalOpId: o.id, accountId: D.raccount }, pv = UI.preview(input), imp = '';
    if (pv) {
      var burden = E.burdenPot(s, o);
      imp = '<div class="impact"><b>الأثر</b>' + (burden === 'monthly' ? '<div>يزيد رقم اليوم ' + f2(amt) + ' من تاريخ الاسترداد</div><div dir="ltr" style="text-align:right">' + f0(pv.before.number) + ' ← ' + f0(pv.after.number) + '</div>' : '<div>يرجع لرصيد «' + esc(it.name) + '»</div><div>لا يتأثر رقم اليوم</div>') +
        pv.r.transfers.map(function (t) { return '<div>تحويل معلّق ' + f2(t.amount) + ' من ' + esc(UI.accName(t.fromAccountId)) + ' إلى ' + esc(UI.accName(t.toAccountId)) + '</div>'; }).join('') + '</div>';
    }
    var h = '<div class="row"><span class="l">العملية</span><span class="v">' + esc(it.name) + ' · ' + f2(o.amount) + '</span></div>' +
      '<div class="row"><label class="l" for="ramount">المبلغ المسترد</label><input class="inl" id="ramount" inputmode="decimal" value="' + esc(D.ramount) + '" style="direction:ltr"></div>' +
      UI.rowDate('التاريخ', 'rdate', D.rdate) + UI.rowSel('وصل إلى', 'raccount', UI.accOpts(), D.raccount) + (UI.refundExtra ? UI.refundExtra(o) : '');
    return UI.page('تسجيل الاسترداد', h, imp + UI.err() + '<button class="cta" data-act="saveRefund" data-id="' + o.id + '">تسجيل الاسترداد</button>');
  };
})();
