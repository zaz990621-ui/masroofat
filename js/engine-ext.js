/* امتدادات المحرك: الحصالات، الشراء الكبير من حصالة، إقفال الشهر وتحويلات الراتب */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else factory(root.Engine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  var C = E.cents, R = E.riyal;

  /* ---------- الحصالات ---------- */
  /* المجمَّع: الافتتاحي + الإيداعات + الأقساط المنفَّذة. المسحوب: حصة الحصالة في عمليات شراء المشروع القائمة (مشتق من العمليات). المتاح = المجمَّع − المسحوب − withdrawn القديم */
  function jarContrib(state, jarId) {
    var j = E.byId(state.jars || [], jarId); if (!j) return 0;
    var b = C(j.opening || 0);
    E.active(state).forEach(function (o) {
      if (o.kind === 'jarDeposit' && o.jarId === jarId) b += C(o.amount);
    });
    state.transfers.forEach(function (t) {
      if (t.status === 'done' && t.jarShares) t.jarShares.forEach(function (sh) { if (sh.jarId === jarId) b += C(sh.amount); });
    });
    return b;
  }
  function jarDrawn(state, jarId) {
    var d = 0;
    E.active(state).forEach(function (o) { if (o.jarId === jarId && o.jarDraw) d += C(o.jarDraw); });
    return d;
  }
  function jarBalance(state, jarId) {
    var j = E.byId(state.jars || [], jarId); if (!j) return 0;
    var b = jarContrib(state, jarId) - jarDrawn(state, jarId);
    if (j.withdrawn) b -= C(j.withdrawn);
    return b;
  }
  function jarInfo(state, jarId) {
    var j = E.byId(state.jars, jarId), bal = jarBalance(state, jarId), isP = j.kind === 'project', con = jarContrib(state, jarId);
    var left = C(j.target) - (isP ? con : bal);
    var inst = Math.max(0, Math.min(C(j.installment || 0), left));
    return { jar: j, balance: R(bal), contributed: R(con), drawn: R(jarDrawn(state, jarId)), project: isP, remaining: R(Math.max(0, left)), installment: R(inst), complete: left <= 0, months: inst > 0 ? Math.ceil(left / C(j.installment)) : 0 };
  }
  function jars(state) {
    return (state.jars || []).filter(function (j) { return j.state === 'collecting' || j.state === 'complete'; }).map(function (j) {
      var i = jarInfo(state, j.id);
      if (i.complete && j.state === 'collecting') j.state = 'complete';
      return i;
    });
  }
  function jarDeposit(state, input) {
    var j = E.byId(state.jars, input.jarId), i = j && jarInfo(state, j.id), e = [];
    if (!j) e.push('اختر الحصالة');
    else if (C(input.amount) > C(i.remaining)) e.push('المبلغ أكبر من المتبقي للهدف');
    if (!(C(input.amount) > 0)) e.push('المبلغ مطلوب');
    if (!E.account(state, input.fromAccountId)) e.push('اختر مصدر المال');
    if (e.length) return { ok: false, errors: e };
    var o = { id: E.newId('op'), kind: 'jarDeposit', jarId: j.id, amount: R(C(input.amount)), date: input.date, fromAccountId: input.fromAccountId, note: input.note || '', createdAt: new Date().toISOString(), uploadedAt: '' };
    o.updatedAt = o.createdAt;
    state.ops.push(o);
    jarInfo(state, j.id);
    return { ok: true, ops: [o] };
  }
  function jarCreate(state, d) {
    var j = { id: E.newId('jar'), name: d.name, target: Number(d.target), opening: Number(d.opening || 0), installment: Number(d.installment || 0), state: 'collecting', withdrawn: 0 };
    state.jars.push(j); return j;
  }
  function jarClose(state, jarId, fin) {
    var j = E.byId(state.jars, jarId); if (!j) return { ok: false, errors: ['غير موجودة'] };
    var bal = jarBalance(state, jarId);
    j.state = fin;
    if (bal > 0) {
      var t = { id: E.newId('tr'), amount: R(bal), fromAccountId: E.mainAccount(state, 'jars'), toAccountId: E.mainAccount(state, 'reserve'), reason: 'jarExcess', sourceOpId: null, status: 'pending', doneDate: null, date: new Date().toISOString().slice(0, 10) };
      state.transfers.push(t); j.withdrawn = R(bal);
    }
    return { ok: true, returned: R(Math.max(0, bal)) };
  }
  /* حذف نهائي لحصالة منفَّذة/ملغاة (لا تُحذف إن عليها مشتريات حقيقية) */
  function jarPurge(state, jarId) {
    var j = E.byId(state.jars, jarId); if (!j) return { ok: false, errors: ['غير موجودة'] };
    if (j.state !== 'executed' && j.state !== 'cancelled') return { ok: false, errors: ['أغلق الحصالة أولاً (إلغاء أو تنفيذ)'] };
    var live = state.ops.filter(function (o) { return !o.voided && o.jarId === jarId && o.kind !== 'jarDeposit'; });
    if (live.length) return { ok: false, errors: ['عليها ' + live.length + ' عملية شراء فعلية؛ ألغها أولاً'] };
    var opIds = state.ops.filter(function (o) { return o.jarId === jarId; }).map(function (o) { return o.id; });
    var trIds = state.transfers.filter(function (t) { return t.jarId === jarId || (t.reason === 'jarExcess' && !t.sourceOpId && j.withdrawn && Math.abs(Number(t.amount) - Number(j.withdrawn)) < 0.005 && t.status !== 'done') || (opIds.indexOf(t.sourceOpId) >= 0 && t.sourceOpId); }).map(function (t) { return t.id; });
    state.ops = state.ops.filter(function (o) { return opIds.indexOf(o.id) < 0; });
    state.transfers = state.transfers.filter(function (t) { return trIds.indexOf(t.id) < 0; });
    state.jars = state.jars.filter(function (x) { return x.id !== jarId; });
    (state.files || []).forEach(function (f) { if (f.kind === 'project' && f.jarId === jarId) delete f.jarId; });
    return { ok: true, opIds: opIds, transferIds: trIds };
  }
  function trPurge(state, id) {
    var t = E.byId(state.transfers, id); if (!t) return { ok: false, errors: ['غير موجود'] };
    if (t.status !== 'cancelled' && t.status !== 'void') return { ok: false, errors: ['لا يُحذف إلا الملغى'] };
    state.transfers = state.transfers.filter(function (x) { return x.id !== id; });
    return { ok: true };
  }
  /* من أين الفرق بين «المتبقي المتوقع» ورصيد وعاء الشهري الفعلي؟ */
  function potGap(state, ym) {
    var N = E.daysInMonth(ym), last = ym + '-' + (N < 10 ? '0' : '') + N, dn = E.dailyNumber(state, last);
    if (!dn.ok) return { ok: false };
    var pp = ym.split('-').map(Number), pm = pp[1] === 1 ? (pp[0] - 1) + '-12' : pp[0] + '-' + (pp[1] - 1 < 10 ? '0' : '') + (pp[1] - 1);
    var prevEnd = pm + '-' + String(E.daysInMonth(pm)).padStart(2, '0');
    var mon = state.accounts.filter(function (a) { return a.pot === 'monthly'; });
    var potSum = function (st, date) { var b = date ? E.balancesAsOf(st, date) : E.balances(st); return mon.reduce(function (x, a) { return x + (b[a.id] || 0); }, 0); };
    var cur = potSum(state), open = potSum(state, prevEnd), ceiling = C(dn.ceiling), expected = C(dn.remaining);
    var gap = cur - expected, rows = [], sum = 0;
    var push = function (label, c, opId) { if (Math.abs(c) < 1) return; rows.push({ label: label, amount: R(c), opId: opId || null }); sum += c; };
    push('رصيد الوعاء أول الشهر أقل/أكثر من السقف', open - ceiling);
    var base = potSum(state);
    E.active(state).forEach(function (o) {
      if (o.date && o.date <= prevEnd) return;
      var d = base - potSum(Object.assign({}, state, { ops: state.ops.filter(function (x) { return x !== o; }) }));
      var adj = 0, inM = o.date && o.date.slice(0, 7) === ym && o.date <= last;
      if (inM && !o.documentOnly && (o.kind === 'expense' || o.kind === 'refund') && E.burdenPot(state, o) === 'monthly') adj = o.kind === 'expense' ? C(o.amount) : -C(o.amount);
      if (inM && o.kind === 'settlement' && !o.inv) adj = -o.sign * C(o.amount);
      var c = d + adj; if (Math.abs(c) < 1) return;
      var lb;
      if (o.kind === 'expense') lb = (E.burdenPot(state, o) === 'monthly' ? 'مصروف شهري دُفع من خارج وعاء الشهري' : 'مصروف على السنوي/الاحتياط دُفع من الشهري');
      else if (o.kind === 'refund') lb = 'استرجاع';
      else if (o.kind === 'settlement') lb = 'تسوية';
      else if (o.kind === 'income') lb = 'دخل';
      else lb = 'عملية (' + o.kind + ')';
      if (o.date && o.date > last) lb += ' · بعد نهاية الشهر';
      push(lb + (o.note ? ' · ' + o.note : ''), c, o.id);
    });
    state.transfers.forEach(function (t) {
      if (t.status !== 'done') return;
      var dd = t.doneDate || t.date || ''; if (dd && dd <= prevEnd) return;
      var d = base - potSum(Object.assign({}, state, { transfers: state.transfers.filter(function (x) { return x !== t; }) }));
      push('تحويل منفَّذ ' + (t.reason || '') + (dd ? ' · ' + dd : ''), d, null);
    });
    push('تحويلات تعويض معلّقة (تُخصم من المتوقع)', C(dn.pending));
    var rest = gap - sum; if (Math.abs(rest) >= 1) rows.push({ label: 'غير مصنّف', amount: R(rest) });
    return { ok: true, expected: R(expected), actual: R(cur), gap: R(gap), rows: rows, open: R(open), ceiling: R(ceiling) };
  }
  function jarCancel(state, jarId) { return jarClose(state, jarId, 'cancelled'); }
  function jarFinish(state, jarId) { return jarClose(state, jarId, 'executed'); }

  /* شراء كبير: إن حُددت حصالة فالمبلغ يُغطّى منها، والزائد يرجع للاحتياط، والناقص يُغطّى من الاحتياط */
  function purchaseFromJar(state, input) {
    var j = E.byId(state.jars, input.jarId);
    if (!j) return { ok: false, errors: ['اختر الحصالة'] };
    if (j.kind === 'project') return { ok: false, errors: ['حصالة المشروع يُشترى منها من شاشة المشروع'] };
    var i = jarInfo(state, j.id);
    if (!i.complete) return { ok: false, errors: ['الحصالة لم تكتمل بعد'] };
    var base = Object.assign({}, input); delete base.jarId;
    var r = E.create(state, Object.assign(base, { skipAutoTransfer: false }));
    if (!r.ok) return r;
    var op = r.ops[0];
    op.jarId = j.id;
    // استبدل التحويل المعلّق الافتراضي (من الاحتياط) بتحويلات الحصالة
    r.transfers = [];
    var amt = C(op.amount), bal = jarBalance(state, j.id), used = Math.min(bal, amt), excess = bal - used, short = amt - used;
    var jarsAcc = E.mainAccount(state, 'jars'), resAcc = E.mainAccount(state, 'reserve');
    var mk = function (from, to, v, reason) { if (v > 0 && from !== to) r.transfers.push({ id: E.newId('tr'), amount: R(v), fromAccountId: from, toAccountId: to, reason: reason, sourceOpId: op.id, status: 'pending', doneDate: null, date: op.date }); };
    mk(jarsAcc, op.accountId, used, 'jarPurchase');
    mk(resAcc, op.accountId, short, 'reimburse');
    mk(jarsAcc, resAcc, excess, 'jarExcess');
    j.state = 'executed'; j.withdrawn = R(bal);
    E.commit(state, r);
    return { ok: true, ops: r.ops, transfers: r.transfers, used: R(used), excess: R(excess), short: R(short) };
  }


  /* شراء بند من مشروع بحصالة المشروع: سحب جزئي بسقف المتاح، والباقي من الاحتياط، ولا تُغلق الحصالة */
  function purchaseFromProjectJar(state, input) {
    var j = E.byId(state.jars, input.pjarId);
    if (!j || j.kind !== 'project') return { ok: false, errors: ['حصالة المشروع غير صالحة'] };
    if (j.state !== 'collecting' && j.state !== 'complete') return { ok: false, errors: ['الحصالة مغلقة'] };
    var amt = C(input.amount), avail = jarBalance(state, j.id);
    var use = (input.jarUse == null || input.jarUse === '') ? Math.min(avail, amt) : C(input.jarUse), e = [];
    if (!(amt > 0)) e.push('المبلغ مطلوب');
    if (use < 0) e.push('حصة الحصالة لا تكون سالبة');
    if (use > amt) e.push('حصة الحصالة أكبر من المبلغ');
    if (use > avail) e.push('حصة الحصالة أكبر من المتاح (' + R(avail) + ')');
    if (e.length) return { ok: false, errors: e };
    var base = Object.assign({}, input); delete base.pjarId; delete base.jarUse; delete base.jarId;
    var r = E.create(state, Object.assign(base, { skipAutoTransfer: false }));
    if (!r.ok) return r;
    var op = r.ops[0];
    if (use > 0) { op.jarId = j.id; op.jarDraw = R(use); }
    r.transfers = [];
    var short = amt - use, jarsAcc = E.mainAccount(state, 'jars'), resAcc = E.mainAccount(state, 'reserve');
    var mk = function (from, to, v, reason) { if (v > 0 && from !== to) r.transfers.push({ id: E.newId('tr'), amount: R(v), fromAccountId: from, toAccountId: to, reason: reason, sourceOpId: op.id, status: 'pending', doneDate: null, date: op.date }); };
    mk(jarsAcc, op.accountId, use, 'jarPurchase');
    mk(resAcc, op.accountId, short, 'reimburse');
    E.commit(state, r);
    return { ok: true, ops: r.ops, transfers: r.transfers, used: R(use), short: R(short) };
  }

  /* ---------- فحص سلامة البيانات ---------- */
  function audit(state) {
    var out = [], add = function (l, t) { out.push({ level: l, text: t }); }, seen = {}, set = state.settings;
    ['ops', 'transfers', 'accounts', 'items'].forEach(function (k) { (state[k] || []).forEach(function (x) { var key = k + '|' + x.id; if (seen[key]) add('err', 'معرّف مكرر في ' + k); seen[key] = 1; }); });
    var carIds = (set.cars || []).map(function (c) { return c.id; }), dre = /^\d{4}-\d{2}-\d{2}$/;
    state.ops.forEach(function (o) {
      var tag = (o.date || '؟') + ' · ' + (o.amount != null ? o.amount : '؟');
      if (!isFinite(o.amount) || o.amount < 0) add('err', 'مبلغ غير صالح: ' + tag);
      if (!dre.test(o.date || '')) add('err', 'تاريخ غير صالح: ' + tag);
      if (o.voided) return;
      if ((o.kind === 'expense' || o.kind === 'refund') && !E.item(state, o.itemId)) add('err', 'عملية بلا بند: ' + tag);
      if (o.accountId && !E.account(state, o.accountId)) add('err', 'عملية على حساب غير موجود: ' + tag);
      if (o.carId && carIds.indexOf(o.carId) < 0) add('warn', 'عملية مربوطة بسيارة محذوفة: ' + tag);
      if (o.kind === 'refund') { var og = E.op(state, o.originalOpId); if (!og) add('err', 'مرتجع بلا أصل: ' + tag); else if (og.voided) add('err', 'مرتجع على مصروف ملغى: ' + tag); }
      if (o.kind === 'debt' && o.expenseOpId) { var ex = E.op(state, o.expenseOpId); if (!ex || ex.voided) add('err', 'دين بلا مصروفه: ' + tag); }
      if (set.systemStart && dre.test(o.date || '') && o.date < set.systemStart && !o.allowBeforeStart) add('warn', 'عملية قبل بداية النظام: ' + tag);
    });
    state.transfers.forEach(function (t) {
      if (t.sourceOpId) { var so = E.op(state, t.sourceOpId); if (!so) add('err', 'تحويل بلا عملية أصل (' + t.amount + ')'); else if (so.voided && t.status !== 'void') add('err', 'تحويل قائم لعملية ملغاة (' + t.amount + ')'); else if (!so.voided && t.status === 'void') add('err', 'تحويل ملغى لعملية قائمة (' + t.amount + ')'); }
      if (t.fromAccountId && !E.account(state, t.fromAccountId)) add('err', 'تحويل من حساب غير موجود');
      if (t.toAccountId && !E.account(state, t.toAccountId)) add('err', 'تحويل إلى حساب غير موجود');
    });
    (state.jars || []).forEach(function (j) { if ((j.state === 'collecting' || j.state === 'complete') && jarBalance(state, j.id) < 0) add('err', 'رصيد حصالة سالب: ' + j.name); });
    var b = E.balances(state); Object.keys(b).forEach(function (k) { if (!isFinite(b[k])) add('err', 'رصيد غير صالح: ' + k); });
    var an = state.items.filter(function (i) { return i.pot === 'annual' && !i.archived; }).reduce(function (t, i) { return t + C(i.annualBudget || 0); }, 0), tot = C((set.annualTransfer || 0) * 12);
    if (an > tot + 100) add('err', 'مجموع بنود السنوي (' + R(an) + ') أكبر من الميزانية السنوية (' + R(tot) + ')');
    var cm = E.monthOf(new Date().toISOString().slice(0, 10)); if (cm >= E.monthOf(set.systemStart) && !(set.dailyRates || {})[cm]) add('warn', 'لم تُحدَّد اليومية للشهر الحالي');
    (set.cars || []).forEach(function (c) { (c.maint || []).forEach(function (m) { if (!(m.every > 0)) add('err', 'بند صيانة بلا مسافة: ' + c.name + ' · ' + m.name); }); });
    return out;
  }

  /* ---------- إقفال الشهر ---------- */
  function closeOf(state, ym) { return (state.closes || []).filter(function (c) { return c.month === ym; })[0]; }
  /* حسابات وعاء الشهري التي تُجرد عند الإقفال (حسابات العملات خارجها) */
  function closeAccounts(state) { return state.accounts.filter(function (a) { return a.pot === 'monthly' && !(a.cur && a.cur !== 'SAR') && !a.archived; }); }
  /* رصيد الدفتر لكل حساب في آخر يوم من الشهر، وما هو في الطريق منه أو إليه، وتحويلات راتب لم تُنفَّذ */
  function closeBooks(state, ym) {
    var last = ym + '-' + String(E.daysInMonth(ym)).padStart(2, '0');
    var done = function (t) { return t.status === 'done' && ((t.doneDate || t.date || '') <= last || (t.reason === 'salary' && t.forMonth <= ym)); };
    var b = E.balances(Object.assign({}, state, { ops: state.ops.filter(function (o) { return !o.date || o.date <= last; }), transfers: state.transfers.filter(function (t) { return t.status !== 'done' || done(t); }) }));
    var ids = {}; state.accounts.forEach(function (a) { if (a.pot === 'monthly') ids[a.id] = 1; });
    var inC = 0, outC = 0, salary = [];
    state.transfers.forEach(function (t) {
      var open = (t.status === 'pending' || (t.status === 'done' && !done(t))) && !(t.date && t.date > last);
      if (!open) return;
      if (t.reason === 'salary') { if (t.status === 'pending' && t.forMonth <= ym && (ids[t.toAccountId] || ids[t.fromAccountId])) salary.push(t); return; }
      if (ids[t.toAccountId] && !ids[t.fromAccountId]) inC += C(t.amount);
      if (ids[t.fromAccountId] && !ids[t.toAccountId]) outC += C(t.amount);
    });
    /* إقفال متأخر: ما يشوفه في البنك الآن فيه حركات الشهر الجديد، فتُقارن به حركاتها، ويُرحَّل أثرها (carry) فلا يدخل في تحويل الشهري مرتين */
    var d0 = new Date(), today = d0.getFullYear() + '-' + String(d0.getMonth() + 1).padStart(2, '0') + '-' + String(d0.getDate()).padStart(2, '0'), at = b, carry = 0;
    if (today > last) at = E.balances(Object.assign({}, state, {
      ops: state.ops.filter(function (o) { return !o.date || o.date <= today; }),
      transfers: state.transfers.filter(function (t) { return t.status !== 'done' || done(t) || ((t.doneDate || t.date || '') <= today && !((t.reason === 'salary' || t.reason === 'tripSupport') && t.forMonth > ym)); })
    }));
    var rows = closeAccounts(state).map(function (a) { carry += (at[a.id] || 0) - (b[a.id] || 0); return { id: a.id, name: a.name, book: R(at[a.id] || 0) }; });
    var total = 0; Object.keys(ids).forEach(function (k) { total += at[k] || 0; });
    return { rows: rows, total: R(total), carry: R(carry), late: today > last, pendingIn: R(inC), pendingOut: R(outC), salaryPending: salary };
  }
  /* actualHoldings: رقم (مجموع) أو {معرّف الحساب: الموجود} */
  function closePreview(state, ym, actualHoldings, nextRate) {
    var N = E.daysInMonth(ym), last = ym + '-' + (N < 10 ? '0' : '') + N;
    var dn = E.dailyNumber(state, last);
    if (!dn.ok) return { ok: false, errors: ['لا رقم يومي لهذا الشهر'] };
    var p = ym.split('-').map(Number), ny = p[1] === 12 ? p[0] + 1 : p[0], nm = p[1] === 12 ? 1 : p[1] + 1;
    var nym = ny + '-' + (nm < 10 ? '0' : '') + nm, ndays = E.daysInMonth(nym);
    var bk = closeBooks(state, ym), by = actualHoldings && typeof actualHoldings === 'object' ? actualHoldings : null, diffs = [], actual = 0, diff = 0;
    if (by) bk.rows.forEach(function (r) { var d = C(by[r.id]) - C(r.book); actual += C(by[r.id]); diff += d; if (d) diffs.push({ id: r.id, c: d }); });
    else { actual = C(actualHoldings); diff = actual - C(bk.total); if (diff) diffs.push({ id: E.mainAccount(state, 'monthly'), c: diff }); }
    var sup = C(dn.tripSupport || 0);   /* دعم أيام الرحلة يخرج من الشهري إلى «السفر»، فلا يحتسب من الموجود للشهر القادم */
    var usable = actual - C(bk.carry) + C(bk.pendingIn) - C(bk.pendingOut);
    var need = C(nextRate) * ndays, monthlyTransfer = need - (usable - sup);
    return { ok: true, month: ym, carry: bk.carry, late: bk.late, nextMonth: nym, nextDays: ndays, expected: R(C(dn.remaining)), book: R(actual - diff), actual: R(actual), settlement: R(diff), diffs: diffs, pendingIn: bk.pendingIn, pendingOut: bk.pendingOut, salaryPending: bk.salaryPending, rows: bk.rows, nextCeiling: R(need), monthlyTransfer: R(Math.max(0, monthlyTransfer)), surplusExceeds: monthlyTransfer < 0, tripSupport: R(sup) };
  }
  function closeMonth(state, ym, actualHoldings, nextRate, salary) {
    if (closeOf(state, ym)) return { ok: false, errors: ['الشهر مُقفل سابقاً'] };
    var pv = closePreview(state, ym, actualHoldings, nextRate);
    if (!pv.ok) return pv;
    if (!(Number(nextRate) > 0)) return { ok: false, errors: ['اكتب اليومية للشهر القادم'] };
    if (pv.salaryPending.length) return { ok: false, errors: ['فيه تحويل راتب للشهري ما انضغط عليه «تم». نفّذه أولاً ثم أقفل.'] };
    var now = new Date().toISOString(), last = ym + '-' + String(E.daysInMonth(ym)).padStart(2, '0');
    var card = E.mainAccount(state, 'monthly');
    var setOps = [];
    pv.diffs.forEach(function (d) {
      var o = { id: E.newId('op'), kind: 'settlement', amount: R(Math.abs(d.c)), sign: d.c > 0 ? 1 : -1, date: last, accountId: d.id, note: 'تسوية إقفال ' + ym, createdAt: now, updatedAt: now, uploadedAt: '' };
      state.ops.push(o); setOps.push(o);
    });
    state.settings.dailyRates[pv.nextMonth] = Number(nextRate);
    // تحويلات الراتب
    var tr = [], mk = function (to, v, label, extra) { if (v > 0) { var t = Object.assign({ id: E.newId('tr'), amount: R(C(v)), fromAccountId: null, toAccountId: to, reason: 'salary', label: label, sourceOpId: null, status: 'pending', doneDate: null, date: last, forMonth: pv.nextMonth }, extra || {}); tr.push(t); state.transfers.push(t); } };
    if (C(pv.tripSupport) > 0 && card && E.mainAccount(state, 'annual')) {
      var st2 = { id: E.newId('tr'), amount: R(C(pv.tripSupport)), fromAccountId: card, toAccountId: E.mainAccount(state, 'annual'), reason: 'tripSupport', label: 'دعم أيام الرحلة إلى السفر', sourceOpId: null, status: 'pending', doneDate: null, date: last, forMonth: ym };
      tr.push(st2); state.transfers.push(st2);
    }
    var sal = C(salary || state.settings.salary || 0);
    var annual = C(state.settings.annualTransfer || 0), monthly = C(pv.monthlyTransfer);
    var shares = [], instTotal = 0;
    jars(state).forEach(function (i) { if (!i.complete && C(i.installment) > 0) { shares.push({ jarId: i.jar.id, amount: i.installment }); instTotal += C(i.installment); } });
    var rest = sal - annual - monthly - instTotal;
    mk(E.mainAccount(state, 'annual'), R(annual), 'السنوي');
    mk(card, R(monthly), 'الشهري');
    if (instTotal > 0) mk(E.mainAccount(state, 'jars'), R(instTotal), 'أقساط الحصالات', { jarShares: shares });
    var cap = C(state.settings.reserveCap || 0), resBal = targetBal(state);
    var toRes = rest, toFut = 0;
    if (cap > 0 && rest > 0) { var room = Math.max(0, cap - resBal); if (rest > room) { toRes = room; toFut = rest - room; } }
    // الدين (وعاء السلف): بعد اكتمال الاحتياط يُكمَّل إلى سقفه؛ ويُحسب تحويل الراتب المنتظر إليه حتى لا يُشحن مرتين
    var toLoan = 0, lcap = C(state.settings.loanCap || 0), lacc = E.mainAccount(state, 'loans');
    if (lcap > 0 && toFut > 0 && lacc) {
      var have = E.potBalance(state, 'loans');
      state.transfers.forEach(function (t) { if (t.status === 'pending' && t.reason === 'salary' && t.toAccountId === lacc) have += C(t.amount); });
      toLoan = Math.min(toFut, Math.max(0, lcap - have)); toFut -= toLoan;
    }
    if (rest > 0) { mk(E.mainAccount(state, 'reserve'), R(toRes), 'الاحتياط'); mk(lacc, R(toLoan), 'الدين (السلف)'); if (toFut > 0 && E.mainAccount(state, 'future')) mk(E.mainAccount(state, 'future'), R(toFut), 'المستقبل (فائض الاحتياط)'); }
    var rec = { id: E.newId('close'), month: ym, expectedRemaining: pv.expected, book: pv.book, actualHoldings: pv.actual, settlement: pv.settlement, dailyRate: Number(nextRate), nextMonthDays: pv.nextDays, monthlyTransfer: pv.monthlyTransfer, closedAt: now, salary: R(sal), shortfall: rest < 0 ? R(-rest) : 0 };
    state.closes.push(rec);
    rec.seal = E.makeSeal(state, 'm' + ym, last, closeAccounts(state).map(function (a) { return a.id; }), false, now);
    return { ok: true, record: rec, transfers: tr, preview: pv, ops: setOps };
  }


  /* ---------- I: حسابات بعملة (بطاقة العملات، الميثاق 4) ----------
     حساب بعملة: a.cur (USD, EUR, GBP…) وa.openFx (الوحدات الافتتاحية) وa.opening (تكلفتها بالريال).
     الشحن تحويل من الاحتياط (ريال) إلى الحساب ومعه fx (الوحدات الواصلة). والشراء مصروف معه fx وamount بالريال بمتوسط التكلفة.
     المتوسط المتحرك = تكلفة المتبقي ÷ وحداته؛ وتكلفة كل شراء هي مبلغه المخزَّن، فلا يتغير شيء بتعديل لاحق. */
  function fxCur(state, accId) { var a = E.account(state, accId); return a && a.cur && a.cur !== 'SAR' ? a.cur : ''; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function fxState(state, accId) {
    var a = E.account(state, accId); if (!a) return { units: 0, cost: 0, avg: 0 };
    var units = Number(a.openFx) || 0, cost = Number(a.opening) || 0;
    (state.ops || []).forEach(function (o) {
      if (o.voided || !(o.fx > 0)) return;
      if (o.kind === 'transfer') { if (o.toAccountId === accId) { units += o.fx; cost += o.amount; } else if (o.fromAccountId === accId) { units -= o.fx; cost -= o.amount; } }
      else if (o.kind === 'expense' && o.accountId === accId && !o.documentOnly) { units -= o.fx; cost -= o.amount; }
      else if (o.kind === 'refund' && o.accountId === accId) { units += o.fx; cost += o.amount; }
    });
    units = Math.round(units * 10000) / 10000;
    return { units: units, cost: r2(cost), avg: units > 0.00005 ? cost / units : 0 };
  }
  /* الريال المقابل لعدد من وحدات الحساب بمتوسطه (إن أُخذت كل الوحدات فبكل التكلفة المتبقية) */
  function fxToSar(state, accId, fx) {
    var st = fxState(state, accId);
    return Math.abs(fx - st.units) < 0.00005 ? r2(st.cost) : r2(fx * st.avg);
  }
  function fxCheck(state, input) {
    var errs = [], k = input.kind, acc = input.accountId, f = input.fromAccountId, t = input.toAccountId;
    var cA = acc && fxCur(state, acc), cF = f && fxCur(state, f), cT = t && fxCur(state, t);
    if (k === 'transfer') {
      if (!cF && !cT) { if (input.fx > 0) errs.push('الوحدات بعملة لا تُدخل إلا لتحويل يمس حساباً بعملة'); return errs; }
      if (cF && cT) return ['التحويل بين حسابين بعملة غير مدعوم هنا'];
      if (!(input.fx > 0)) return ['التحويل من حساب بعملة وإليه يتم من شاشة «شحن عملة» بإدخال المبلغ بعملته'];
      if (cF && input.fx > fxState(state, f).units + 0.00005) errs.push('رصيد الحساب بعملته غير كافٍ: المتاح ' + fxState(state, f).units);
      return errs;
    }
    if (k === 'expense' || k === 'refund') {
      if (cA && !input.documentOnly) {
        if (!(input.fx > 0)) errs.push('هذا حساب بعملة: أدخل المبلغ بعملته');
        else if (k === 'expense' && input.fx > fxState(state, acc).units + 0.00005) errs.push('رصيد الحساب غير كافٍ: المتاح ' + fxState(state, acc).units + ' ' + cA);
      } else if (input.fx > 0 && !cA) errs.push('الوحدات بعملة لا تُدخل إلا لحساب بعملة');
      return errs;
    }
    if (cA || cF || cT) errs.push('هذا الحساب بعملة: لا يستقبل إلا الشحن ويُصرف منه بالشراء');
    return errs;
  }
  var baseCreate = E.create;
  E.create = function (state, input) {
    if (input && state && state.accounts && state.accounts.some(function (a) { return a.cur && a.cur !== 'SAR'; })) {
      if (input.kind === 'refund') {
        var orig = E.op(state, input.originalOpId), accR = input.accountId || (orig && orig.accountId);
        if (orig && orig.fx > 0 && accR === orig.accountId && fxCur(state, accR)) { input = Object.assign({}, input, { accountId: accR, fx: r2(orig.fx * Number(input.amount) / orig.amount), cur: orig.cur }); if (Math.abs(Number(input.amount) - orig.amount) < 0.005) input.fx = orig.fx; }
      }
      var errs = fxCheck(state, input); if (errs.length) return { ok: false, errors: errs };
      if (input.fx > 0 && !input.cur) { var ac = fxCur(state, input.accountId || input.toAccountId || input.fromAccountId); if (ac) input = Object.assign({}, input, { cur: ac }); }
    }
    return baseCreate.call(E, state, input);
  };
  var baseEdit = E.editOp;
  E.editOp = function (state, id, patch, now) {
    var o = E.op(state, id);
    if (o && o.fx > 0 && patch && ('amount' in patch || 'accountId' in patch) && (Number(patch.amount) !== o.amount || (patch.accountId && patch.accountId !== o.accountId))) return { ok: false, errors: ['عملية بعملة: لتغيير المبلغ أو الحساب ألغِها وأعد إدخالها'] };
    return baseEdit.apply(E, arguments);
  };
  /* رصيد الاحتياط المحسوب في هدفه: دون حسابات المتاجر (noTarget) لأنها لا تعود نقداً */
  function targetBal(state) {
    var b = E.balances(state), t = E.potBalance(state, 'reserve');
    (state.accounts || []).forEach(function (a) { if (a.noTarget && a.pot === 'reserve' && !a.archived) t -= (b[a.id] || 0); });
    return t;
  }

  Object.assign(E, { fxCur: fxCur, fxState: fxState, fxToSar: fxToSar, targetBal: targetBal, potGap: potGap, jarPurge: jarPurge, trPurge: trPurge, jarBalance: jarBalance, jarContrib: jarContrib, jarDrawn: jarDrawn, jarClose: jarClose, jarFinish: jarFinish, purchaseFromProjectJar: purchaseFromProjectJar, jarInfo: jarInfo, jars: jars, jarDeposit: jarDeposit, jarCreate: jarCreate, jarCancel: jarCancel, purchaseFromJar: purchaseFromJar, closeOf: closeOf, closeAccounts: closeAccounts, closeBooks: closeBooks, closePreview: closePreview, closeMonth: closeMonth, audit: audit });
  return E;
});

