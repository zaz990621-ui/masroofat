/* الأشخاص والموردون والجهات (المرحلة J3).
   - الشخص: family / friend / entity (جهة). النوع في p.ptype، وisFamily يتبعه للتوافق (family ⇒ true).
   - الأشخاص قائمة رئيسية تحت «أموالي»، وبطاقة الشخص فيها أرصدته وعملياته. أغراضه وخدماته تبقى في «أغراضي وخدماتي» (حسب المالك).
   - المتاجر والمقاولون والموردون سجلات في القائمة نفسها (parties.js)، ولا قائمة موردين مستقلة. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var TYPES = { family: 'عائلة', friend: 'صديق أو معارف', shop: 'متجر', contractor: 'مقاول أو ورشة', service: 'خدمات أو حكومية', entity: 'جهة أخرى' };
  function ptype(p) { return p.ptype || (p.isFamily ? 'family' : 'friend'); }
  function person(id) { return E.byId(UI.st.people, id); }
  function byName(n) { return UI.st.people.filter(function (p) { return p.name === n; })[0]; }
  UI.personType = ptype;

  /* ما لي وما عليّ عند الشخص */
  function balances(pid) {
    var s = UI.st, owedToMe = E.riyal(E.loanOutstanding(s, pid)), iOwe = 0;
    E.debts(s).forEach(function (d) { if (d.debt.personId === pid && d.outstanding > 0) iOwe += d.outstanding; });
    return { toMe: owedToMe, iOwe: Math.round(iOwe * 100) / 100 };
  }
  function personOps(pid) {
    return UI.st.ops.filter(function (o) { return !o.voided && o.personId === pid && ['loan', 'loanRepayment', 'debt', 'debtPayment', 'debtForgive', 'expense'].indexOf(o.kind) >= 0; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }
  var KIND = { loan: 'سلفة', loanRepayment: 'سداد سلفة', debt: 'مأخوذ لم يُدفع', debtPayment: 'سداد', debtForgive: 'إعفاء', expense: 'مصروف' };

  /* ---------- قائمة الأشخاص ---------- */
  S.people = function () {
    var s = UI.st, q = (UI.pQ || '').trim().toLowerCase();
    var l = s.people.filter(function (p) { return !q || p.name.toLowerCase().indexOf(q) >= 0; }).map(function (p) { return { p: p, b: balances(p.id) }; });
    l.sort(function (a, b) { var A = a.b.toMe + a.b.iOwe, B = b.b.toMe + b.b.iOwe; return (B > 0) - (A > 0) || (a.p.name < b.p.name ? -1 : 1); });
    var h = (s.people.length + (UI.looseNames ? UI.looseNames().length : 0) > 6 || q ? '<input class="field" id="pq" placeholder="ابحث بالاسم" value="' + esc(UI.pQ || '') + '" style="margin:6px 0">' : '');
    Object.keys(TYPES).forEach(function (t) {
      var g = l.filter(function (x) { return ptype(x.p) === t; });
      if (!g.length) return;
      h += '<div class="sect">' + TYPES[t] + ' ' + ar(g.length) + '</div>' + g.map(function (x) {
        var sub = [x.b.toMe > 0 ? 'لي عنده ' + f2(x.b.toMe) : '', x.b.iOwe > 0 ? 'له عندي ' + f2(x.b.iOwe) : ''].filter(Boolean).join(' · ');
        return '<button class="item" data-go="person" data-p=\'{"id":"' + x.p.id + '"}\'><span>' + esc(x.p.name) + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + UI.ic('chev', 18) + '</button>';
      }).join('');
    });
    var loose = (UI.looseNames ? UI.looseNames() : []).filter(function (x) { return !q || x.name.toLowerCase().indexOf(q) >= 0; });
    if (loose.length) h += '<div class="sect">من العمليات، بلا بيانات ' + ar(loose.length) + '</div>' + loose.map(function (x) {
      return '<button class="item" data-act="openParty" data-n="' + esc(x.name) + '"><span>' + esc(x.name) + '<div class="s">' + ar(x.n) + ' عملية</div></span>' + UI.ic('chev', 18) + '</button>';
    }).join('');
    if (!l.length && !loose.length) h += '<div class="empty">لا نتائج</div>';
    return UI.page('الأشخاص والجهات', h, '<button class="cta" data-act="newPerson2">شخص أو جهة جديدة</button>');
  };
  UI.extra.newPerson2 = function () {
    var n = prompt('الاسم'); if (!n || !n.trim()) return; n = n.trim();
    var p = byName(n); if (p) { UI.toast('الاسم موجود'); return UI.go('person', { id: p.id }); }
    p = UI.personFromName(n); UI.save({ people: 1 }).then(function () { UI.go('person', { id: p.id }); });
  };

  /* ---------- كلفة الشخص حسب البند ---------- */
  var CP = [['month', 'هذا الشهر'], ['year', 'هذه السنة'], ['all', 'الكل']];
  function cost(pid, per) {
    var t = UI.today(), pre = per === 'month' ? t.slice(0, 7) : per === 'year' ? t.slice(0, 4) : '', byId = {}, m = {}, tot = 0;
    UI.st.ops.forEach(function (o) { byId[o.id] = o; });
    UI.st.ops.forEach(function (o) {
      if (o.voided || o.date.indexOf(pre) !== 0 || (o.kind !== 'expense' && o.kind !== 'refund')) return;
      var v = UI.forOp(o, byId)[pid]; if (!v) return;
      var src = o.kind === 'refund' ? byId[o.originalOpId] : o, it = E.chargeItemId(UI.st, src);
      m[it] = (m[it] || 0) + E.cents(v); tot += E.cents(v);
    });
    return { total: E.riyal(tot), rows: Object.keys(m).map(function (k) { return { id: k, v: E.riyal(m[k]) }; }).sort(function (a, b) { return b.v - a.v; }) };
  }
  UI.personCost = cost;
  function costHtml(pp) {
    var per = UI.pcPer || 'year', c = cost(pp.id, per);
    if (ptype(pp) !== 'family' && !cost(pp.id, 'all').rows.length) return '';
    return '<div class="chips">' + CP.map(function (x) { return '<button class="chip' + (per === x[0] ? ' on' : '') + '" data-act="pcPer" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      '<div class="item"><span><b>كلفته</b></span><span class="amt"><b>' + f2(c.total) + '</b></span></div>' +
      c.rows.map(function (r) { return '<button class="item" data-act="pcOpen" data-id="' + pp.id + '" data-item="' + r.id + '"><span>' + esc(UI.itemName(r.id)) + '</span><span class="amt">' + f2(r.v) + '</span></button>'; }).join('') +
      (c.rows.length ? '' : '<div class="empty">لا مصروف في هذه الفترة</div>') + '<div class="sect">الأرصدة</div>';
  }
  UI.extra.pcPer = function (t) { UI.pcPer = t.dataset.v; UI.render(); };
  UI.extra.pcOpen = function (t) {
    UI.extra.qClear(); UI.Q.per = UI.pcPer || 'year'; UI.Q.person = t.dataset.id; UI.Q.item = t.dataset.item; UI.RP.mode = 'q'; UI.go('reports', {});
  };

  /* ---------- بطاقة الجهة ---------- */
  S.person = function (p) {
    var pp = person(p.id); if (!pp) return UI.page('جهة', '<div class="empty">غير موجود</div>');
    var b = balances(pp.id), t = ptype(pp), ops = personOps(pp.id).filter(function (o) { return o.kind !== 'expense'; }), v = UI.partyOps(pp), yr = UI.today().slice(0, 4);
    var h = '<div class="card"><b style="font-size:18px">' + esc(pp.name) + '</b><div class="s" style="font-size:13px;color:#5b6475;margin-top:2px">' + TYPES[t] + '</div></div>';
    h += UI.partyInfo(pp);
    h += '<button class="item" data-act="ptOpenEdit" data-id="' + pp.id + '"><span style="color:#1557b0">تعديل البيانات والنوع</span>' + UI.ic('chev', 18) + '</button>';
    if (v.length) {
      var tot = 0, ty = 0; v.forEach(function (o) { var x = o.kind === 'refund' ? -o.amount : o.amount; tot += x; if (o.date.slice(0, 4) === yr) ty += x; });
      h += '<div class="sect">الشراء منها ' + ar(v.length) + ' · الإجمالي ' + f2(tot) + ' · هذه السنة ' + f2(ty) + '</div>' + v.slice(0, 40).map(function (o) {
        var it = E.item(UI.st, o.itemId);
        return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(it ? it.name : '') + '<div class="s">' + UI.dateShort(o.date) + (o.kind === 'refund' ? ' · مرتجع' : '') + (o.onCredit ? ' · آجل' : '') + '</div></span><span class="amt">' + (o.kind === 'refund' ? '−' : '') + f2(o.amount) + '</span></button>';
      }).join('');
    }
    if (t === 'family') h += costHtml(pp);
    if (b.toMe > 0 || b.iOwe > 0 || ops.length) h += '<div class="item"><span>لي عنده (سلف)</span><span class="amt">' + f2(b.toMe) + '</span></div><div class="item"><span>له عندي (مأخوذ لم يُدفع)</span><span class="amt">' + f2(b.iOwe) + '</span></div>';
    if (b.toMe > 0) h += '<button class="cta sec" data-go="loanRepay" data-p=\'{"person":"' + pp.id + '"}\'>تسجيل سداد منه</button>';
    if (!UI.isVendorParty(pp) || UI.st.files.some(function (f) { return f.ownerId === pp.id; })) h += '<button class="item" data-go="personCard" data-p=\'{"id":"' + pp.id + '"}\'><span>أغراضه وخدماته<div class="s">حسب المالك</div></span>' + UI.ic('chev', 18) + '</button>';
    h += UI.partyAtts(pp);
    if (ops.length || !UI.isVendorParty(pp)) h += '<div class="sect">السلف والديون ' + ar(ops.length) + '</div>' + (ops.slice(0, 40).map(function (o) {
      return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + KIND[o.kind] + '<div class="s">' + UI.dateShort(o.date) + '</div></span><span class="amt">' + f2(o.amount) + '</span></button>';
    }).join('') || '<div class="empty">لا عمليات</div>');
    if (UI.canMerge(pp)) h += '<button class="item" data-go="partyMerge" data-p=\'{"id":"' + pp.id + '"}\' style="margin-top:10px"><span>دمج مع جهة أخرى<div class="s">لاسم مكرر</div></span>' + UI.ic('chev', 18) + '</button>';
    h += '<button class="item" data-act="ptDel" data-id="' + pp.id + '"><span style="color:#c0392b">حذف الجهة<div class="s">لسجل أُدخل بالغلط</div></span></button>';
    return UI.page(esc(pp.name), h, '');
  };
  UI.extra.setPType = function (t) {
    var p = person(t.dataset.id); if (!p) return; p.ptype = t.dataset.v; p.isFamily = p.ptype === 'family';
    UI.save({ people: 1 }).then(function () { UI.render(); });
  };

  /* في «أغراضي وخدماتي»: الضغط على شخص يفتح بطاقته الكاملة، وقائمة الأغراض حسب المالك داخلها */
})();
