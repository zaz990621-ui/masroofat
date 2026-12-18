(function () {
  'use strict';
  var E = Engine, S = Storage;
  var store = new S.Store(typeof indexedDB !== 'undefined' ? S.idbAdapter('masroofat') : S.memoryAdapter());
  var st, view = 'main', ctx = {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var AR = '٠١٢٣٤٥٦٧٨٩';
  var money = function (v) { var n = Math.round(v * 100) / 100; var s = n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); return s; };
  var cmoney = function (c) { return money(c / 100); };
  function today() { var d = new Date(); var p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  var POTS = { monthly: 'الشهري', annual: 'السنوي', reserve: 'الاحتياط', loans: 'السلف', savings: 'الحصالات', future: 'المستقبل', other: 'أخرى' };
  var KIND = { expense: 'مصروف', refund: 'مرتجع', income: 'دخل', transfer: 'تحويل', loan: 'سلفة', loanRepayment: 'سداد سلفة', debt: 'استلمت', debtPayment: 'سداد دين', debtForgive: 'إسقاط دين' };
  function toast(t) { var e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { e.hidden = true; }, 2200); }
  function nameOf(list, id) { var x = list.filter(function (i) { return i.id === id; })[0]; return x ? x.name : '—'; }
  function persist(opsToo) {
    var p = [store.saveColl('transfers')];
    if (opsToo !== false) p.push(store.saveColl('ops'));
    return Promise.all(p);
  }
  function go(v, c) { view = v; ctx = c || {}; render(); window.scrollTo(0, 0); }

  /* ---------- الرئيسية ---------- */
  function main() {
    var t = today(), m = E.monthOf(t), dn = E.dailyNumber(st, t);
    var h = '<h1>مصروفات</h1>';
    if (!dn.ok) {
      h += '<div class="card amber"><b>لم يُحدَّد الرقم اليومي لهذا الشهر</b><div class="muted" style="color:inherit">حدده من الإعدادات ليظهر رقم اليوم.</div><button class="btn sec small" data-go="settings" style="margin-top:8px">فتح الإعدادات</button></div>';
    } else {
      h += '<div class="card"><div class="muted">رقم اليوم</div><div class="big ' + (dn.number < 0 ? 'neg' : '') + '">' + money(dn.number) + '</div>' +
        '<div class="row"><span class="muted">صُرف هذا الشهر</span><span class="amt">' + money(dn.spent) + '</span></div>' +
        '<div class="row"><span class="muted">المتبقي من سقف الشهر</span><span class="amt">' + money(dn.remaining) + '</span></div>' +
        '<div class="muted">اليوم ' + dn.day + ' من ' + dn.days + ' · اليومي ' + money(dn.rate) + '</div></div>';
    }
    h += '<h2>الأوعية</h2><div class="card">';
    ['monthly', 'annual', 'reserve', 'loans'].forEach(function (p) {
      var has = st.accounts.some(function (a) { return a.pot === p; });
      if (!has) return;
      var bal = E.potBalance(st, p), res = E.reserved(st, p);
      h += '<div class="row"><span>' + POTS[p] + (res ? '<div class="muted">محجوز لسداد ' + cmoney(res) + '</div>' : '') + '</span><span class="amt">' + cmoney(bal - res) + '</span></div>';
    });
    h += '</div>';
    var pt = E.pendingTransfers(st).length;
    if (pt) h += '<div class="card amber" data-go="pending"><b>' + pt + ' تحويل بانتظار التنفيذ</b><div style="font-size:13px">اضغط للتفاصيل</div></div>';
    return h;
  }

  /* ---------- إضافة ---------- */
  function addView() {
    var c = ctx.draft = ctx.draft || { kind: 'expense', date: today() };
    var kinds = [['expense', 'مصروف'], ['income', 'دخل'], ['transfer', 'تحويل']];
    var h = '<h1>عملية جديدة</h1><div class="seg">' + kinds.map(function (k) { return '<button data-kind="' + k[0] + '" class="' + (c.kind === k[0] ? 'on' : '') + '">' + k[1] + '</button>'; }).join('') + '</div>';
    h += '<label>المبلغ</label><input id="f_amount" type="number" inputmode="decimal" step="0.01" value="' + esc(c.amount || '') + '" autofocus>';
    h += '<label>التاريخ</label><input id="f_date" type="date" value="' + esc(c.date) + '">';
    if (c.kind === 'expense') {
      h += '<label>البند</label><select id="f_item">' + st.items.filter(function (i) { return !i.archived; }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (i) { return '<option value="' + i.id + '"' + (c.itemId === i.id ? ' selected' : '') + '>' + esc(i.name) + '</option>'; }).join('') + '</select>';
      if (!c.documentOnly && !c.onCredit) h += '<label>حساب الدفع</label>' + accSelect('f_acc', c.accountId);
      h += '<label>المورّد / الجهة ' + (c.onCredit ? '(مطلوب)' : '(اختياري)') + '</label>' + (c.onCredit ? personSelect(c.personId) : '<input id="f_sup" value="' + esc(c.supplier || '') + '" placeholder="مثال: بقالة الحي">');
      h += tog('f_exc', 'استثنائي', 'يُدفع من الاحتياط ولا يدخل رقم اليوم', c.isExceptional);
      h += tog('f_cred', 'لم أدفع حسابه بعد', 'يُسجَّل دين للمورّد ويُحجز المبلغ', c.onCredit);
      h += tog('f_doc', 'ليس من حساباتي (للتوثيق فقط)', 'لا يمس أي وعاء ولا رقم اليوم', c.documentOnly);
    } else if (c.kind === 'income') {
      h += '<label>إلى حساب</label>' + accSelect('f_acc', c.accountId);
    } else {
      h += '<label>من حساب</label>' + accSelect('f_from', c.fromAccountId) + '<label>إلى حساب</label>' + accSelect('f_to', c.toAccountId);
    }
    h += '<label>ملاحظة</label><input id="f_note" value="' + esc(c.note || '') + '">';
    if (ctx.errors) h += '<div class="err">' + ctx.errors.map(esc).join('<br>') + '</div>';
    h += '<button class="btn" id="save">حفظ</button>';
    return h;
  }
  function tog(id, t, sub, on) { return '<div class="tog"><div>' + t + '<small>' + sub + '</small></div><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + '></div>'; }
  function accSelect(id, sel) { return '<select id="' + id + '">' + st.accounts.map(function (a) { return '<option value="' + a.id + '"' + (sel === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>'; }
  function personSelect(sel) {
    return '<select id="f_person"><option value="">— اختر —</option>' + st.people.map(function (p) { return '<option value="' + p.id + '"' + (sel === p.id ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '<option value="__new">＋ جهة جديدة…</option></select>';
  }
  function readDraft() {
    var c = ctx.draft;
    c.amount = $('#f_amount').value; c.date = $('#f_date').value; c.note = $('#f_note').value;
    if (c.kind === 'expense') {
      c.itemId = $('#f_item').value; c.isExceptional = $('#f_exc').checked; c.onCredit = $('#f_cred').checked; c.documentOnly = $('#f_doc').checked;
      if ($('#f_acc')) c.accountId = $('#f_acc').value;
      if ($('#f_sup')) c.supplier = $('#f_sup').value;
      if ($('#f_person')) c.personId = $('#f_person').value;
    } else if (c.kind === 'income') c.accountId = $('#f_acc').value;
    else { c.fromAccountId = $('#f_from').value; c.toAccountId = $('#f_to').value; }
  }
  function ensurePerson(name) {
    var p = { id: E.newId('pe'), name: name, isFamily: false };
    st.people.push(p); return store.saveColl('people').then(function () { return p.id; });
  }
  function saveDraft() {
    readDraft();
    var c = ctx.draft, input = Object.assign({}, c);
    if (input.onCredit && input.documentOnly) { ctx.errors = ['لا يجتمع «لم أدفع» مع «توثيق فقط»']; return render(); }
    var go2 = function () {
      if (input.kind === 'expense' && !input.onCredit && !input.supplier) delete input.supplier;
      if (!input.note) delete input.note;
      var r = E.create(st, input);
      if (!r.ok) { ctx.errors = r.errors; return render(); }
      E.commit(st, r);
      persist().then(function () { toast('تم الحفظ'); ctx = {}; go('main'); });
    };
    if (input.onCredit && input.personId === '__new') {
      var nm = prompt('اسم الجهة'); if (!nm) return;
      ensurePerson(nm.trim()).then(function (id) { input.personId = id; go2(); });
    } else go2();
  }

  /* ---------- السجل ---------- */
  function opLine(o) {
    var sign = (o.kind === 'income' || o.kind === 'refund' || o.kind === 'debt' || o.kind === 'loanRepayment') ? 'in' : '';
    var title = o.itemId ? nameOf(st.items, o.itemId) : KIND[o.kind];
    var tags = '';
    if (o.documentOnly) tags += ' <span class="pill">توثيق</span>';
    if (o.onCredit) tags += ' <span class="pill">دين</span>';
    if (o.isExceptional) tags += ' <span class="pill">استثنائي</span>';
    if (o.voided) tags += ' <span class="pill v">ملغاة</span>';
    return '<div class="row" data-op="' + o.id + '"><span>' + esc(title) + tags + '<div class="muted">' + o.date + (o.note ? ' · ' + esc(o.note) : '') + (o.kind !== 'expense' && o.itemId ? ' · ' + KIND[o.kind] : '') + '</div></span><span class="amt ' + sign + '">' + (sign ? '+' : '') + money(o.amount) + '</span></div>';
  }
  function history() {
    var q = (ctx.q || '').trim();
    var list = st.ops.filter(function (o) { return o.kind !== 'debt' || o.debtKind === 'cash'; }).slice().reverse();
    if (q) list = list.filter(function (o) { return (nameOf(st.items, o.itemId) + ' ' + (o.note || '') + ' ' + (o.supplier || '') + ' ' + o.amount + ' ' + o.date).indexOf(q) >= 0; });
    var h = '<h1>السجل</h1><input id="q" placeholder="بحث…" value="' + esc(q) + '">';
    h += '<div class="card" style="margin-top:10px">' + (list.slice(0, 200).map(opLine).join('') || '<div class="muted">لا توجد عمليات بعد</div>') + '</div>';
    return h;
  }
  function detail() {
    var o = E.op(st, ctx.id); if (!o) return '<div class="card">غير موجودة</div>';
    var h = '<h1>' + (KIND[o.kind] || o.kind) + '</h1><div class="card"><div class="big" style="font-size:32px">' + money(o.amount) + '</div>';
    [['التاريخ', o.date], ['البند', o.itemId ? nameOf(st.items, o.itemId) : ''], ['الحساب', o.accountId ? nameOf(st.accounts, o.accountId) : ''], ['المورّد', o.personId ? nameOf(st.people, o.personId) : o.supplier], ['ملاحظة', o.note]]
      .forEach(function (r) { if (r[1]) h += '<div class="row"><span class="muted">' + r[0] + '</span><span>' + esc(r[1]) + '</span></div>'; });
    h += '</div>';
    if (ctx.errors) h += '<div class="err">' + ctx.errors.map(esc).join('<br>') + '</div>';
    if (!o.voided) {
      if (o.kind === 'expense' && !o.onCredit) h += '<button class="btn sec" id="refund">تسجيل مرتجع</button>';
      h += '<button class="btn danger" id="void">إلغاء العملية</button>';
    }
    h += '<button class="btn sec" data-go="history">رجوع</button>';
    return h;
  }

  /* ---------- بانتظار إجراء ---------- */
  function pending() {
    var h = '<h1>بانتظار إجراء</h1>';
    var tr = E.pendingTransfers(st);
    h += '<h2>تحويلات</h2><div class="card">';
    h += tr.map(function (t) {
      var why = { reimburse: 'تعويض', refundLanding: 'هبوط مرتجع', deposit: 'إيداع', salary: 'راتب', supportTrip: 'دعم رحلة' }[t.reason] || t.reason;
      return '<div class="row"><span>' + money(t.amount) + ' · ' + why + '<div class="muted">من ' + esc(nameOf(st.accounts, t.fromAccountId)) + ' إلى ' + esc(nameOf(st.accounts, t.toAccountId)) + '</div></span><button class="btn small" data-done="' + t.id + '">تم</button></div>';
    }).join('') || '<div class="muted">لا شيء</div>';
    h += '</div><h2>ديون عليّ</h2><div class="card">';
    var ds = E.debts(st).filter(function (d) { return d.outstanding > 0; });
    h += ds.map(function (d) {
      var late = d.debt.dueDate && d.debt.dueDate < today();
      return '<div class="row"><span>' + esc(nameOf(st.people, d.debt.personId)) + ' · ' + money(d.outstanding) + (late ? ' <span class="pill" style="background:#fde7e7;color:#a12626">متأخر</span>' : '') + '<div class="muted">' + d.debt.date + '</div></span><button class="btn small" data-pay="' + d.debt.id + '">سدّدت</button></div>';
    }).join('') || '<div class="muted">لا ديون قائمة</div>';
    h += '</div>';
    if (ctx.errors) h += '<div class="err">' + ctx.errors.map(esc).join('<br>') + '</div>';
    return h;
  }

  /* ---------- الإعدادات ---------- */
  function settings() {
    var m = E.monthOf(today()), rate = st.settings.dailyRates[m] || '';
    var h = '<h1>الإعدادات</h1>';
    h += '<div class="card"><b>الرقم اليومي لشهر ' + m + '</b><label>اليومي</label><input id="s_rate" type="number" inputmode="decimal" value="' + esc(rate) + '"><button class="btn small" id="s_saverate" style="margin-top:10px">حفظ</button></div>';
    h += '<div class="card"><b>بداية النظام</b><div class="muted">لا تُقبل عمليات قبل هذا التاريخ. الأصل 2027-01-01؛ غيّره للتجربة فقط.</div><input id="s_start" type="date" value="' + esc(st.settings.systemStart) + '"><button class="btn small" id="s_savestart" style="margin-top:10px">حفظ</button></div>';
    h += '<div class="card"><b>الحسابات والأرصدة الافتتاحية</b>' + st.accounts.map(function (a) {
      return '<label>' + esc(a.name) + ' (' + POTS[a.pot] + ')</label><input data-open="' + a.id + '" type="number" inputmode="decimal" value="' + esc(a.opening || 0) + '">';
    }).join('') + '<button class="btn small" id="s_saveopen" style="margin-top:10px">حفظ الأرصدة</button></div>';
    h += '<div class="card"><b>البنود</b>' + st.items.map(function (i) {
      return '<div class="row"><input data-iname="' + i.id + '" value="' + esc(i.name) + '" style="width:62%"><span class="muted">' + POTS[i.pot === 'offBudget' ? 'reserve' : i.pot] + '</span></div>' + (i.pot === 'annual' ? '<input data-ibud="' + i.id + '" type="number" placeholder="الميزانية السنوية" value="' + esc(i.annualBudget || '') + '">' : '');
    }).join('') + '<button class="btn small" id="s_saveitems" style="margin-top:10px">حفظ البنود</button></div>';
    h += '<div class="card"><b>النسخة</b><div class="row"><span class="muted">رقم الإصدار</span><span>' + APP_VERSION + '</span></div><div class="row"><span class="muted">صيغة البيانات</span><span>' + S.SCHEMA + '</span></div><button class="btn sec" id="s_update">تحديث متاح؟</button><button class="btn sec" id="s_export">تصدير نسخة (JSON)</button></div>';
    return h;
  }

  /* ---------- الرسم والأحداث ---------- */
  function render() {
    var h = { main: main, add: addView, history: history, detail: detail, pending: pending, settings: settings }[view]();
    $('#app').innerHTML = h;
    ['main', 'history', 'pending', 'settings'].forEach(function (v) { });
    document.querySelectorAll('#tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.go === (view === 'detail' ? 'history' : view)); });
    var n = E.pendingTransfers(st).length + E.debts(st).filter(function (d) { return d.outstanding > 0; }).length;
    var pb = $('#pbadge'); pb.hidden = !n; pb.textContent = n;
    if (view === 'add') { var f = $('#f_person'); if (f) f.onchange = function () { readDraft(); if (f.value === '__new') { /* يُنشأ عند الحفظ */ } }; }
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-kind],[data-op],[data-done],[data-pay],#save,#refund,#void,#s_saverate,#s_savestart,#s_saveopen,#s_saveitems,#s_update,#s_export');
    if (!t) return;
    if (t.dataset.go) { if (t.dataset.go === 'add') ctx = {}; return go(t.dataset.go, t.dataset.go === 'add' ? {} : undefined); }
    if (t.dataset.kind) { readDraft(); ctx.draft.kind = t.dataset.kind; ctx.errors = null; return render(); }
    if (t.dataset.op) return go('detail', { id: t.dataset.op });
    if (t.dataset.done) { E.markDone(st, t.dataset.done, today()); return persist(false).then(function () { toast('تم'); render(); }); }
    if (t.dataset.pay) {
      var d = E.op(st, t.dataset.pay), left = E.riyal(E.debtOutstanding(st, d));
      var a = prompt('مبلغ السداد', left); if (!a) return;
      var r = E.create(st, { kind: 'debtPayment', amount: Number(a), date: today(), originalOpId: d.id, accountId: st.accounts.filter(function (x) { return x.pot === d.reservePot; })[0].id });
      if (!r.ok) { ctx.errors = r.errors; return render(); }
      E.commit(st, r); return persist().then(function () { ctx.errors = null; toast('تم السداد'); render(); });
    }
    switch (t.id) {
      case 'save': return saveDraft();
      case 'refund': {
        var o = E.op(st, ctx.id), a2 = prompt('مبلغ المرتجع', o.amount); if (!a2) return;
        var r2 = E.create(st, { kind: 'refund', amount: Number(a2), date: today() < o.date ? o.date : today(), originalOpId: o.id });
        if (!r2.ok) { ctx.errors = r2.errors; return render(); }
        E.commit(st, r2); return persist().then(function () { toast('تم المرتجع'); go('history'); });
      }
      case 'void': {
        if (!confirm('إلغاء هذه العملية؟ تبقى في السجل مشطوبة.')) return;
        var v = E.voidOp(st, ctx.id);
        if (!v.ok) { ctx.errors = v.errors; return render(); }
        return Promise.all([store.saveColl('ops'), store.saveColl('transfers')]).then(function () { toast('أُلغيت'); go('history'); });
      }
      case 's_saverate': { var val = Number($('#s_rate').value); st.settings.dailyRates[E.monthOf(today())] = val > 0 ? val : undefined; return store.saveSettings().then(function () { toast('تم'); }); }
      case 's_savestart': if (!$('#s_start').value) return; st.settings.systemStart = $('#s_start').value; return store.saveSettings().then(function () { toast('تم'); });
      case 's_saveopen': document.querySelectorAll('[data-open]').forEach(function (i) { E.account(st, i.dataset.open).opening = Number(i.value) || 0; }); return store.saveColl('accounts').then(function () { toast('تم'); });
      case 's_saveitems':
        document.querySelectorAll('[data-iname]').forEach(function (i) { E.item(st, i.dataset.iname).name = i.value.trim() || E.item(st, i.dataset.iname).name; });
        document.querySelectorAll('[data-ibud]').forEach(function (i) { E.item(st, i.dataset.ibud).annualBudget = Number(i.value) || 0; });
        return store.saveColl('items').then(function () { toast('تم'); });
      case 's_update':
        if (!navigator.serviceWorker) return toast('غير مدعوم');
        return navigator.serviceWorker.getRegistration().then(function (r) { if (!r) return toast('لا تحديث'); return r.update().then(function () { if (r.waiting) { r.waiting.postMessage('skip'); toast('جارٍ التحديث…'); setTimeout(function () { location.reload(); }, 800); } else toast('أنت على أحدث إصدار'); }); });
      case 's_export': {
        var b = new Blob([store.exportJSON()], { type: 'application/json' }), u = URL.createObjectURL(b), a3 = document.createElement('a');
        a3.href = u; a3.download = 'masroofat-' + today() + '.json'; document.body.appendChild(a3); a3.click(); a3.remove(); return;
      }
    }
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'q') { ctx.q = e.target.value; var p = e.target.selectionStart; var h = history(); $('#app').innerHTML = h; var q = $('#q'); q.focus(); q.setSelectionRange(p, p); } });

  store.load().then(function (s) {
    st = s; render();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js');
  }).catch(function (err) { $('#app').innerHTML = '<div class="err">تعذر فتح التخزين: ' + esc(err && err.message) + '</div>'; });
  window.__app = { get state() { return st; }, store: store };
})();
