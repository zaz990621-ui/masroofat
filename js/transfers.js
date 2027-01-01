/* شاشة التحويلات: المعلّقة + السجل، مع تعديل الوجهة والمصدر والإلغاء والتراجع */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  UI.T = { tab: 'pending' };
  var WHY = { reimburse: 'تعويض', refundLanding: 'هبوط مرتجع', tripSupport: 'دعم رحلة', salary: 'الراتب', jarPurchase: 'من الحصالة', jarExcess: 'الزائد للاحتياط', deposit: 'إيداع' };
  var ST = { pending: 'معلّق', done: 'تم', cancelled: 'أُلغي', void: 'أُلغي مع عمليته' };
  function title(t) { var src = t.sourceOpId && E.op(UI.st, t.sourceOpId); return src ? UI.opTitle(src) : (t.label || WHY[t.reason] || t.reason || 'تحويل'); }
  function route(t) { return (t.fromAccountId ? esc(UI.accName(t.fromAccountId)) : 'البنك') + ' ← ' + esc(UI.accName(t.toAccountId)); }
  function row(t) {
    var d = t.doneDate || t.date || '';
    return '<button class="item" data-go="trDetail" data-p=\'{"id":"' + t.id + '"}\'><span>' + esc(title(t)) + '<div class="s">' + route(t) + ' · ' + esc(WHY[t.reason] || '') + (d ? ' · ' + UI.dateShort(d) : '') + ' · ' + ST[t.status] + '</div></span><b>' + f2(t.amount) + '</b></button>';
  }
  function opRow(o) {
    return '<button class="item" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'' + (o.voided ? ' style="opacity:.55"' : '') + '><span>تحويل بين حسابين' + (o.voided ? ' <span class="pill v">ملغاة</span>' : '') + '<div class="s">' + (o.fromAccountId ? esc(UI.accName(o.fromAccountId)) : '') + ' ← ' + (o.toAccountId ? esc(UI.accName(o.toAccountId)) : '') + ' · ' + UI.dateShort(o.date) + (o.note ? ' · ' + esc(o.note) : '') + '</div></span><b>' + f2(o.amount) + '</b></button>';
  }
  S.transfers = function () {
    var s = UI.st, T = UI.T, h = '';
    h += '<div class="chips"><button class="chip' + (T.tab === 'pending' ? ' on' : '') + '" data-act="trTab" data-v="pending">معلّقة</button><button class="chip' + (T.tab === 'log' ? ' on' : '') + '" data-act="trTab" data-v="log">السجل</button></div>';
    if (T.tab === 'pending') {
      var tr = E.pendingTransfers(s);
      h += '<div style="font-size:13px;color:#5b6475;margin:4px 0 8px">التحويل بين وعاءين. اختر الحسابين اللذين نُفّذ بينهما فعلاً ثم اضغط «تم». أرصدة الأوعية لا تتغير، وتتغير أرصدة الحسابات فقط.</div>';
      h += tr.map(function (t) {
        var pf = t.fromAccountId ? E.potOfAccount(s, t.fromAccountId) : null, pt = E.potOfAccount(s, t.toAccountId), PN = UI.potNames || {};
        var rt = (pf ? PN[pf] || pf : 'البنك') + ' ← ' + (PN[pt] || pt);
        return '<div class="trc"><div class="trh" data-go="trDetail" data-p=\'{"id":"' + t.id + '"}\'><span>' + esc(title(t)) + '<div class="s">من ' + esc(rt.split(' ← ')[0]) + ' إلى ' + esc(rt.split(' ← ')[1]) + (WHY[t.reason] ? ' · ' + esc(WHY[t.reason]) : '') + '</div></span><b>' + f2(t.amount) + '</b></div>' +
          '<div class="trs">' + UI.trSrc(t) + '<span class="arr">←</span>' + (UI.trDest(t) || '<span class="one">' + esc(UI.accName(t.toAccountId)) + '</span>') + '</div>' +
          '<button class="cta" data-act="done" data-id="' + t.id + '">تم التحويل</button></div>';
      }).join('') || '<div class="empty">لا تحويلات معلّقة</div>';
      return UI.page('التحويلات', h);
    }
    var items = s.transfers.filter(function (t) { return t.status !== 'pending'; }).map(function (t) { return { d: t.doneDate || t.date || '', html: row(t) }; })
      .concat(s.ops.filter(function (o) { return o.kind === 'transfer' && (T.showVoid || !o.voided); }).map(function (o) { return { d: o.date, html: opRow(o) }; }))
      .sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 300), cur = '';
    items.forEach(function (x) { var m = (x.d || '').slice(0, 7); if (m !== cur) { cur = m; h += '<div class="sect">' + (m ? UI.monthName(m) : 'بلا تاريخ') + '</div>'; } h += x.html; });
    var vc = s.ops.filter(function (o) { return o.kind === 'transfer' && o.voided; }).length;
    if (vc || T.showVoid) h += '<button class="mini sec" data-act="trVoid" style="margin:18px auto 0;display:block">' + (T.showVoid ? 'إخفاء الملغاة' : 'إظهار الملغاة (' + UI.ar(vc) + ')') + '</button>';
    return UI.page('التحويلات', h || '<div class="empty">لا تحويلات في السجل</div>');
  };
  S.trDetail = function (p) {
    var s = UI.st, t = E.byId(s.transfers, p.id); if (!t) return UI.page('تحويل', '<div class="card">غير موجود</div>');
    var R = function (l, v) { return v ? '<div class="row"><span class="l">' + l + '</span><span class="v">' + v + '</span></div>' : ''; };
    var h = '<div class="card"><div style="display:flex;justify-content:space-between"><span>' + esc(title(t)) + '</span><b>' + f2(t.amount) + '</b></div></div>';
    h += R('الحالة', ST[t.status]) + R('السبب', esc(WHY[t.reason] || t.reason || '')) + R('من', t.fromAccountId ? esc(UI.accName(t.fromAccountId)) : 'البنك') + R('إلى', esc(UI.accName(t.toAccountId))) + R('تاريخ العملية', t.date ? UI.dateShort(t.date) : '');
    if (t.status !== 'cancelled') h += UI.rowDate(t.status === 'done' ? 'تاريخ التنفيذ (تاريخ البنك)' : 'تاريخ التنفيذ', 'trd_' + t.id, UI.D['trd_' + t.id] || t.doneDate || UI.today());
    var foot = '';
    if (t.sourceOpId && E.op(s, t.sourceOpId)) foot += '<button class="cta sec" data-go="opDetail" data-p=\'{"id":"' + t.sourceOpId + '"}\'>فتح العملية المصدر</button>';
    if (t.status !== 'cancelled') foot += '<button class="cta sec" data-act="editTrAcc" data-id="' + t.id + '">تغيير حساب الوجهة</button>';
    if (t.status !== 'cancelled' && t.fromAccountId) foot += '<button class="cta sec" data-act="editTrFrom" data-id="' + t.id + '">تغيير حساب المصدر</button>';
    if (t.status === 'pending') foot += '<button class="cta" data-act="done" data-id="' + t.id + '">تم التحويل</button><button class="cta sec" data-act="cancelTr" data-id="' + t.id + '">إلغاء التحويل</button>';
    if (t.status === 'done') foot += '<button class="cta" data-act="saveTrDate" data-id="' + t.id + '">حفظ تاريخ التنفيذ</button>';
    if (t.status === 'done') foot += '<button class="cta sec" data-act="undoTr" data-id="' + t.id + '">تراجع (إعادته معلّقاً)</button>';
    if (t.status === 'cancelled' || t.status === 'void') foot += '<button class="cta sec" data-act="trPurge" data-id="' + t.id + '">حذف نهائي</button>';
    if (t.status === 'cancelled') foot += '<button class="cta sec" data-act="undoTr" data-id="' + t.id + '">استعادة كمعلّق</button>';
    return UI.page('تفاصيل التحويل', h, foot);
  };
  function setStatus(t, st, msg) {
    t.status = st; if (st !== 'done') t.doneDate = null;
    UI.save({ transfers: 1, jars: 1 }).then(function () { UI.toast(msg); UI.render(); });
  }
  UI.extra.saveTrDate = function (t) { var tr = E.byId(UI.st.transfers, t.dataset.id), d = UI.D['trd_' + t.dataset.id]; if (!tr || !d) return UI.toast('اختر التاريخ'); if (UI.isFuture(d)) return UI.toast(UI.FUTURE); tr.doneDate = d; UI.save({ transfers: 1 }).then(function () { UI.toast('حُفظ التاريخ'); UI.render(); }); };

  /* تعديل تحويل يدوي (عملية من نوع transfer) */
  S.editTr = function (p) {
    var s = UI.st, o = E.op(s, p.id); if (!o) return UI.page('تعديل', '<div class="empty">غير موجودة</div>');
    if (UI.D.tloaded !== o.id) UI.D = { tloaded: o.id, tamt: String(o.amount), tfrom: o.fromAccountId || '', tto: o.toAccountId || '', tdate: o.date, tnote: o.note || '' };
    var D = UI.D, ao = s.accounts.filter(function (a) { return !a.archived || a.id === o.fromAccountId || a.id === o.toAccountId; }).map(function (a) { return { v: a.id, t: a.name }; });
    var h = UI.rowText('المبلغ', 'tamt', D.tamt, '', '', 'decimal') + UI.rowSel('من', 'tfrom', ao, D.tfrom) + UI.rowSel('إلى', 'tto', ao, D.tto) + UI.rowDate('التاريخ', 'tdate', D.tdate) + UI.rowText('ملاحظة', 'tnote', D.tnote, 'اختياري');
    return UI.page('تعديل التحويل', h, UI.err() + '<button class="cta" data-act="saveEditTr" data-id="' + o.id + '">حفظ</button>');
  };
  UI.extra.editTrOpOpen = function (t) { UI.D = {}; UI.go('editTr', { id: t.dataset.id }); };
  UI.extra.saveEditTr = function (t) {
    var s = UI.st, o = E.op(s, t.dataset.id), D = UI.D, amt = UI.pf(D.tamt), errs = [];
    if (!o || o.voided || o.kind !== 'transfer') return;
    if (!(amt > 0)) errs.push('اكتب مبلغاً صحيحاً');
    if (!D.tfrom || !D.tto || D.tfrom === D.tto) errs.push('اختر حسابين مختلفين');
    if (!D.tdate) errs.push('اختر التاريخ'); else if (UI.isFuture(D.tdate)) errs.push(UI.FUTURE);
    if (errs.length) { UI.cur.err = errs; return UI.render(); }
    UI.cur.err = null;
    var next = { amount: amt, fromAccountId: D.tfrom, toAccountId: D.tto, date: D.tdate, note: (D.tnote || '').trim() || undefined }, before = {}, ch = 0;
    Object.keys(next).forEach(function (k) { if (JSON.stringify(next[k]) !== JSON.stringify(o[k]) && !(next[k] == null && o[k] == null)) { before[k] = o[k]; ch++; } });
    if (!ch) return UI.back();
    var stamp = new Date().toISOString();
    o.edits = (o.edits || []).concat([{ at: stamp, before: before }]);
    Object.keys(next).forEach(function (k) { if (next[k] === undefined) delete o[k]; else o[k] = next[k]; });
    o.updatedAt = stamp; o.uploadedAt = '';
    UI.sortOps();
    UI.save({ ops: [o] }).then(function () { UI.toast('تم التعديل'); UI.D = {}; UI.back(); });
  };
  UI.extra.trVoid = function () { UI.T.showVoid = !UI.T.showVoid; UI.render(); };
  UI.extra.trTab = function (t) { UI.T.tab = t.dataset.v; UI.render(); };
  UI.extra.cancelTr = function (t) { var tr = E.byId(UI.st.transfers, t.dataset.id); if (!tr || tr.status !== 'pending') return; if (confirm('إلغاء هذا التحويل؟ لن يؤثر على الأرصدة.')) setStatus(tr, 'cancelled', 'أُلغي'); };
  UI.extra.undoTr = function (t) { var tr = E.byId(UI.st.transfers, t.dataset.id); if (!tr) return; if (confirm('إعادة التحويل إلى «معلّق»؟ ' + (tr.status === 'done' ? 'سيُرفع أثره من الأرصدة حتى تنفّذه من جديد.' : ''))) setStatus(tr, 'pending', 'أُعيد معلّقاً'); };
  UI.extra.editTrFrom = function (t) {
    var s = UI.st, tr = E.byId(s.transfers, t.dataset.id), pot = E.potOfAccount(s, tr.fromAccountId), l = s.accounts.filter(function (a) { return !a.archived && a.pot === pot; });
    var v = prompt('من أي حساب خرج التحويل فعلاً؟ اكتب الرقم:\n' + l.map(function (a, i) { return (i + 1) + ' - ' + a.name + (a.id === tr.fromAccountId ? ' (الحالي)' : ''); }).join('\n'), ''); if (!v) return;
    var a = l[Number(UI.pf(v)) - 1]; if (!a) return UI.toast('رقم غير صحيح');
    tr.fromAccountId = a.id; UI.save({ transfers: 1 }).then(function () { UI.toast('تم التعديل'); UI.render(); });
  };
})();