/* ---- تثبيت الفترة المجرودة (الميثاق 6): رصيد يوم الجرد لا يتغير بما يُسجَّل بعده، والفرق يُقابَل بتسوية ---- */
(function () {
  'use strict';
  var E = typeof module === 'object' && module.exports ? require('./engine.js') : self.Engine;
  var C = E.cents, R = E.riyal;
  var day = function (iso) { var d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function seals(state) {
    var out = [];
    (state.closes || []).forEach(function (c) { if (c.seal) out.push(c.seal); });
    var y = (state.settings || {}).yearInv || {}; Object.keys(y).forEach(function (k) { if (y[k].seal) out.push(y[k].seal); });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  /* رصيد الحسابات يوم الجرد: العمليات حتى تاريخه، والتحويلات المنفَّذة حتى تاريخه (أو راتب شهره المنفَّذ متأخراً)، دون ما استُثني */
  function bookAt(state, s) {
    var ym = s.date.slice(0, 7);
    /* مال الشهر الجديد (راتبه ودعم أيام رحلة الشهر) ليس من رصيد الجرد ولو نُفِّذ يوم الجرد، وتعويض عملية استُثنيت يتبعها */
    var outside = function (t) { return (t.reason === 'salary' && t.forMonth > ym) || (t.reason === 'tripSupport' && t.forMonth === ym) || (t.sourceOpId && s.ex.indexOf(t.sourceOpId) >= 0); };
    var inc = s.inc || [];   /* ما أكّد أنه صار قبل العدّ وتاريخه بعد يوم الإقفال */
    /* ما دخل في العدّ يبقى داخلاً مهما عُدِّل تاريخه. يسري على الجرد الذي له acc2، و«not» ما كان مسجلاً وقت العدّ ولم يدخل فيه */
    var counted = function (o) { return !!s.acc2 && !o.reseal && !(o.createdAt >= s.at) && s.not.indexOf(o.id) < 0; };
    var countedTr = function (t) { return !!s.acc2 && s.done.indexOf(t.id) >= 0 && s.not.indexOf(t.id) < 0; };
    return E.balances(Object.assign({}, state, {
      /* تسوية الرصيد اليدوية المسجلة بعد العدّ قيدٌ على ما بعده، ولو حملت تاريخ يوم الجرد */
      ops: state.ops.filter(function (o) { return (!o.date || o.date <= s.date || inc.indexOf(o.id) >= 0 || counted(o)) && s.ex.indexOf(o.id) < 0 && !(o.manual && !(o.createdAt < s.at)); }),
      transfers: state.transfers.filter(function (t) { return t.status !== 'done' || (!outside(t) && s.ex.indexOf(t.id) < 0 && ((t.doneDate || t.date || '') <= s.date || s.late.indexOf(t.id) >= 0 || inc.indexOf(t.id) >= 0 || countedTr(t))); })
    }));
  }
  function makeSeal(state, key, date, ids, inv, at) {
    var ym = date.slice(0, 7), s = { key: key, date: date, at: at || new Date().toISOString(), inv: !!inv, late: [], done: [], ex: [], seen: [], acc: {} };
    state.transfers.forEach(function (t) {
      if (t.status !== 'done') return;
      s.done.push(t.id);
      if (t.reason === 'salary' && t.forMonth <= ym && (t.doneDate || '') > date) s.late.push(t.id);
    });
    var b = bookAt(state, s); ids.forEach(function (id) { s.acc[id] = b[id] || 0; });
    upgradeSeal(state, s);
    return s;
  }
  /* acc2 هو الرصيد المثبَّت بقاعدة «ما دخل في العدّ». acc يبقى كما هو للرجوع لإصدار أقدم. الترقية لا تغيّر أي رصيد */
  function upgradeSeal(state, s) {
    if (s.acc2) return false;
    var count = day(s.at), b1 = bookAt(state, s);
    /* الجرد السنوي يقارن برصيد كل المسجَّل، وإقفال الشهر بما تاريخه حتى يوم العدّ */
    s.not = s.inv ? [] : state.ops.filter(function (o) { return !(o.createdAt >= s.at) && o.date > count; })
      .concat(state.transfers.filter(function (t) { return t.status === 'done' && (t.doneDate || t.date || '') > count; })).map(function (x) { return x.id; });
    s.acc2 = {};
    var b2 = bookAt(state, s);
    Object.keys(s.acc).forEach(function (id) { s.acc2[id] = s.acc[id] + (b2[id] || 0) - (b1[id] || 0); });
    return true;
  }
  function upgradeSeals(state) { return seals(state).filter(function (s) { return upgradeSeal(state, s); }).length; }
  /* حركة سُجلت بعد العدّ وقد تكون صارت قبله: لا يُعرف من تاريخها، فتُسأل. العدّ قد يكون يوم الإقفال أو بعده */
  function sealQuestions(state) {
    var out = [];
    seals(state).forEach(function (s) {
      var count = day(s.at), ym = s.date.slice(0, 7);
      var mine = function (a) { return a && a in s.acc; };
      var open = function (id) { return s.seen.indexOf(id) < 0 && s.ex.indexOf(id) < 0; };
      state.ops.forEach(function (o) {
        if (o.voided || o.documentOnly || o.reseal || o.kind === 'settlement' || !(o.createdAt > s.at) || !open(o.id)) return;
        if (!o.date || o.date < s.date || o.date > count || (o.date === s.date && count > s.date)) return;
        if (o.kind === 'expense' && o.onCredit) return;
        if (mine(o.accountId) || mine(o.fromAccountId) || mine(o.toAccountId)) out.push({ seal: s, id: o.id, amount: o.amount });
      });
      /* تحويل كان مستحقاً وقت العدّ وانضغط «تم» بعده: قد يكون نُفِّذ في البنك قبله */
      state.transfers.forEach(function (t) {
        if (t.status !== 'done' || s.done.indexOf(t.id) >= 0 || s.late.indexOf(t.id) >= 0 || !open(t.id)) return;
        if ((t.date || t.doneDate || '') > count || (t.doneDate || '') < s.date) return;
        if ((t.reason === 'salary' && t.forMonth > ym) || (t.reason === 'tripSupport' && t.forMonth === ym) || (t.sourceOpId && s.ex.indexOf(t.sourceOpId) >= 0)) return;
        if (mine(t.fromAccountId) || mine(t.toAccountId)) out.push({ seal: s, id: t.id, amount: t.amount, transfer: true, label: t.label || '' });
      });
    });
    /* التحويل الواحد يُسأل عنه مرة: من أحدث عدّ؛ فإن كان بعده فهو بعد كل ما قبله، ولا يُسأل عن الأقدم إلا إن كان قبل الأحدث */
    var last = {};
    return out.sort(function (a, b) { return a.seal.date < b.seal.date ? 1 : a.seal.date > b.seal.date ? -1 : 0; }).filter(function (q) {
      if (!q.transfer) return true;
      var h = last[q.id]; if (!h) { last[q.id] = q; q.older = []; return true; }
      h.older.push(q.seal); return false;
    });
  }
  function sealAnswer(q, before) {
    q.seal.seen.push(q.id);
    if (before) { (q.seal.inc = q.seal.inc || []).push(q.id); return; }
    q.seal.ex.push(q.id);
    (q.older || []).forEach(function (s) { s.seen.push(q.id); s.ex.push(q.id); });
  }
  /* يعيد العمليات التي تغيّرت (تسويات التعديل) */
  function reseal(state) {
    var changed = [], keys = {}, now = new Date().toISOString();
    var touch = function (o) { o.updatedAt = now; o.uploadedAt = ''; if (changed.indexOf(o) < 0) changed.push(o); };
    var list = seals(state); list.forEach(function (s) { keys[s.key] = 1; });
    state.ops.forEach(function (o) { if (o.reseal && !keys[o.reseal] && !o.voided) { o.voided = true; o.voidedAt = now; touch(o); } });
    list.forEach(function (s) {
      var b = bookAt(state, s);
      Object.keys(s.acc).forEach(function (acc) {
        var diff = (s.acc2 || s.acc)[acc] - (b[acc] || 0); if (!diff) return;
        var id = 'adj_' + s.key + '_' + acc, o = E.op(state, id);
        var net = diff + (o && !o.voided ? o.sign * C(o.amount) : 0);
        if (!o) { o = { id: id, kind: 'settlement', reseal: s.key, date: s.date, accountId: acc, note: 'تعديل التسوية: حركة سُجلت بعد الجرد', createdAt: now }; if (s.inv) o.inv = true; state.ops.push(o); }
        o.sign = net < 0 ? -1 : 1; o.amount = R(Math.abs(net)); o.voided = !net; if (!net) o.voidedAt = now; else delete o.voidedAt;
        touch(o);
      });
    });
    return changed;
  }
  Object.assign(E, { seals: seals, bookAt: bookAt, makeSeal: makeSeal, upgradeSeals: upgradeSeals, sealQuestions: sealQuestions, sealAnswer: sealAnswer, reseal: reseal });
})();
