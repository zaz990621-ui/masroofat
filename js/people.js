/* الأشخاص والموردون والجهات (المرحلة J3).
   - الشخص: family / friend / entity (جهة). النوع في p.ptype، وisFamily يتبعه للتوافق (family ⇒ true).
   - الأشخاص قائمة رئيسية تحت «أموالي»، وبطاقة الشخص فيها أرصدته وعملياته. أغراضه وخدماته تبقى في «أغراضي وخدماتي» (حسب المالك).
   - المورّد اسم نصي في العملية (o.supplier): قائمة الموردون تُبنى من العمليات، وإعادة التسمية والدمج تُعدّل العمليات نفسها.
   - الدائن في «لم أدفع بعد» شخص؛ إن وُجد مورّد بالاسم نفسه ربطت البطاقتان ببعضهما بالاسم. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var TYPES = { family: 'عائلة', friend: 'صديق أو معارف', entity: 'جهة' };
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
    var h = (s.people.length > 6 || q ? '<input class="field" id="pq" placeholder="ابحث بالاسم" value="' + esc(UI.pQ || '') + '" style="margin:6px 0">' : '');
    ['family', 'friend', 'entity'].forEach(function (t) {
      var g = l.filter(function (x) { return ptype(x.p) === t; });
      if (!g.length) return;
      h += '<div class="sect">' + TYPES[t] + ' ' + ar(g.length) + '</div>' + g.map(function (x) {
        var sub = [x.b.toMe > 0 ? 'لي عنده ' + f2(x.b.toMe) : '', x.b.iOwe > 0 ? 'له عندي ' + f2(x.b.iOwe) : ''].filter(Boolean).join(' · ');
        return '<button class="item" data-go="person" data-p=\'{"id":"' + x.p.id + '"}\'><span>' + esc(x.p.name) + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + UI.ic('chev', 18) + '</button>';
      }).join('');
    });
    if (!l.length) h += '<div class="empty">لا نتائج</div>';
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

  /* ---------- بطاقة الشخص ---------- */
  S.person = function (p) {
    var pp = person(p.id); if (!pp) return UI.page('شخص', '<div class="empty">غير موجود</div>');
    var b = balances(pp.id), t = ptype(pp), ops = personOps(pp.id), v = vendorOps(pp.name);
    var h = '<div class="card"><b style="font-size:18px">' + esc(pp.name) + '</b><div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">' +
      Object.keys(TYPES).map(function (k) { return '<button class="chip' + (t === k ? ' on' : '') + '" data-act="setPType" data-id="' + pp.id + '" data-v="' + k + '">' + TYPES[k] + '</button>'; }).join('') + '</div></div>';
    h += costHtml(pp);
    h += '<div class="item"><span>لي عنده (سلف)</span><span class="amt">' + f2(b.toMe) + '</span></div><div class="item"><span>له عندي (مأخوذ لم يُدفع)</span><span class="amt">' + f2(b.iOwe) + '</span></div>';
    if (b.toMe > 0) h += '<button class="cta sec" data-go="loanRepay" data-p=\'{"person":"' + pp.id + '"}\'>تسجيل سداد منه</button>';
    h += '<button class="item" data-go="personCard" data-p=\'{"id":"' + pp.id + '"}\'><span>أغراضه وخدماته<div class="s">حسب المالك</div></span>' + UI.ic('chev', 18) + '</button>';
    if (v.length) h += '<button class="item" data-go="vendor" data-p=\'' + JSON.stringify({ name: pp.name }) + '\'><span>وهو مورّد أيضاً<div class="s">' + ar(v.length) + ' عملية بهذا الاسم</div></span>' + UI.ic('chev', 18) + '</button>';
    h += '<div class="sect">السلف والديون ' + ar(ops.length) + '</div>' + (ops.slice(0, 40).map(function (o) {
      return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + KIND[o.kind] + '<div class="s">' + UI.dateShort(o.date) + '</div></span><span class="amt">' + f2(o.amount) + '</span></button>';
    }).join('') || '<div class="empty">لا عمليات</div>');
    return UI.page(pp.name, h, '<button class="cta sec" data-act="renamePerson" data-id="' + pp.id + '">تغيير الاسم</button>');
  };
  UI.extra.setPType = function (t) {
    var p = person(t.dataset.id); if (!p) return; p.ptype = t.dataset.v; p.isFamily = p.ptype === 'family';
    UI.save({ people: 1 }).then(function () { UI.render(); });
  };

  /* ---------- الموردون ---------- */
  function vendorOps(name) { return UI.st.ops.filter(function (o) { return !o.voided && (o.kind === 'expense' || o.kind === 'refund') && (o.supplier || '').trim() === name; }); }
  function vendors() {
    var m = {};
    UI.st.ops.forEach(function (o) {
      var n = (o.supplier || '').trim(); if (!n || o.voided || (o.kind !== 'expense' && o.kind !== 'refund')) return;
      var r = m[n] || (m[n] = { name: n, n: 0, sum: 0, last: '' });
      r.n++; r.sum += o.kind === 'refund' ? -o.amount : o.amount; if (o.date > r.last) r.last = o.date;
    });
    return Object.keys(m).map(function (k) { m[k].sum = Math.round(m[k].sum * 100) / 100; return m[k]; });
  }
  S.vendors = function () {
    var q = (UI.vQ || '').trim().toLowerCase(), all = vendors();
    var l = all.filter(function (v) { return !q || v.name.toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : 0; });
    var h = '<input class="field" id="vq" placeholder="ابحث باسم المورّد" value="' + esc(UI.vQ || '') + '" style="margin:6px 0">';
    h += l.slice(0, 200).map(function (v) {
      return '<button class="item" data-go="vendor" data-p=\'' + JSON.stringify({ name: v.name }) + '\'><span>' + esc(v.name) + '<div class="s">' + ar(v.n) + ' عملية · آخرها ' + UI.dateShort(v.last) + '</div></span><span class="amt">' + f0(v.sum) + '</span></button>';
    }).join('') || '<div class="empty">لا موردين</div>';
    return UI.page('الموردون ' + ar(all.length), h);
  };
  S.vendor = function (p) {
    var name = p.name, ops = vendorOps(name).sort(function (a, b) { return a.date < b.date ? 1 : -1; }), yr = E.yearOf(UI.today());
    var tot = 0, ty = 0; ops.forEach(function (o) { var v = o.kind === 'refund' ? -o.amount : o.amount; tot += v; if (E.yearOf(o.date) === yr) ty += v; });
    var h = '<div class="card"><b style="font-size:18px">' + esc(name) + '</b><div class="amount" style="padding:8px 0 0;font-size:32px">' + f2(tot) + '</div><div style="font-size:13px;color:#5b6475">الإجمالي · هذه السنة ' + f2(ty) + ' · ' + ar(ops.length) + ' عملية</div></div>';
    var pe = byName(name); if (pe) h += '<button class="item" data-go="person" data-p=\'{"id":"' + pe.id + '"}\'><span>وهو شخص أو جهة أيضاً<div class="s">أرصدته وسلفه</div></span>' + UI.ic('chev', 18) + '</button>';
    h += '<div class="sect">العمليات</div>' + ops.slice(0, 60).map(function (o) {
      var it = E.item(UI.st, o.itemId);
      return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(it ? it.name : '') + '<div class="s">' + UI.dateShort(o.date) + (o.kind === 'refund' ? ' · مرتجع' : '') + '</div></span><span class="amt">' + (o.kind === 'refund' ? '−' : '') + f2(o.amount) + '</span></button>';
    }).join('');
    return UI.page(name, h, '<button class="cta sec" data-act="renameVendor" data-n="' + esc(name) + '">تغيير الاسم أو دمجه مع مورّد آخر</button>');
  };
  UI.extra.renameVendor = function (t) {
    var old = t.dataset.n, n = prompt('الاسم الجديد. إن كتبت اسم مورّد موجود دُمجا في واحد.', old); if (n == null) return; n = n.trim(); if (!n || n === old) return;
    var exists = vendors().some(function (v) { return v.name === n; });
    var l = UI.st.ops.filter(function (o) { return (o.supplier || '').trim() === old; });
    if (!confirm((exists ? 'دمج «' + old + '» في «' + n + '»؟ ' : 'تغيير «' + old + '» إلى «' + n + '»؟ ') + ar(l.length) + ' عملية تتغير.')) return;
    var now = new Date().toISOString(); l.forEach(function (o) { o.supplier = n; o.updatedAt = now; o.uploadedAt = ''; });
    UI.save({ ops: l }).then(function () { UI.toast('تم'); UI.stack.pop(); UI.cur = { name: 'vendor', p: { name: n } }; UI.render(); });
  };

  /* في «أغراضي وخدماتي»: الضغط على شخص يفتح بطاقته الكاملة، وقائمة الأغراض حسب المالك داخلها */
})();
