/* محرك الحساب: دوال نقية بلا واجهة ولا تخزين. كل المبالغ تُحسب بالهللات داخلياً. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var cents = function (v) { return Math.round(Number(v || 0) * 100); };
  var riyal = function (c) { return c / 100; };

  /* ---------- تواريخ (نصوص YYYY-MM-DD، بلا مناطق زمنية) ---------- */
  var isDate = function (s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)); };
  var monthOf = function (d) { return d.slice(0, 7); };
  var yearOf = function (d) { return Number(d.slice(0, 4)); };
  var dayOf = function (d) { return Number(d.slice(8, 10)); };
  var daysInMonth = function (ym) { var p = ym.split('-').map(Number); return new Date(Date.UTC(p[0], p[1], 0)).getUTCDate(); };

  /* ---------- أرقام تعريف ---------- */
  var seq = 0;
  function newId(prefix) {
    var rnd = '';
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var a = new Uint32Array(2); crypto.getRandomValues(a); rnd = a[0].toString(36) + a[1].toString(36);
    } else rnd = Math.random().toString(36).slice(2, 10);
    seq = (seq + 1) % 1296;
    return prefix + '_' + Date.now().toString(36) + seq.toString(36) + rnd.slice(0, 5);
  }

  /* ---------- قراءة الحالة ---------- */
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function item(state, id) { return byId(state.items, id); }
  function account(state, id) { return byId(state.accounts, id); }
  function op(state, id) { return byId(state.ops, id); }
  function active(state) { return state.ops.filter(function (o) { return !o.voided; }); }
  function potOfAccount(state, id) { var a = account(state, id); return a ? a.pot : null; }
  function mainAccount(state, pot) { return (state.settings.mainAccount || {})[pot] || null; }

  /* الوعاء الذي يتحمل كلفة العملية: البند يحدد، و«استثنائي» أو «خارج الميزانية» يذهبان للاحتياط */
  function burdenPot(state, o) {
    if (o.kind !== 'expense' && o.kind !== 'refund') return null;
    var it = item(state, o.itemId);
    if (!it) return null;
    if (o.isExceptional) return 'reserve';
    if (it.pot === 'offBudget') return 'reserve';
    if (o.fileId && o.tripCharge) { var tv = travelItem(state); if (tv && tv.pot === 'annual') return 'annual'; }
    /* 2026 وما قبله (الميثاق 2.6): ما دُفع من الشهري بلا تعويض يبقى على الشهري ولو كان بنده سنوياً */
    if (o.paidMonthly && it.pot === 'annual' && o.date && o.date < '2027-01-01') return 'monthly';
    return it.pot;
  }
  function fileOf(state, id) { return id ? byId(state.files || [], id) : null; }
  /* ---------- الرحلات (F1a): ملف kind:'trip' فيه name وstart وend (اختياري).
     أيام الرحلة هي الأيام بين المغادرة والوصول دون الطرفين؛ إن لم يُحدَّد الوصول فكل يوم بعد المغادرة. ---------- */
  function trips(state) { return (state.files || []).filter(function (f) { return f.kind === 'trip' && f.start; }); }
  function isTravelDay(state, d) {
    return trips(state).some(function (f) { return d >= f.start && (!f.end || d <= f.end); });
  }
  /* بند «السفر» السنوي: وعاء ميزانية الرحلات */
  function travelItem(state) {
    return (state.items || []).filter(function (i) { return !i.archived && (i.key === 'travel' || i.name === 'السفر'); })[0] || null;
  }
  /* البند الذي تُحسب عليه ميزانية العملية: «السفر» إن حُمّلت على ميزانية الرحلة، وإلا بندها */
  function chargeItemId(state, o) {
    if (o.fileId && o.tripCharge && !o.isExceptional && (o.kind === 'expense' || o.kind === 'refund')) { var ti = travelItem(state); if (ti) return ti.id; }
    return o.itemId;
  }
  function travelDaysTo(state, ym, upTo) {
    var ts = trips(state); if (!ts.length) return 0;
    var N = daysInMonth(ym), n = 0;
    for (var i = 1; i <= N; i++) {
      var d = ym + '-' + (i < 10 ? '0' : '') + i; if (d > upTo) break;
      if (isTravelDay(state, d)) n++;
    }
    return n;
  }
  function insideTrip(state, o) {
    var f = fileOf(state, o.fileId);
    return !!(f && f.kind === 'trip');
  }

  /* ---------- التحقق ---------- */
  function validate(state, input) {
    var e = [];
    var k = input.kind;
    var KINDS = ['expense', 'refund', 'income', 'transfer', 'loan', 'loanRepayment', 'debt', 'debtPayment', 'debtForgive'];
    if (KINDS.indexOf(k) < 0) { e.push('نوع عملية غير معروف'); return e; }
    if (input.fileId && !fileOf(state, input.fileId)) e.push('الرحلة غير موجودة');
    if (input.tripCharge && !input.fileId) e.push('التحميل على السفر يحتاج رحلة');
    if (input.tripCharge && !travelItem(state)) e.push('بند «السفر» غير موجود');
    if (!(cents(input.amount) > 0)) e.push('المبلغ يجب أن يكون أكبر من صفر');
    if (!isDate(input.date)) e.push('التاريخ غير صحيح');
    if (state.settings.systemStart && isDate(input.date) && input.date < state.settings.systemStart && !input.allowBeforeStart)
      e.push('التاريخ قبل بداية النظام');
    if (k === 'expense') {
      if (!item(state, input.itemId)) e.push('البند مطلوب');
    }
    if (k === 'expense') {
      if (input.onCredit && input.documentOnly) e.push('لا يجتمع «لم أدفع» مع «توثيق فقط»');
      if (input.onCredit && !input.personId) e.push('اختر من أخذت منه (المورّد) عند «لم أدفع حسابه»');
      if (!input.onCredit && !input.documentOnly && !account(state, input.accountId)) e.push('اختر حساب الدفع');
    }
    if (k === 'refund') {
      var orig = op(state, input.originalOpId);
      if (!orig || orig.kind !== 'expense' || orig.voided) e.push('اختر المصروف الأصلي');
      else {
        if (orig.onCredit) e.push('لا يُسجَّل مرتجع على مصروف لم يُدفع بعد');
        if (cents(input.amount) > refundable(state, orig)) e.push('المرتجع أكبر من المتبقي من المصروف');
        if (!orig.documentOnly && !account(state, input.accountId || orig.accountId)) e.push('اختر حساب الاسترداد');
      }
    }
    if (k === 'income' || k === 'loan' || k === 'loanRepayment') {
      if (!account(state, input.accountId)) e.push('اختر الحساب');
    }
    if (k === 'loan' || k === 'loanRepayment') {
      if (!input.personId) e.push('اختر الشخص');
    }
    if (k === 'loanRepayment') {
      if (cents(input.amount) > loanOutstanding(state, input.personId)) e.push('السداد أكبر من القائم على الشخص');
    }
    if (k === 'transfer') {
      if (!account(state, input.fromAccountId) || !account(state, input.toAccountId)) e.push('اختر الحسابين');
      else if (input.fromAccountId === input.toAccountId) e.push('الحسابان متطابقان');
    }
    if (k === 'debt') {
      if (!input.personId) e.push('اختر الشخص أو الجهة');
      if (input.debtKind !== 'goods' && !account(state, input.accountId)) e.push('اختر حساب الاستلام');
    }
    if (k === 'debtPayment' || k === 'debtForgive') {
      var d = op(state, input.originalOpId);
      if (!d || d.kind !== 'debt' || d.voided) e.push('اختر الدين');
      else {
        if (cents(input.amount) > debtOutstanding(state, d)) e.push('المبلغ أكبر من المتبقي من الدين');
        if (k === 'debtPayment' && !account(state, input.accountId)) e.push('اختر حساب السداد');
      }
    }
    return e;
  }

  /* ---------- التحويلات المعلّقة ---------- */
  function pendingFor(state, o) {
    var out = [];
    if (o.voided || o.documentOnly) return out;
    var mk = function (from, to, reason, amt, extra) {
      out.push(Object.assign({ id: newId('tr'), amount: amt == null ? o.amount : amt, fromAccountId: from, toAccountId: to, reason: reason, sourceOpId: o.id, status: 'pending', doneDate: null, date: o.date }, extra || {}));
    };
    if (o.kind === 'expense' && !o.onCredit) {
      var B = burdenPot(state, o), P = potOfAccount(state, o.accountId), dest = o.fx > 0 ? mainAccount(state, P) : o.accountId;
      if (B && P && B !== P && mainAccount(state, B)) {
        /* مصروف محمَّل على ميزانية السفر: ما يتجاوز المتبقي فيها يؤخذ من الاحتياط */
        var cover = 0;
        if (o.tripCharge && B === 'annual' && mainAccount(state, 'reserve') && P !== 'reserve') {
          var ti = travelItem(state), rest = Object.assign({}, state, { ops: state.ops.filter(function (x) { return x.id !== o.id; }) });
          var ar = ti && annualRemaining(rest, ti.id, yearOf(o.date));
          if (ar && ar.budget) cover = Math.min(cents(o.amount), Math.max(0, cents(o.amount) - Math.max(0, cents(ar.remaining))));
        }
        if (cover > 0) {
          if (cover < cents(o.amount)) mk(mainAccount(state, B), dest, 'reimburse', riyal(cents(o.amount) - cover));
          mk(mainAccount(state, 'reserve'), dest, 'reimburse', riyal(cover), { cover: true, label: 'تجاوز ميزانية السفر' });
        } else mk(mainAccount(state, B), dest, 'reimburse');
      }
    }
    if (o.kind === 'refund') {
      var orig = op(state, o.originalOpId);
      var L = o.accountId || (orig && orig.accountId);
      var B2 = burdenPot(state, o), P2 = potOfAccount(state, L);
      if (B2 && P2 && B2 !== P2 && mainAccount(state, B2)) mk(o.fx > 0 ? mainAccount(state, P2) : L, mainAccount(state, B2), 'refundLanding');
    }
    if (o.kind === 'debtPayment') {
      var d = op(state, o.originalOpId);
      var R = d && d.reservePot, P3 = potOfAccount(state, o.accountId);
      if (R && P3 && R !== P3 && mainAccount(state, R)) mk(mainAccount(state, R), o.accountId, 'reimburse');
    }
    return out;
  }

  /* ---------- إنشاء عملية (يرجع ما يجب إضافته، ولا يعدّل الحالة) ---------- */
  function create(state, input) {
    var errors = validate(state, input);
    if (errors.length) return { ok: false, errors: errors };
    var o = Object.assign({}, input);
    o.id = o.id || newId('op');
    o.amount = riyal(cents(o.amount));
    o.createdAt = o.createdAt || new Date().toISOString();
    o.updatedAt = o.createdAt;
    o.uploadedAt = '';
    if (o.kind === 'refund') {
      var orig = op(state, o.originalOpId);
      o.itemId = orig.itemId; o.isExceptional = orig.isExceptional; o.documentOnly = !!orig.documentOnly;
      if (orig.fileId) o.fileId = orig.fileId;
      if (orig.tripCharge) o.tripCharge = true;
      if (orig.carId) o.carId = orig.carId;
      o.accountId = o.accountId || orig.accountId;
    }
    var ops = [o], extra = [];
    if (o.kind === 'expense' && o.onCredit) {
      var it = item(state, o.itemId);
      var pot = burdenPot(state, o);
      var debt = {
        id: newId('op'), kind: 'debt', debtKind: 'goods', date: o.date, amount: o.amount, personId: o.personId,
        expenseOpId: o.id, itemId: o.itemId, reservePot: pot, dueDate: input.dueDate || '', reminderDate: input.reminderDate || '',
        note: o.note || '', createdAt: o.createdAt, updatedAt: o.createdAt, uploadedAt: ''
      };
      ops.push(debt);
    }
    if (o.kind === 'debt' && o.debtKind !== 'goods') {
      o.debtKind = 'cash'; o.reservePot = potOfAccount(state, o.accountId);
    }
    var temp = { ops: state.ops.concat(ops), items: state.items, accounts: state.accounts, settings: state.settings, files: state.files, transfers: state.transfers };
    ops.forEach(function (x) { extra = extra.concat(pendingFor(temp, x)); });
    return { ok: true, ops: ops, transfers: extra };
  }
  function commit(state, result) {
    result.ops.forEach(function (o) { state.ops.push(o); });
    result.transfers.forEach(function (t) { state.transfers.push(t); });
    return state;
  }


  /* ---------- صرف السيارة: العملية هي المصدر الوحيد (K20) ----------
     op.visit = {maint:[{id,name}], used:[{partId,name,qty}], faultId}؛ op.stock = سطورها قطع للمخزن (لكل سطر pid)؛
     op.extraOf = شحن أو جمارك على عملية شراء. ما لا مال فيه (ضمان، قطعة من المخزن) قيد في car.visits. */
  var carsOf = function (state) { return (state.settings && state.settings.cars) || []; };
  var liveCarOps = function (state, carId) { return state.ops.filter(function (o) { return !o.voided && o.kind === 'expense' && o.carId === carId; }); };
  function carVisits(state, car, exceptId) {
    var l = liveCarOps(state, car.id).filter(function (o) { return o.visit && o.id !== exceptId; }).map(function (o) {
      return { id: o.id, opId: o.id, date: o.date, odo: o.odo || 0, amount: o.amount, shop: o.supplier || '', maint: o.visit.maint || [], used: o.visit.used || [], faultId: o.visit.faultId || '' };
    });
    return l.concat((car.visits || []).filter(function (v) { return !v.opId && v.id !== exceptId; }).map(function (v) {
      return { id: v.id, opId: null, date: v.date, odo: v.odo || 0, amount: 0, shop: v.shop || '', maint: v.maint || [], used: v.used || [], faultId: v.faultId || '' };
    }));
  }
  function refundsOf(state, id) { return state.ops.filter(function (x) { return !x.voided && x.kind === 'refund' && x.originalOpId === id; }); }
  /* القطع: «عندي من قبل» من بطاقة السيارة، والمشتراة من سطور العمليات القائمة (الواصلة، ناقص المرتجع) */
  function carParts(state, car, exceptId) {
    var parts = (car.parts || []).filter(function (p) { return !p.opId; }).map(function (p) { return Object.assign({}, p, { opId: null }); });
    liveCarOps(state, car.id).filter(function (o) { return o.stock; }).forEach(function (o) {
      var back = {};
      refundsOf(state, o.id).forEach(function (r) { (r.ret || []).forEach(function (x) { back[x.partId] = (back[x.partId] || 0) + x.qty; }); });
      (o.details || []).forEach(function (d, i) {
        if (!d.pid) return;
        var it = o.order && (o.order.items || [])[i], coming = !!o.order && !(it && it.s === 'a');
        var q = coming ? 0 : Math.max(0, (d.qty || 1) - (back[d.pid] || 0));
        parts.push({ id: d.pid, name: d.desc || 'قطعة', qty: q, bought: d.qty || 1, coming: coming, price: d.price || 0, local: d.local || 0, date: o.date, opId: o.id });
      });
    });
    var used = {};
    carVisits(state, car, exceptId).forEach(function (v) { v.used.forEach(function (u) { used[u.partId] = (used[u.partId] || 0) + u.qty; }); });
    parts.forEach(function (p) { p.used = used[p.id] || 0; p.avail = Math.round((p.qty - p.used) * 100) / 100; });
    return parts;
  }
  function partsInUse(state, o) {
    if (!o.stock) return false;
    return carsOf(state).some(function (c) { return c.id === o.carId && carParts(state, c).some(function (p) { return p.opId === o.id && p.used > 0; }); });
  }
  function usedShort(state, o) {
    var bad = '';
    ((o.visit && o.visit.used) || []).forEach(function (u) {
      carsOf(state).forEach(function (c) {
        if (c.id !== o.carId) return;
        var p = carParts(state, c, o.id).filter(function (x) { return x.id === u.partId; })[0];
        if (!p || p.avail < u.qty) bad = u.name;
      });
    });
    return bad;
  }
  /* موعد الصيانة = الأساس والقراءات اليدوية وكل ما ربط به من عمليات قائمة وقيود */
  function carRecompute(state) {
    var dirty = false;
    carsOf(state).forEach(function (c) {
      var vs = carVisits(state, c);
      (c.maint || []).forEach(function (m) {
        var before = JSON.stringify([m.lastOdo, m.lastDate, m.log, m.base]);
        if (!m.base) m.base = { odo: m.lastOdo || 0, date: m.lastDate || '' };
        var log = (m.log || []).filter(function (l) { return !l.op && !l.rec; });
        vs.forEach(function (v) {
          if (!v.maint.some(function (x) { return x.id === m.id; }) || !(v.odo > 0)) return;
          var e = { date: v.date, odo: v.odo }; if (v.opId) { e.op = v.opId; e.amount = v.amount; } else e.rec = v.id;
          log.push(e);
        });
        var top = m.base;
        log.forEach(function (l) { if (l.odo >= (top.odo || 0)) top = l; });
        if (log.length || m.log) m.log = log;
        m.lastOdo = top.odo; if (top.date) m.lastDate = top.date;
        if (JSON.stringify([m.lastOdo, m.lastDate, m.log, m.base]) !== before) dirty = true;
      });
    });
    return dirty;
  }
  /* ترحيل ما قبل K20: الزيارات والقطع والشحن و«تم» تنتقل إلى العمليات نفسها */
  function carMigrate(state) {
    var changed = {}, touch = function (o) { changed[o.id] = o; }, dirty = false;
    carsOf(state).forEach(function (c) {
      (c.maint || []).forEach(function (m) {
        if (m.base) return;
        var mine = state.ops.filter(function (o) { return o.maintId === m.id; }), prev = null, manual = [];
        (c.visits || []).forEach(function (v) { (v.maint || []).forEach(function (x) { if (x.id === m.id && x.prevOdo != null && (!prev || x.prevOdo < prev.odo)) prev = { odo: x.prevOdo, date: x.prevDate || '' }; }); });
        manual = (m.log || []).filter(function (l) { return !l.visitId && !mine.some(function (o) { return o.date === l.date && o.odo === l.odo; }); });
        var linked = mine.length || (c.visits || []).some(function (v) { return (v.maint || []).some(function (x) { return x.id === m.id; }); });
        var base = null;
        if (!linked) base = { odo: m.lastOdo || 0, date: m.lastDate || '' };
        else { manual.forEach(function (l) { if (!base || l.odo > base.odo) base = { odo: l.odo, date: l.date }; }); base = base || prev || { odo: m.lastOdo || 0, date: m.lastDate || '' }; }
        m.base = base; if (m.log) m.log = manual; dirty = true;
      });
      c.visits = (c.visits || []).filter(function (v) {
        var o = v.opId && op(state, v.opId); if (!o) return true;
        o.visit = { maint: (v.maint || []).map(function (x) { return { id: x.id, name: x.name }; }), used: v.used || [], faultId: v.faultId || '' }; delete o.maintId;
        if (v.odo && !o.odo) o.odo = v.odo; o.carId = o.carId || c.id; touch(o); dirty = true; return false;
      });
      var done = {};
      c.parts = (c.parts || []).filter(function (p) {
        var o = p.opId && op(state, p.opId); if (!o) return true;
        var list = o.details || (o.details = []), n = done[o.id] || 0;
        if (!list[n]) list[n] = { desc: p.name, qty: p.qty, price: p.price || 0, ktype: 'part' };
        list[n].pid = p.id; if (p.local) list[n].local = p.local; done[o.id] = n + 1;
        o.stock = true; o.carId = o.carId || c.id; touch(o); dirty = true; return false;
      });
      (c.extras || []).forEach(function (x) { var o = op(state, x.opId); if (o) { o.extraOf = x.buyOpId; o.extraKind = x.kind; o.carId = o.carId || c.id; touch(o); dirty = true; } });
      if (c.extras) delete c.extras;
    });
    state.ops.forEach(function (o) {
      if (o.maintId && !o.visit) {
        var name = ''; carsOf(state).forEach(function (c) { (c.maint || []).forEach(function (m) { if (m.id === o.maintId) name = m.name; }); });
        o.visit = { maint: [{ id: o.maintId, name: name }], used: [], faultId: '' }; delete o.maintId; touch(o); dirty = true;
      }
      if (o.kind === 'refund' && !o.carId) { var g = op(state, o.originalOpId); if (g && g.carId) { o.carId = g.carId; touch(o); dirty = true; } }
    });
    if (carRecompute(state)) dirty = true;
    var list = Object.keys(changed).map(function (k) { var o = changed[k]; o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; return o; });
    return { ops: list, dirty: dirty };
  }

  /* ---------- إلغاء عملية (أرشفة لا حذف) ---------- */
  /* العمليات التابعة (الميثاق 8): ربط تكلفة بعمليتها الأصلية. مستوى واحد، والبند نفسه، ولا يمس مبلغاً ولا حساباً */
  function childrenOf(state, id) { return active(state).filter(function (x) { return x.childOf === id; }); }
  function stampLink(o) { o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; }
  function linkOp(state, childId, parentId) {
    var c = op(state, childId), p = op(state, parentId), bad = function (m) { return { ok: false, errors: [m] }; };
    if (!c || !p || c === p || c.voided || p.voided || c.kind !== 'expense' || p.kind !== 'expense') return bad('لا يمكن ربط هاتين العمليتين');
    if (c.childOf || c.extraOf) return bad('العملية مربوطة من قبل');
    if (p.childOf || p.extraOf) return bad('الأصلية نفسها تابعة لعملية أخرى');
    if (childrenOf(state, c.id).length) return bad('لها توابع، فلا تصير تابعة');
    if (c.itemId !== p.itemId) return bad('البند مختلف؛ عدّل البند أولاً');
    c.childOf = p.id; stampLink(c);
    return { ok: true, changed: [c] };
  }
  function unlinkOp(state, childId) {
    var c = op(state, childId); if (!c || !c.childOf) return { ok: false, errors: ['غير مربوطة'] };
    delete c.childOf; stampLink(c);
    return { ok: true, changed: [c] };
  }
  function voidOp(state, id, now) {
    var o = op(state, id);
    if (!o) return { ok: false, errors: ['العملية غير موجودة'] };
    if (o.voided) return { ok: true, changed: [] };
    if (state.transfers.some(function (t) { return t.sourceOpId === o.id && t.status === 'done'; }))
      return { ok: false, errors: ['لها تحويل منفَّذ؛ افتح التحويل واضغط «تراجع» ثم ألغِ العملية'] };
    /* قطع غيار رُكّبت من هذا الشراء، أو عليه شحن وجمارك */
    if (partsInUse(state, o) || active(state).some(function (x) { return x.extraOf === o.id; }))
      return { ok: false, errors: ['قطعها مركّبة أو عليها شحن وجمارك؛ ألغِ الزيارة أو الشحن أولاً'] };
    if (childrenOf(state, o.id).length) return { ok: false, errors: ['لها تكاليف تابعة؛ فك ربطها أولاً'] };
    delete o.childOf;
    var changed = [o];
    var related = active(state).filter(function (x) {
      return x.originalOpId === o.id || x.expenseOpId === o.id;
    });
    if (o.kind === 'expense' && o.onCredit) {
      var debt = active(state).filter(function (x) { return x.kind === 'debt' && x.expenseOpId === o.id; })[0];
      if (debt && debtPaid(state, debt) > 0) return { ok: false, errors: ['عليه سدادات؛ ألغِها أولاً'] };
    }
    if (o.kind === 'expense') {
      if (active(state).some(function (x) { return x.kind === 'refund' && x.originalOpId === o.id; }))
        return { ok: false, errors: ['عليه مرتجع؛ ألغِه أولاً'] };
    }
    if (o.kind === 'debt') {
      if (active(state).some(function (x) { return (x.kind === 'debtPayment' || x.kind === 'debtForgive') && x.originalOpId === o.id; }))
        return { ok: false, errors: ['عليه سدادات؛ ألغِها أولاً'] };
    }
    if (o.kind === 'loan') {
      if (active(state).some(function (x) { return x.kind === 'loanRepayment' && x.personId === o.personId && x.date >= o.date; }) &&
          loanOutstanding(state, o.personId) - cents(o.amount) < 0)
        return { ok: false, errors: ['إلغاء السلفة يجعل القائم سالباً؛ ألغِ السدادات أولاً'] };
    }
    var stamp = now || new Date().toISOString();
    related.forEach(function (x) { if (x.kind === 'debt' && x.expenseOpId === o.id) changed.push(x); });
    changed.forEach(function (x) { x.voided = true; x.voidedAt = stamp; x.updatedAt = stamp; x.uploadedAt = ''; });
    state.transfers.forEach(function (t) {
      if (t.status === 'pending' && changed.some(function (c) { return c.id === t.sourceOpId; })) t.status = 'void';
    });
    return { ok: true, changed: changed };
  }

  /* ---------- تعديل مصروف مُدخَل (كل الحقول) ---------- */
  var EDITABLE = ['forIds', 'amount', 'date', 'itemId', 'accountId', 'note', 'details', 'isExceptional', 'paidMonthly', 'carId', 'odo', 'supplier', 'tagIds', 'entityId', 'fileId', 'tripCharge', 'visit', 'stock', 'ctx'];
  function editOp(state, id, patch, now) {
    var o = op(state, id);
    if (!o || o.voided || o.kind !== 'expense') return { ok: false, errors: ['لا يمكن تعديل هذه العملية'] };
    if (o.onCredit) return { ok: false, errors: ['مصروف «لم يُدفع» يُعدَّل بإلغائه وإعادة إدخاله'] };
    if (o.jarId) return { ok: false, errors: ['مشتريات الحصالة تُعدَّل بإلغائها وإعادة إدخالها'] };
    var next = {}; EDITABLE.forEach(function (k) { next[k] = (k in patch) ? patch[k] : o[k]; });
    if (next.itemId !== o.itemId && (o.childOf || childrenOf(state, o.id).length)) return { ok: false, errors: ['مربوطة بعملية أخرى؛ فك الربط قبل تغيير البند'] };
    if (o.documentOnly) next.accountId = o.accountId;
    var errs = validate(state, Object.assign({}, o, next, { kind: 'expense' }));
    if (errs.length) return { ok: false, errors: errs };
    var trial = Object.assign({}, o, next);
    var short = usedShort(state, trial); if (short) return { ok: false, errors: ['المتوفر من «' + short + '» لا يكفي'] };
    if (o.stock) {
      var held = [];
      carsOf(state).forEach(function (c) { if (c.id === o.carId) held = carParts(state, c).filter(function (p) { return p.opId === o.id && p.used > 0; }); });
      var broken = held.filter(function (p) { return !trial.stock || trial.carId !== o.carId || !(trial.details || []).some(function (d) { return d.pid === p.id && (d.qty || 1) >= p.used; }); })[0];
      if (broken) return { ok: false, errors: ['«' + broken.name + '» رُكّب منها ' + broken.used + '؛ ألغِ الزيارة قبل تقليلها'] };
    }
    var itemChanged = next.itemId !== o.itemId, struct = itemChanged || next.accountId !== o.accountId || cents(next.amount) !== cents(o.amount) || !!next.isExceptional !== !!o.isExceptional || !!next.paidMonthly !== !!o.paidMonthly || !!next.tripCharge !== !!o.tripCharge || (!!next.tripCharge && next.fileId !== o.fileId);
    /* تغيير البند وحده داخل نفس الوعاء المتحمِّل لا يمس التحويل (المبلغ والحسابان لم يتغيّرا) */
    var itemOnly = (itemChanged || !!next.paidMonthly !== !!o.paidMonthly) && next.accountId === o.accountId && cents(next.amount) === cents(o.amount) && !!next.isExceptional === !!o.isExceptional && burdenPot(state, o) === burdenPot(state, Object.assign({}, o, { itemId: next.itemId, paidMonthly: next.paidMonthly }));
    var refunds = active(state).filter(function (x) { return x.kind === 'refund' && x.originalOpId === o.id; });
    if (refunds.length) {
      if (itemChanged) return { ok: false, errors: ['عليه مرتجع؛ ألغِ المرتجع قبل تغيير البند'] };
      var got = refunds.reduce(function (t, x) { return t + cents(x.amount); }, 0);
      if (cents(next.amount) < got) return { ok: false, errors: ['المبلغ أقل من مرتجعاته المسجلة'] };
    }
    var mine = state.transfers.filter(function (t) { return t.sourceOpId === o.id; });
    if (struct && !itemOnly && mine.some(function (t) { return t.status === 'done'; })) return { ok: false, errors: ['تم تحويل تعويضه فعلاً؛ لتغيير المبلغ أو البند أو الدفع ألغِ العملية وأعد إدخالها'] };
    var changedKeys = EDITABLE.filter(function (k) { return JSON.stringify(next[k]) !== JSON.stringify(o[k]) && !(next[k] == null && o[k] == null) && !(next[k] === '' && o[k] == null) && !((k === 'isExceptional' || k === 'paidMonthly') && !next[k] && !o[k]); });
    if (!changedKeys.length) return { ok: true, changed: [], removed: [], added: [] };
    var stamp = now || new Date().toISOString(), before = {};
    changedKeys.forEach(function (k) { before[k] = o[k]; });
    o.edits = (o.edits || []).concat([{ at: stamp, before: before }]);
    changedKeys.forEach(function (k) { if (next[k] === undefined || next[k] === '') delete o[k]; else o[k] = next[k]; });
    var pot9 = item(state, o.itemId).pot;
    if (pot9 !== 'annual') delete o.paidMonthly;
    if (pot9 !== 'annual' && pot9 !== 'monthly') o.isExceptional = false;
    if (!o.fileId) delete o.tripCharge;
    o.updatedAt = stamp; o.uploadedAt = '';
    var removed = [], added = [];
    if (struct && !itemOnly) {
      removed = mine.map(function (t) { return t.id; });
      state.transfers = state.transfers.filter(function (t) { return removed.indexOf(t.id) < 0; });
      added = pendingFor(state, o); added.forEach(function (t) { state.transfers.push(t); });
    }
    return { ok: true, changed: [o], removed: removed, added: added };
  }

  /* ---------- تحويل مصروف إلى سلفة لشخص ----------
     مثال: دُفع عن شخص من البطاقة وعُوّض من الادخار. تُلغى العملية وتحويلها (ولو منفَّذاً) ويُسجَّل سلفة من الحساب الذي موّل فعلاً؛ فيبقى الأثر على الأرصدة كما هو */
  function expenseToLoan(state, id, personId, now) {
    var o = op(state, id);
    if (!o || o.voided || o.kind !== 'expense') return { ok: false, errors: ['لا يمكن تحويل هذه العملية'] };
    if (o.onCredit || o.jarId || o.documentOnly) return { ok: false, errors: ['هذا النوع من المصروف لا يتحول إلى سلفة'] };
    if (o.visit || partsInUse(state, o) || active(state).some(function (x) { return x.extraOf === o.id; })) return { ok: false, errors: ['مربوطة بصيانة أو قطع مركّبة أو شحن، فلا تتحول إلى سلفة'] };
    if (o.childOf || childrenOf(state, o.id).length) return { ok: false, errors: ['مربوطة بعملية أخرى؛ فك الربط أولاً'] };
    if (!personId) return { ok: false, errors: ['اختر الشخص'] };
    if (active(state).some(function (x) { return x.kind === 'refund' && x.originalOpId === o.id; })) return { ok: false, errors: ['عليه مرتجع؛ ألغِه أولاً'] };
    var mine = state.transfers.filter(function (t) { return t.sourceOpId === o.id && t.status !== 'void' && t.status !== 'cancelled'; });
    var done = mine.filter(function (t) { return t.status === 'done'; });
    if (done.length > 1) return { ok: false, errors: ['له أكثر من تحويل منفَّذ؛ لا يمكن تحويله آلياً'] };
    if (done.length === 1 && (cents(done[0].amount) !== cents(o.amount) || done[0].toAccountId !== o.accountId || !done[0].fromAccountId)) return { ok: false, errors: ['تحويله المنفَّذ لا يطابق المصروف؛ لا يمكن تحويله آلياً'] };
    var stamp = now || new Date().toISOString();
    var loan = { id: newId('op'), kind: 'loan', amount: o.amount, date: o.date, accountId: done.length ? done[0].fromAccountId : o.accountId, personId: personId,
      note: [o.note, 'كانت مصروفاً بتاريخ ' + o.date].filter(Boolean).join(' · '), convertedFromOpId: o.id, createdAt: stamp, updatedAt: stamp, uploadedAt: '' };
    o.voided = true; o.voidedAt = stamp; o.updatedAt = stamp; o.uploadedAt = ''; o.convertedToLoanId = loan.id;
    mine.forEach(function (t) { t.status = 'void'; });
    state.ops.push(loan);
    return { ok: true, changed: [o, loan], loan: loan };
  }

  /* ---------- التراجع عن الإلغاء ---------- */
  function unvoidOp(state, id, now) {
    var o = op(state, id);
    if (!o) return { ok: false, errors: ['العملية غير موجودة'] };
    if (!o.voided) return { ok: true, changed: [] };
    if (o.convertedToLoanId) { var ln = op(state, o.convertedToLoanId); if (ln && !ln.voided) return { ok: false, errors: ['حُوّلت إلى سلفة؛ ألغِ السلفة أولاً'] }; }
    var orig = o.originalOpId && op(state, o.originalOpId);
    if (orig && orig.voided) return { ok: false, errors: ['المصروف الأصلي ملغى؛ استرجعه أولاً'] };
    if (o.kind === 'refund' && orig && cents(o.amount) > refundable(state, orig)) return { ok: false, errors: ['لا يتسع المصروف الأصلي لهذا المرتجع'] };
    var lack = usedShort(state, o); if (lack) return { ok: false, errors: ['المتوفر من «' + lack + '» لا يكفي لاسترجاعها'] };
    var changed = [o];
    state.ops.forEach(function (x) { if (x.voided && x.kind === 'debt' && x.expenseOpId === o.id) changed.push(x); });
    var stamp = now || new Date().toISOString();
    changed.forEach(function (x) { x.voided = false; delete x.voidedAt; x.updatedAt = stamp; x.uploadedAt = ''; });
    state.transfers.forEach(function (t) {
      if (t.status === 'void' && changed.some(function (c) { return c.id === t.sourceOpId; })) t.status = 'pending';
    });
    return { ok: true, changed: changed };
  }

  /* ---------- حذف نهائي (للملغاة فقط) ---------- */
  function deleteOp(state, id) {
    var o = op(state, id);
    if (!o) return { ok: false, errors: ['العملية غير موجودة'] };
    if (!o.voided) return { ok: false, errors: ['ألغِ العملية أولاً'] };
    var gone = [o.id];
    state.ops.forEach(function (x) { if (x.voided && x.kind === 'debt' && x.expenseOpId === o.id) gone.push(x.id); });
    var blocker = state.ops.some(function (x) { return !x.voided && (x.originalOpId === o.id || x.expenseOpId === o.id); });
    if (blocker) return { ok: false, errors: ['عليه عمليات مرتبطة؛ احذفها أو ألغها أولاً'] };
    var tr = state.transfers.filter(function (t) { return gone.indexOf(t.sourceOpId) >= 0; }).map(function (t) { return t.id; });
    state.ops = state.ops.filter(function (x) { return gone.indexOf(x.id) < 0; });
    state.transfers = state.transfers.filter(function (t) { return tr.indexOf(t.id) < 0; });
    return { ok: true, opIds: gone, transferIds: tr };
  }

  /* ---------- الأرصدة ---------- */
  /* رصيد الحسابات في نهاية يوم معيّن: عمليات حتى ذلك اليوم، وتحويلات نُفّذت حتى ذلك اليوم */
  function balancesAsOf(state, date) {
    var st = Object.assign({}, state, {
      ops: state.ops.filter(function (o) { return !o.date || o.date <= date; }),
      transfers: state.transfers.filter(function (t) { return t.status !== 'done' || (t.doneDate || t.date || '') <= date; })
    });
    return balances(st);
  }
  function balances(state) {
    var b = {};
    state.accounts.forEach(function (a) { b[a.id] = cents(a.opening || 0); });
    var add = function (id, c) { if (id in b) b[id] += c; };
    active(state).forEach(function (o) {
      var c = cents(o.amount);
      if (o.documentOnly) return;
      switch (o.kind) {
        case 'expense': if (!o.onCredit) add(o.accountId, -c); break;
        case 'refund': add(o.accountId, c); break;
        case 'income': add(o.accountId, c); break;
        case 'transfer': add(o.fromAccountId, -c); add(o.toAccountId, c); break;
        case 'loan': add(o.accountId, -c); break;
        case 'loanRepayment': add(o.accountId, c); break;
        case 'debt': if (o.debtKind === 'cash') add(o.accountId, c); break;
        case 'debtPayment': add(o.accountId, -c); break;
        case 'settlement': add(o.accountId, o.sign * c); break;
        case 'jarDeposit': add(o.fromAccountId, -c); add(state.settings.mainAccount.jars, c); break;
      }
    });
    state.transfers.forEach(function (t) {
      if (t.status === 'done') { if (t.fromAccountId) add(t.fromAccountId, -cents(t.amount)); add(t.toAccountId, cents(t.amount)); }
    });
    return b;
  }

  function debtPaid(state, d) {
    return active(state).filter(function (x) { return x.kind === 'debtPayment' && x.originalOpId === d.id; })
      .reduce(function (s, x) { return s + cents(x.amount); }, 0);
  }
  function debtForgiven(state, d) {
    return active(state).filter(function (x) { return x.kind === 'debtForgive' && x.originalOpId === d.id; })
      .reduce(function (s, x) { return s + cents(x.amount); }, 0);
  }
  function debtOutstanding(state, d) { return cents(d.amount) - debtPaid(state, d) - debtForgiven(state, d); }
  function debts(state) {
    return active(state).filter(function (o) { return o.kind === 'debt'; }).map(function (d) {
      return { debt: d, outstanding: riyal(debtOutstanding(state, d)) };
    });
  }
  function reserved(state, pot) {
    return active(state).filter(function (o) { return o.kind === 'debt' && o.reservePot === pot; })
      .reduce(function (s, d) { return s + debtOutstanding(state, d); }, 0);
  }
  function loanOutstanding(state, personId) {
    return active(state).reduce(function (s, o) {
      if (o.personId !== personId) return s;
      if (o.kind === 'loan') return s + cents(o.amount);
      if (o.kind === 'loanRepayment') return s - cents(o.amount);
      return s;
    }, 0);
  }

  function potBalance(state, pot) {
    var b = balances(state), s = 0;
    state.accounts.forEach(function (a) { if (a.pot === pot) s += b[a.id]; });
    state.transfers.forEach(function (t) {
      if (t.status !== 'pending') return;
      var pf = t.fromAccountId ? potOfAccount(state, t.fromAccountId) : '__ext', pt = potOfAccount(state, t.toAccountId);
      if (pf === pt) return;
      if (t.reason === 'salary') return;
      if (pt === pot) s += cents(t.amount);
      if (pf === pot) s -= cents(t.amount);
    });
    return s;
  }
  function potAvailable(state, pot) { return potBalance(state, pot) - reserved(state, pot); }

  /* ---------- رقم اليوم (الشهري) ---------- */
  function dailyNumber(state, date) {
    var ym = monthOf(date), rate = (state.settings.dailyRates || {})[ym];
    if (rate == null || !(cents(rate) > 0)) return { ok: false, reason: 'noRate' };
    var N = daysInMonth(ym), d = dayOf(date), last = ym + '-' + (N < 10 ? '0' : '') + N;
    var spentAll = 0, spentN = 0, travelM = 0;
    active(state).forEach(function (o) {
      if (o.documentOnly || monthOf(o.date) !== ym || o.date > date) return;
      if (burdenPot(state, o) !== 'monthly') return;
      var c = o.kind === 'expense' ? cents(o.amount) : o.kind === 'refund' ? -cents(o.amount) : 0;
      if (!c) return;
      spentAll += c;
      if (isTravelDay(state, o.date)) travelM += c; else spentN += c;
    });
    active(state).forEach(function (o) {
      if (o.kind === 'settlement' && !o.inv && monthOf(o.date) === ym && o.date <= date) { var c2 = o.sign * cents(o.amount); spentAll -= c2; spentN -= c2; }
    });
    var pendAll = 0, pendN = 0;
    state.transfers.forEach(function (t) {
      if (t.status !== 'pending' || t.reason !== 'reimburse' || (t.date && t.date > date)) return;
      if (t.date && monthOf(t.date) !== ym) return;
      if (potOfAccount(state, t.toAccountId) === 'monthly' && potOfAccount(state, t.fromAccountId) !== 'monthly') {
        var c3 = cents(t.amount), so = t.sourceOpId ? op(state, t.sourceOpId) : null;
        pendAll += c3;
        if (!(so && so.fileId && so.tripCharge)) pendN += c3;   /* تعويض عمليات الرحلة لا يخصم من الرقم */
      }
    });
    var tb = travelDaysTo(state, ym, date), allow = cents(rate) * tb, excess = Math.max(0, travelM - allow);
    var base = cents(rate) * (d - tb), ceiling = cents(rate) * N;
    /* دعم أيام الرحلة: مخصصها − مصروف الشهري فيها (الأدنى صفر)، يُحوَّل عند الإقفال إلى «السفر» */
    var tbMonth = travelDaysTo(state, ym, last), support = Math.max(0, cents(rate) * tbMonth - travelM);
    return {
      ok: true, month: ym, day: d, days: N, rate: Number(rate), tripDay: isTravelDay(state, date), tripDays: tb,
      number: riyal(base - spentN - excess - pendN), spent: riyal(spentAll), pending: riyal(pendAll),
      ceiling: riyal(ceiling), remaining: riyal(ceiling - spentAll - pendAll),
      tripSupport: riyal(support), tripMonthly: riyal(travelM)
    };
  }

  /* ---------- البنود السنوية ---------- */
  /* ميزانية البند لسنة: المخصّصة للسنة إن وُجدت، أو ميزانيات البنود لسنة الميزانية، أو لسنة بداية النظام (سنة انتقالية بنفس الميزانيات) */
  function annualBudgetOf(state, it, year) {
    var set = state.settings || {}, yb = set.yearBudgets && set.yearBudgets[year], base;
    if (yb && yb[it.id] != null) base = cents(yb[it.id]);
    else { var by = Number(set.budgetYear || 2027), sy = Number(String(set.systemStart || '').slice(0, 4)) || by; base = (year === by || year === sy) ? cents(it.annualBudget || 0) : 0; }
    var m = set.yearMeta && set.yearMeta[year];
    if (m && m.moves) m.moves.forEach(function (x) { if (x.to === it.id) base += cents(x.amount); if (x.from === it.id) base -= cents(x.amount); });
    return riyal(base);
  }
  function annualRemaining(state, itemId, year) {
    var it = item(state, itemId);
    if (!it || it.pot !== 'annual') return null;
    var used = 0, arch = 0;
    active(state).forEach(function (o) {
      if (o.documentOnly || chargeItemId(state, o) !== itemId || yearOf(o.date) !== year || burdenPot(state, o) !== 'annual') return;
      if (o.kind === 'expense') used += cents(o.amount);
      else if (o.kind === 'refund') used -= cents(o.amount);
    });
    var missing = 0;
    (state.archive || []).forEach(function (o) {
      if (o.year !== year || o.item !== it.name) return;
      if (o.sup === undefined) { missing++; return; }
      if (!/exp$/i.test(o.sup)) return; /* ما لم يموّله السنوي لا يدخل ميزانيته (الميثاق 2.6) */
      var amt = o.supAmt != null ? o.supAmt : o.amount;
      if (o.kind === 'مصروف') arch += cents(amt); else if (o.kind === 'استرداد') arch -= cents(amt);
    });
    var bud = annualBudgetOf(state, it, year);
    return { budget: Number(bud), used: riyal(used + arch), archive: riyal(arch), archiveMissing: missing, remaining: riyal(cents(bud) - used - arch) };
  }
  function refundable(state, orig) {
    var got = active(state).filter(function (x) { return x.kind === 'refund' && x.originalOpId === orig.id; })
      .reduce(function (s, x) { return s + cents(x.amount); }, 0);
    return cents(orig.amount) - got;
  }

  /* ما أُخذ من الاحتياط لتجاوز ميزانية السفر في سنة */
  function tripCover(state, year) {
    var t = 0;
    state.transfers.forEach(function (x) {
      if (!x.cover || x.status === 'cancelled' || x.status === 'void') return;
      var so = x.sourceOpId ? op(state, x.sourceOpId) : null;
      if (so && !so.voided && yearOf(so.date) === year) t += cents(x.amount);
    });
    return riyal(t);
  }
  function pendingTransfers(state) { return state.transfers.filter(function (t) { return t.status === 'pending'; }); }
  function markDone(state, transferId, date) {
    var t = byId(state.transfers, transferId);
    if (!t || t.status !== 'pending') return false;
    t.status = 'done'; t.doneDate = date; return true;
  }

  return {
    cents: cents, riyal: riyal, isDate: isDate, monthOf: monthOf, yearOf: yearOf, dayOf: dayOf, daysInMonth: daysInMonth,
    carParts: carParts, carVisits: carVisits, carRecompute: carRecompute, carMigrate: carMigrate,
    newId: newId, validate: validate, create: create, commit: commit, editOp: editOp, voidOp: voidOp, expenseToLoan: expenseToLoan, linkOp: linkOp, unlinkOp: unlinkOp, childrenOf: childrenOf, unvoidOp: unvoidOp, deleteOp: deleteOp,
    balances: balances, balancesAsOf: balancesAsOf, potBalance: potBalance, potAvailable: potAvailable, reserved: reserved,
    dailyNumber: dailyNumber, tripCover: tripCover, travelItem: travelItem, chargeItemId: chargeItemId, trips: trips, isTravelDay: isTravelDay, travelDaysTo: travelDaysTo, annualRemaining: annualRemaining, annualBudgetOf: annualBudgetOf, refundable: refundable,
    debts: debts, debtOutstanding: debtOutstanding, loanOutstanding: loanOutstanding,
    pendingTransfers: pendingTransfers, markDone: markDone, active: active, byId: byId, potOfAccount: potOfAccount, mainAccount: mainAccount, pendingFor: pendingFor, burdenPot: burdenPot, item: item, account: account, op: op
  };
});
