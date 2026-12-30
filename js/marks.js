/* K4 وسم «كاش باك» على تسوية الإقفال (الميثاق 5). وسم للعرض فقط، لا يمس أي رصيد. (أُلغيت علامة «تقدير» K3 في 0.2.94.) */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  /* ---- تفاصيل العملية: وسم كاش باك ---- */
  var baseDetail = S.opDetail;
  S.opDetail = function (p) {
    var h = baseDetail.apply(this, arguments), o = E.op(UI.st, p.id); if (typeof h !== 'string' || !o) return h;
    if (o.kind === 'settlement' && o.cashback) h = h.replace(/(<div class="row">)/, '<div class="row"><span class="l">الوسم</span><span class="v" style="color:#1f8f5a">كاش باك</span></div>$1');
    return h;
  };

  /* ---- K4: كاش باك على تسوية الإقفال ---- */
  var baseClose = S.closeMonth;
  S.closeMonth = function () {
    var h = baseClose.apply(this, arguments), D = UI.D; if (typeof h !== 'string' || D.cmactual === '' || D.cmactual == null) return h;
    var pv; try { pv = E.closePreview(UI.st, D.cmFor, UI.cmBy(UI.st).map, UI.pf(D.cmrate) || 0); } catch (e) { return h; }
    if (!pv || !pv.diffs.some(function (d) { return d.c > 0 && d.id === E.mainAccount(UI.st, 'monthly'); })) return h;
    var yr = String(D.cmFor || '').slice(0, 4), tot = UI.st.ops.filter(function (o) { return o.kind === 'settlement' && o.cashback && !o.voided && o.date.slice(0, 4) === yr; }).reduce(function (t, o) { return t + o.amount; }, 0);
    var x = UI.rowTog('هذا الفرق كاش باك من البطاقة', 'cmcb', !!D.cmcb, 'يُوسم في التفاصيل' + (tot > 0 ? ' · كاش باك ' + yr + ' حتى الآن ' + f2(tot) : ''));
    var m = h.indexOf('<div class="row"><label class="l" for="cmrate"'); return m < 0 ? h : h.slice(0, m) + x + h.slice(m);
  };
  var baseCM = E.closeMonth;
  E.closeMonth = function () {
    var r = baseCM.apply(this, arguments);
    if (r && r.ok && UI.D && UI.D.cmcb) (r.ops || []).forEach(function (o) { if (o.kind === 'settlement' && !o.inv && o.sign > 0 && o.accountId === E.mainAccount(UI.st, 'monthly')) o.cashback = true; });
    return r;
  };
})();
