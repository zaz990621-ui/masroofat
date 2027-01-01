/* K25 «لمن؟»: المستفيد (الميثاق 8). الاختيار على السطر (details[].forIds)؛ وعلى العملية (forIds) فقط في بنود «المستلم» العائلية. لا يغيّر وعاءً ولا رصيداً. */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, esc = UI.esc;
  UI.extra = UI.extra || {};
  var PEOPLE_ITEMS = ['التعليم', 'مصروف عائلة', 'الملابس والعناية', 'الصحة', 'ألعاب الأطفال', 'العائلة', 'صندوق الإخوة'];
  var NO_RECIP = ['مصروف عائلة', 'العائلة', 'صندوق الإخوة']; /* «لمن؟» يحل محل «المستلم» */
  UI.forItem = function (it) { return !!it && PEOPLE_ITEMS.indexOf(it.name) >= 0; };
  UI.forOnly = function (it) { return !!it && NO_RECIP.indexOf(it.name) >= 0; };
  var person = function (id) { return UI.st.people.filter(function (p) { return p.id === id; })[0]; };
  UI.forNames = function (ids) { return (ids || []).map(function (i) { var p = person(i); return p ? p.name : ''; }).filter(Boolean).join('، '); };
  UI.forAll = function (o) {
    var l = (o.forIds || []).slice();
    (o.details || []).forEach(function (d) { (d.forIds || []).forEach(function (i) { if (l.indexOf(i) < 0) l.push(i); }); });
    return l;
  };

  /* ---------- الأزرار ---------- */
  function chips(sel, line) {
    var l = UI.st.people.filter(function (p) { return p.isFamily || sel.indexOf(p.id) >= 0; });
    var at = line == null ? '' : ' data-i="' + line + '"';
    return '<div class="chips fw"><span class="l">لمن؟</span>' + l.map(function (p) { return '<button class="chip' + (sel.indexOf(p.id) >= 0 ? ' on' : '') + '" data-act="pickFor"' + at + ' data-id="' + p.id + '">' + esc(p.name) + '</button>'; }).join('') +
      '<button class="chip" data-act="newFor"' + at + '>＋ فرد</button></div>';
  }
  UI.forRow = function (D) { return chips(D.forIds || []); };
  UI.forLine = function (D, i, it) {
    var sel = D['lf_' + i] || [];
    /* بنود الأفراد: الأسماء ظاهرة. غيرها: زر «لمن؟» يفتحها، فلا تزدحم الأسطر */
    if (!sel.length && !UI.forItem(it) && !D['lfo_' + i]) return '<div class="chips fw"><button class="chip" data-act="openFor" data-i="' + i + '">لمن؟</button></div>';
    return chips(sel, i);
  };
  var flip = function (l, id) { l = (l || []).slice(); var i = l.indexOf(id); if (i < 0) l.push(id); else l.splice(i, 1); return l; };
  UI.extra.pickFor = function (t) { var k = t.dataset.i == null ? 'forIds' : 'lf_' + t.dataset.i; UI.D[k] = flip(UI.D[k], t.dataset.id); UI.render(); };
  UI.extra.openFor = function (t) { UI.D['lfo_' + t.dataset.i] = 1; UI.render(); };
  UI.extra.newFor = function (t) {
    var n = prompt('اسم فرد العائلة'); if (!n || !n.trim()) return;
    var p = UI.personFromName(n); p.isFamily = true; p.ptype = 'family';
    var k = t.dataset.i == null ? 'forIds' : 'lf_' + t.dataset.i;
    if ((UI.D[k] || []).indexOf(p.id) < 0) UI.D[k] = (UI.D[k] || []).concat([p.id]);
    UI.save({ people: true }); UI.render();
  };

  /* ---------- التوزيع ---------- */
  /* مبلغ بالهللات على أشخاص بالتساوي، والباقي للأوائل */
  function split(map, cents, ids) {
    var n = ids.length, q = Math.floor(cents / n), r = cents - q * n;
    ids.forEach(function (id, i) { map[id] = (map[id] || 0) + q + (i < r ? 1 : 0); });
  }
  /* حصص المصروف: { هوية الشخص أو '' لغير المحدد : مبلغ } ومجموعها مبلغ العملية */
  function sharesOf(o) {
    var total = Math.round(o.amount * 100), m = {}, own = o.forIds || [], d = o.details || [];
    var put = function (c, ids) { if (ids.length) split(m, c, ids); else m[''] = (m[''] || 0) + c; };
    if (d.some(function (x) { return x.forIds && x.forIds.length; })) {
      var sh = UI.lineShares(o), used = 0, sum = sh.reduce(function (a, x) { return a + x.amt; }, 0), k = sum * 100 > total + 0.5 ? total / (sum * 100) : 1;
      sh.forEach(function (x) { var c = Math.min(total - used, Math.round(x.amt * 100 * k)); used += c; put(c, x.d.forIds && x.d.forIds.length ? x.d.forIds : own); });
      if (total - used) put(total - used, own);
    } else if (own.length) put(total, own);
    else {
      /* بلا تحديد: ما رُبط بغرض أو خدمة يُحسب على صاحبه */
      var e = o.entityId && UI.entity && UI.entity(o.entityId);
      put(total, e && e.ownerId && person(e.ownerId) ? [e.ownerId] : []);
    }
    Object.keys(m).forEach(function (k2) { m[k2] = m[k2] / 100; });
    return m;
  }
  UI.forShares = sharesOf;
  /* لعملية مصروف أو مرتجع: المرتجع يأخذ توزيع أصله بنسبته وبإشارة سالبة */
  UI.forOp = function (o, byId) {
    var src = o;
    if (o.kind === 'refund') { src = byId ? byId[o.originalOpId] : E.op(UI.st, o.originalOpId); if (!src) return {}; }
    else if (o.kind !== 'expense') return {};
    if (src.documentOnly) return {};
    var m = sharesOf(src), f = o.kind === 'refund' ? -(o.amount / src.amount) : 1, out = {};
    Object.keys(m).forEach(function (k) { out[k] = Math.round(m[k] * f * 100) / 100; });
    return out;
  };

  /* ---------- نقل «المستلم» السابق (كان يُحفظ اسم مورّد) ---------- */
  UI.forMigrate = function () {
    var now = new Date().toISOString(), done = [];
    UI.st.ops.forEach(function (o) {
      if (o.kind !== 'expense' || !o.supplier || (o.forIds && o.forIds.length) || !UI.forOnly(E.item(UI.st, o.itemId))) return;
      var p = UI.st.people.filter(function (x) { return x.name === o.supplier.trim(); })[0];
      if (!p) return;
      o.forIds = [p.id]; delete o.supplier; o.updatedAt = now; o.uploadedAt = ''; done.push(o);
    });
    if (done.length) UI.save({ ops: done });
    return done.length;
  };

  /* «مع من / لأي غرض»: خانة مستقلة بخيار واحد للمقاضي والمطاعم (op.ctx)، غير الوسوم حتى لا تُحسب مرتين */
  var CTX = { m1: ['بيت', 'مفرحات'], m2: ['لي', 'أصدقاء', 'البيت', 'طلعة عائلة'] };
  UI.ctxList = function (it) { return (it && it.pot === 'monthly' && (CTX[it.id] || CTX[{ 'مقاضي': 'm1', 'مطاعم': 'm2' }[it.name]])) || null; };
  UI.ctxVal = function (D, it) { var l = UI.ctxList(it); if (!l) return ''; if (D.ctx != null) return l.indexOf(D.ctx) >= 0 ? D.ctx : ''; return l[0] === 'بيت' && !D.editId ? 'بيت' : ''; };
  UI.ctxRow = function (D, it) {
    var l = UI.ctxList(it), v = UI.ctxVal(D, it); if (!l) return '';
    return '<div class="chips fw ctx">' + l.map(function (x) { return '<button class="chip' + (v === x ? ' on' : '') + '" aria-pressed="' + (v === x) + '" data-act="pickCtx" data-v="' + x + '">' + x + '</button>'; }).join('') + '</div>';
  };
  UI.extra.pickCtx = function (t) { var it = E.item(UI.st, UI.D.itemId); UI.D.ctx = UI.ctxVal(UI.D, it) === t.dataset.v ? '' : t.dataset.v; UI.render(); };
})();
