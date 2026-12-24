/* K3 علامة «تقدير» على العملية غير المؤكدة (الميثاق 8) · K4 وسم «كاش باك» على تسوية الإقفال (الميثاق 5). علامات للعرض والمراجعة فقط، لا تمس أي رصيد. */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  var estOps = function () { return UI.st.ops.filter(function (o) { return o.est && !o.voided; }); };

  /* ---- K3: العلامة عند الإدخال ---- */
  var baseBuild = UI.buildExpense;
  UI.buildExpense = function () { var i = baseBuild.apply(this, arguments); if (i && UI.D && UI.D.est) i.est = true; return i; };
  var baseLines = S.entryLines;
  S.entryLines = function () {
    var h = baseLines.apply(this, arguments); if (typeof h !== 'string') return h;
    var mk = UI.rowText('ملاحظة', 'note', UI.D.note, 'اختياري'), i = h.indexOf(mk);
    return i < 0 ? h : h.slice(0, i) + UI.rowTog('تقدير', 'est', !!UI.D.est, 'لم أتأكد من المبلغ أو الدافع؛ تبقى في المراجعة حتى تؤكدها') + h.slice(i);
  };

  /* ---- تفاصيل العملية: حالة وزر تبديل ---- */
  var baseDetail = S.opDetail;
  S.opDetail = function (p) {
    var h = baseDetail.apply(this, arguments), o = E.op(UI.st, p.id); if (typeof h !== 'string' || !o) return h;
    var extra = '';
    if (o.kind === 'settlement' && o.cashback) extra += '<div class="row"><span class="l">الوسم</span><span class="v" style="color:#1f8f5a">كاش باك</span></div>';
    if (o.est) extra += '<div class="row"><span class="l">الحالة</span><span class="v" style="color:#d9822b">تقدير</span></div>';
    if (extra) h = h.replace(/(<div class="row">)/, extra + '$1');
    if (!o.voided && o.kind !== 'settlement') {
      var btn = '<div class="acts"><button class="act" data-act="estToggle" data-id="' + o.id + '"><span>' + (o.est ? 'أكّدت المبلغ والدافع' : 'علّمها «تقدير»') + '</span>' + UI.ic('chev', 18) + '</button></div>';
      h = h.replace('<div class="acts d">', btn + '<div class="acts d">');
    }
    return h;
  };
  UI.extra.estToggle = function (t) {
    var o = E.op(UI.st, t.dataset.id); if (!o) return;
    if (o.est) delete o.est; else o.est = true;
    o.updatedAt = new Date().toISOString(); o.uploadedAt = '';
    UI.save({ ops: [o] }).then(function () { UI.toast(o.est ? 'عُلّمت «تقدير»' : 'أُكّدت'); UI.render(); });
  };

  /* ---- مراجعة التقدير ---- */
  S.estReview = function () {
    var l = estOps().sort(function (a, b) { return a.date < b.date ? 1 : -1; }), h = UI.err();
    if (!l.length) h += '<div class="empty">لا عمليات بتقدير</div>';
    else h += '<div style="font-size:13px;color:#5b6475;margin:4px 0 8px">عمليات لم تتأكد من مبلغها أو دافعها. افتح العملية لتصحيحها، أو اضغط «أكّدت» إذا صحّت.</div>' + l.map(function (o) {
      return '<div class="item"><button style="all:unset;flex:1;cursor:pointer" data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'><span>' + esc(UI.opTitle(o)) + '<div class="s">' + UI.dateShort(o.date) + ' · ' + f2(o.amount) + '</div></span></button><button class="mini" data-act="estToggle" data-id="' + o.id + '">أكّدت</button></div>';
    }).join('');
    return UI.page('عمليات بتقدير', h);
  };
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), n = estOps().length;
    if (n && !(UI.st.settings.dismissed || {})['est' + n]) out.push({ key: 'est' + n, text: UI.ar(n) + (n === 1 ? ' عملية' : ' عمليات') + ' بتقدير تحتاج مراجعة', go: 'estReview' });
    return out;
  };

  /* ---- K4: كاش باك على تسوية الإقفال ---- */
  var baseClose = S.closeMonth;
  S.closeMonth = function () {
    var h = baseClose.apply(this, arguments), D = UI.D; if (typeof h !== 'string' || D.cmactual === '' || D.cmactual == null) return h;
    var pv; try { pv = E.closePreview(UI.st, D.cmFor, UI.pf(D.cmactual), UI.pf(D.cmrate) || 0); } catch (e) { return h; }
    if (!pv || !(pv.settlement > 0)) return h;
    var yr = String(D.cmFor || '').slice(0, 4), tot = UI.st.ops.filter(function (o) { return o.kind === 'settlement' && o.cashback && !o.voided && o.date.slice(0, 4) === yr; }).reduce(function (t, o) { return t + o.amount; }, 0);
    var x = UI.rowTog('هذا الفرق كاش باك من البطاقة', 'cmcb', !!D.cmcb, 'يُوسم في التفاصيل' + (tot > 0 ? ' · كاش باك ' + yr + ' حتى الآن ' + f2(tot) : ''));
    var m = h.indexOf('<div class="row"><label class="l" for="cmrate"'); return m < 0 ? h : h.slice(0, m) + x + h.slice(m);
  };
  var baseCM = E.closeMonth;
  E.closeMonth = function () {
    var r = baseCM.apply(this, arguments);
    if (r && r.ok && UI.D && UI.D.cmcb) (r.ops || []).forEach(function (o) { if (o.kind === 'settlement' && !o.inv && o.sign > 0) o.cashback = true; });
    return r;
  };
})();
