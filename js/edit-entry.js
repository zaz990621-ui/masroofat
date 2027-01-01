/* K11 تعديل العملية بنفس صفحتي الإدخال (ص1 المبلغ، ص2 الأصناف) معبّأتين بقيم العملية. الحفظ عبر E.editOp وقواعده. */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens;
  var editing = function () { return !!(UI.D && UI.D.editId); };

  UI.openEditEntry = function (o) {
    var n = (o.details || []).length, D = {
      editId: o.id, itemId: o.itemId, amountStr: String(o.amount), date: o.date, accountId: o.accountId, note: o.note || '',
      isExceptional: !!o.isExceptional, paidMonthly: !!o.paidMonthly, supplier: o.supplier || '', ctx: o.ctx || '', forIds: (o.forIds || []).slice(), entityId: o.entityId || '',
      carId: o.carId || '', odo: o.odo ? String(o.odo) : '', tagIds: (o.tagIds || []).slice(), nlines: Math.max(1, n), tripId: o.fileId || '', tripAuto: false, tripBurden: o.tripCharge ? 'trip' : (o.isExceptional ? 'reserve' : 'item')
    };
    (o.details || []).forEach(function (d, i) {
      D['ld_' + i] = d.desc || ''; D['lq_' + i] = d.qty ? String(d.qty) : ''; D['lp_' + i] = d.price ? String(d.price) : '';
      if (d.tagId) D['ltx_' + i] = UI.tagName(o.itemId, d.tagId) || '';
      if (d.att && d.att.length) D['la_' + i] = d.att.slice();
      if (d.ktype) D['lk_' + i] = d.ktype;
      if (d.forIds) D['lf_' + i] = d.forIds.slice();
    });
    if (UI.carLoad) UI.carLoad(D, o);
    UI.D = D; UI.go('amount');
  };

  /* ص1: عنوان «تعديل» وإبقاء حساب العملية في القائمة وإن لم يعد مصدر دفع */
  var baseAmount = S.amount;
  S.amount = function () {
    var h = baseAmount.apply(this, arguments);
    return typeof h === 'string' && editing() ? h.replace('<div class="qname">', '<div class="qname">تعديل · ') : h;
  };
  var baseAcc = UI.accOpts;
  UI.accOpts = function () {
    var l = baseAcc.apply(this, arguments);
    if (editing() && UI.D.accountId && Array.isArray(l) && !l.some(function (a) { return a.v === UI.D.accountId; })) l = l.concat([{ v: UI.D.accountId, t: UI.accName(UI.D.accountId) }]);
    return l;
  };

  /* ص2: بلا ما لا يُعدَّل بعد الحفظ، وبلا معاينة أثر (هي معاينة لعملية جديدة) */
  var HIDE = ['لم أدفع حسابه بعد', 'ليس من حساباتي (للتوثيق فقط)'];
  var baseTog = UI.rowTog;
  UI.rowTog = function (label) { return editing() && HIDE.indexOf(label) >= 0 ? '' : baseTog.apply(this, arguments); };
  var baseOrd = UI.orderOpts; if (baseOrd) UI.orderOpts = function () { return editing() ? '' : baseOrd.apply(this, arguments); };
  var baseAtt = UI.attEntryRow; if (baseAtt) UI.attEntryRow = function () { return editing() ? '<div class="sumln">مرفق الفاتورة يُضاف من تفاصيل العملية</div>' : baseAtt.apply(this, arguments); };
  var basePrev = UI.preview; UI.preview = function () { return editing() ? null : basePrev.apply(this, arguments); };

  var leave = function () { UI.D = {}; if (UI.cur && UI.cur.name === 'entryLines') UI.stack.pop(); UI.back(); };
  UI.saveEditEntry = function () {
    var D = UI.D, s = UI.st, o = E.op(s, D.editId), amt = UI.pf(D.amountStr);
    if (!o) return UI.fail(['العملية غير موجودة']);
    if (!(amt > 0)) return UI.fail(['اكتب المبلغ أولاً']);
    var madeTag = UI.ensureLineTags ? UI.ensureLineTags() : false, it = E.item(s, D.itemId);
    var det = UI.linesFromD(it).map(function (r) { var c = Object.assign({}, r); delete c.newTag; return c; });
    var tg = (D.tagIds || []).slice(); det.forEach(function (r) { if (r.tagId && tg.indexOf(r.tagId) < 0) tg.push(r.tagId); });
    var patch = { ctx: (UI.ctxVal && UI.ctxVal(D, it)) || undefined, forIds: (D.forIds || []).length ? D.forIds.slice() : undefined, amount: amt, date: D.date, itemId: D.itemId, accountId: D.accountId, note: (D.note || '').trim() || undefined, isExceptional: !!D.isExceptional, paidMonthly: !!D.paidMonthly, details: det.length ? det : undefined, tagIds: tg.length ? tg : undefined, supplier: (D.supplier || '').trim() || undefined, entityId: D.entityId || undefined, fileId: D.tripId || undefined, tripCharge: undefined };
    if (UI.tripApply) UI.tripApply(D, patch);
    if (UI.cars && UI.cars().length) { patch.carId = D.carId || undefined; var od = UI.pf(D.odo); patch.odo = od > 0 ? od : undefined; }
    if (UI.carFields) {
      var probe = { details: patch.details }, ce = UI.carFields(probe, D); if (ce.length) return UI.fail(ce);
      patch.visit = probe.visit; patch.stock = probe.stock; patch.details = probe.details;
    }
    var r = E.editOp(s, o.id, patch); if (!r.ok) return UI.fail(r.errors);
    if (!r.changed.length) return leave();
    if (UI.carAfterSave && patch.carId && patch.odo) UI.carAfterSave({ carId: patch.carId, odo: patch.odo, date: patch.date });
    UI.sortOps();
    UI.save({ ops: r.changed, transfers: 1, settings: 1, items: madeTag }).then(function () { return UI.store.deleteIds('transfers', r.removed); }).then(function () { UI.toast('تم التعديل'); leave(); });
  };
})();
