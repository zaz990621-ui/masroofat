/* تتبّع الفرق: يقارن رصيد حساب في التطبيق بالفعلي ويبحث عن سببه */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var cents = E.cents;

  function pool(s, acc, pot, since) {
    var P = [], seen = {};
    var linked = {}; s.transfers.forEach(function (t) { if (t.sourceOpId && t.status !== 'cancelled') linked[t.sourceOpId] = 1; });
    E.active(s).forEach(function (o) {
      if (o.date < since || o.documentOnly) return;
      var title = UI.opTitle(o), c = cents(o.amount);
      if (o.kind === 'expense' && !o.onCredit) {
        var B = E.burdenPot(s, o), payPot = E.potOfAccount(s, o.accountId);
        if (B === pot && payPot !== pot && !linked[o.id]) P.push({ k: 'miss', c: c, t: title, d: o.date, go: 'opDetail', id: o.id, note: 'عملية تخص هذا الوعاء، دُفعت من حساب آخر، ولا تعويض لها' });
        else if (o.accountId === acc) P.push({ k: 'op', c: c, t: title, d: o.date, go: 'opDetail', id: o.id, note: 'مصروف من هذا الحساب' });
      } else if (o.accountId === acc || o.fromAccountId === acc || o.toAccountId === acc) P.push({ k: 'op', c: c, t: title, d: o.date, go: 'opDetail', id: o.id, note: o.kind });
    });
    s.transfers.forEach(function (t) {
      if (t.status !== 'done' || (t.fromAccountId !== acc && t.toAccountId !== acc)) return;
      var d = t.doneDate || t.date || ''; if (d && d < since) return;
      P.push({ k: 'tr', c: cents(t.amount), t: (t.fromAccountId === acc ? 'تحويل خارج ' : 'تحويل داخل ') + (t.label || (t.sourceOpId && E.op(s, t.sourceOpId) ? UI.opTitle(E.op(s, t.sourceOpId)) : 'تحويل')), d: d, go: 'trDetail', id: t.id, note: 'تحويل منفَّذ' });
    });
    return P;
  }
  function combos(P, target) {
    var out = [], n = Math.min(P.length, 220), i, j, k;
    for (i = 0; i < n && out.length < 12; i++) {
      if (P[i].c === target) out.push([P[i]]);
      for (j = i + 1; j < n && out.length < 12; j++) {
        if (P[i].c + P[j].c === target) out.push([P[i], P[j]]);
        for (k = j + 1; k < n && out.length < 12; k++) if (P[i].c + P[j].c + P[k].c === target) out.push([P[i], P[j], P[k]]);
      }
    }
    return out;
  }
  function line(p) {
    return '<button class="item" data-go="' + p.go + '" data-p=\'{"id":"' + p.id + '"}\'><span>' + esc(p.t) + '<div class="s">' + esc(p.d || '') + ' · ' + esc(p.note) + '</div></span><span class="amt">' + f2(E.riyal(p.c)) + '</span></button>';
  }

  S.diffFind = function () {
    var s = UI.st, D = UI.D, accs = s.accounts.filter(function (a) { return !a.archived; });
    if (!D.dacc) D.dacc = (accs.filter(function (a) { return a.pot === 'annual'; })[0] || accs[0]).id;
    var b = E.balances(s), app = b[D.dacc] || 0, since = D.dsince || (s.settings.systemStart || '2026-12-01');
    var h = UI.rowSel('الحساب', 'dacc', accs.map(function (a) { return { v: a.id, t: a.name }; }), D.dacc) +
      UI.rowText('رصيده الفعلي الآن', 'dact', D.dact, 'من البنك أو الكاش', '', 'decimal') +
      UI.rowDate('أبحث من تاريخ', 'dsince', since) +
      '<div class="card" style="display:flex;justify-content:space-between;margin-top:12px"><span>رصيد التطبيق</span><b>' + f2(E.riyal(app)) + '</b></div>' +
      '<button class="cta" style="margin-top:6px" data-act="diffGo">ابحث عن الفرق</button>';
    var act = UI.pf(D.dact);
    if (D.drun && !isNaN(act) && D.dact !== '' && D.dact != null) {
      var diff = app - cents(act), pot = E.potOfAccount(s, D.dacc), P = pool(s, D.dacc, pot, since);
      h += '<div class="impact" style="margin-top:12px">الفرق: <b>' + f2(E.riyal(Math.abs(diff))) + '</b> ' + (diff > 0 ? '— الفعلي أقل من التطبيق' : diff < 0 ? '— الفعلي أكثر من التطبيق' : '— متطابق') + '</div>';
      if (diff !== 0) {
        var miss = P.filter(function (p) { return p.k === 'miss'; }), mt = miss.reduce(function (a, p) { return a + p.c; }, 0);
        h += '<div class="sect">عمليات بلا تعويض (' + miss.length + ') · المجموع ' + f2(E.riyal(mt)) + '</div>' + (miss.length ? miss.slice(0, 40).map(line).join('') : '<div class="empty">لا شيء</div>');
        if (miss.length) h += '<div style="font-size:13px;color:#5b6475;margin:4px 0">إن كانت دُفعت فعلاً من هذا الحساب: افتح العملية ← «تعديل البند والدفع» وغيّر «دفعت بـ» إلى هذا الحساب.</div>';
        var cb = combos(P, Math.abs(diff));
        h += '<div class="sect">تطابقات مع الفرق بالضبط</div>';
        if (!cb.length) h += '<div class="empty">لا توجد عملية أو مجموع حتى ثلاث عمليات يساوي الفرق في هذه الفترة. الأرجح عملية خارج الحساب لم تُسجَّل (رسوم، سداد مباشر) أو افتتاحي غير مطابق؛ قارن بكشف البنك.</div>';
        cb.forEach(function (c, i) { h += '<div class="card" style="padding:4px 12px"><div class="sect" style="margin:6px 0">احتمال ' + UI.ar(i + 1) + '</div>' + c.map(line).join('') + '</div>'; });
      }
    }
    return UI.page('تتبّع الفرق', h);
  };
  UI.extra.diffGo = function () { UI.D.drun = 1; UI.render(); };
})();
