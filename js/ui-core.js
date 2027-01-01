/* أدوات الواجهة المشتركة: التنسيق، الأيقونات، الصفوف، التنقل */
(function () {
  'use strict';
  var E = Engine;
  var UI = window.UI = { st: null, store: null, stack: [], cur: { name: 'main', p: {} }, D: {}, screens: {} };
  var AD = '٠١٢٣٤٥٦٧٨٩';
  UI.ar = function (n) { return String(n).replace(/\d/g, function (d) { return AD[d]; }); };
  /* تطبيع الأرقام: ١٢٠٠ و 1200 و ١٬٢٠٠٫٥٠ تُقرأ كلها */
  UI.nd = function (t) {
    t = String(t == null ? '' : t).replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; }).replace(/[\u06F0-\u06F9]/g, function (c) { return c.charCodeAt(0) - 0x6F0; }).replace(/[\u066C\u200E\u200F\s]/g, '').replace(/\u066B/g, '.').replace(/\u060C/g, ',');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, ''); else t = t.replace(/,/g, '.');
    return t;
  };
  UI.pf = function (v) { return parseFloat(UI.nd(v)); };
  UI.esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  UI.f0 = function (n) { return (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); };
  UI.f2 = function (n) { return (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  UI.today = function () { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  UI.addDays = function (s, n) { var p = s.split('-').map(Number), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); };
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  UI.monthName = function (ym) { var p = ym.split('-'); return MONTHS[Number(p[1]) - 1] + ' ' + UI.ar(p[0]); };
  UI.dayName = function (s) { var p = s.split('-').map(Number); return DAYS[new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay()]; };
  UI.dateShort = function (s) { if (s === UI.today()) return 'اليوم'; var p = s.split('-').map(Number); return UI.ar(p[2]) + ' ' + MONTHS[p[1] - 1] + (p[0] !== Number(UI.today().slice(0, 4)) ? ' ' + UI.ar(p[0]) : ''); };
  UI.dateLong = function (s) { var p = s.split('-').map(Number); return UI.dayName(s) + ' ' + UI.ar(p[2]) + ' ' + MONTHS[p[1] - 1]; };
  UI.shiftMonth = function (ym, n) { var p = ym.split('-').map(Number), t = p[0] * 12 + p[1] - 1 + n; return Math.floor(t / 12) + '-' + pad(t % 12 + 1); };

  var P = { back: 'M9 5l7 7-7 7', chev: 'M15 5l-7 7 7 7', menu: 'M4 7h16M4 12h16M4 17h10', warn: 'M12 8v5M12 16.5v.01M12 3l10 18H2z', minus: 'M5 12h14', plus: 'M12 5v14M5 12h14', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.5-4.5', next: 'M9 5l7 7-7 7', prev: 'M15 5l-7 7 7 7', check: 'M5 12l5 5 9-10', x: 'M6 6l12 12M18 6L6 18' };
  UI.ic = function (n, s) { s = s || 24; return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + P[n] + '"/></svg>'; };

  /* ---------- هياكل الصفحات ---------- */
  UI.page = function (title, body, foot, sub, cls) {
    return '<div class="page' + (cls || '') + '"><div class="top"><button class="ibtn" data-act="back" aria-label="رجوع">' + UI.ic('back', 26) + '</button><h1>' + title + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</h1></div><div class="body">' + body + '</div>' + (foot ? '<div class="foot">' + foot + '</div>' : '') + '</div>';
  };
  UI.err = function () { var e = UI.cur.err; return e && e.length ? '<div class="err">' + e.map(UI.esc).join('<br>') + '</div>' : ''; };


  /* ---------- الوسوم (لكل بند، هوية ثابتة + اسم قابل للتعديل) ---------- */
  UI.tagName = function (itemId, tid) { var it = UI.st.items.filter(function (i) { return i.id === itemId; })[0], t = it && (it.tags || []).filter(function (x) { return x.id === tid; })[0]; return t ? t.name : ''; };
  UI.tagNames = function (o) { return (o.tagIds || []).map(function (t) { return UI.tagName(o.itemId, t); }).filter(Boolean); };
  UI.tagChips = function (it, sel) {
    sel = sel || [];
    return '<div class="chips"><span class="l">الوسوم</span>' + (it.tags || []).filter(function (t) { return !t.archived || sel.indexOf(t.id) >= 0; }).map(function (t) { return '<button class="chip' + (sel.indexOf(t.id) >= 0 ? ' on' : '') + '" data-act="toggleTag" data-id="' + t.id + '">' + UI.esc(t.name) + '</button>'; }).join('') + '<button class="chip add" data-act="newTag">＋ وسم</button></div>';
  };
  UI.lineTag = function (it, i, D) {
    var ts = (it.tags || []).filter(function (t) { return !t.archived; }); if (!ts.length) return '';
    return '<select class="inl" id="lt_' + i + '" style="width:100%;margin-top:6px"><option value="">بدون وسم</option>' + ts.map(function (t) { return '<option value="' + t.id + '"' + (D['lt_' + i] === t.id ? ' selected' : '') + '>' + UI.esc(t.name) + '</option>'; }).join('') + '</select>';
  };
  /* ---------- صفوف النماذج ---------- */
  UI.rowSel = function (label, id, opts, val, sub) {
    var sel = opts.filter(function (o) { return String(o.v) === String(val); })[0] || { t: '—' }, t = sel.t;
    var bal = function (o) { return o.bal ? '<bdi class="rbal" dir="ltr">' + UI.esc(o.bal) + '</bdi>' : ''; };
    return '<div class="row"><span class="l">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="v">' + UI.esc(t) + bal(sel) + UI.ic('chev', 18) + '</span><select class="ov" id="' + id + '">' + opts.map(function (o) { return '<option value="' + UI.esc(o.v) + '"' + (String(o.v) === String(val) ? ' selected' : '') + '>' + UI.esc(o.t) + (o.bal ? ' · \u2066' + UI.esc(o.bal) + '\u2069' : '') + '</option>'; }).join('') + '</select></div>';
  };
  UI.rowDate = function (label, id, val) {
    return '<div class="row"><span class="l">' + label + '</span><span class="v">' + UI.dateShort(val) + UI.ic('chev', 18) + '</span><input class="ov" type="date" id="' + id + '" value="' + val + '"></div>';
  };
  UI.rowText = function (label, id, val, ph, list, mode) {
    return '<div class="row"><label class="l" for="' + id + '">' + label + '</label><input class="inl" id="' + id + '" type="text" ' + (mode ? 'inputmode="' + mode + '" ' : '') + 'value="' + UI.esc(val || '') + '" placeholder="' + (ph || '') + '"' + (list ? ' list="' + list + '"' : '') + ' autocomplete="off"></div>';
  };
  UI.rowTog = function (label, key, on, sub) {
    return '<div class="row" data-tog="' + key + '" role="switch" aria-checked="' + (on ? 'true' : 'false') + '"><span class="l">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</span><span class="tog' + (on ? ' on' : '') + '"><i></i></span></div>';
  };
  UI.isPay = function (a) { return a.payment !== undefined ? !!a.payment : ['monthly', 'annual', 'reserve'].indexOf(a.pot) >= 0; };
  UI.potNames = { monthly: 'الشهري', annual: 'السنوي', reserve: 'الاحتياط', jars: 'الحصالات', future: 'المستقبل', loans: 'السلف' };
  UI.accOpts = function (pots, payOnly) {
    var order = { monthly: 1, annual: 2, reserve: 3, jars: 4, future: 5, loans: 6 };
    return UI.st.accounts.filter(function (a) { return !a.archived && (!pots || pots.indexOf(a.pot) >= 0) && (!payOnly || UI.isPay(a)); }).sort(function (a, b) { return (order[a.pot] || 9) - (order[b.pot] || 9); }).map(function (a) { return { v: a.id, t: a.name }; });
  };
  /* رصيد الحساب الآن للعرض بجانب اسمه: محفظة العملة بعملتها، وغيرها بالريال */
  UI.balText = function (id) {
    var a = E.account(UI.st, id); if (!a) return '';
    if (a.cur && a.cur !== 'SAR' && E.fxState) return UI.f2(E.fxState(UI.st, id).units) + ' ' + a.cur;
    return UI.f2(E.riyal(E.balances(UI.st)[id] || 0));
  };
  /* قائمة الدفع: مصادر الدفع، ومعها الحساب المختار في العملية وإن لم يكن مصدر دفع */
  UI.payOpts = function (cur) {
    var l = UI.accOpts(null, true), a = cur && !l.some(function (o) { return o.v === cur; }) && UI.st.accounts.filter(function (x) { return x.id === cur; })[0];
    if (a) l.push({ v: a.id, t: a.name });
    return l;
  };
  UI.accOptsBal = function () { return UI.accOpts().map(function (o) { o.bal = UI.balText(o.v); return o; }); };
  UI.annualTotal = function () { return Math.round((UI.st.settings.annualTransfer || 0) * 12 * 100) / 100; };
  /* متجر أو جهة خدمات: لا تزحم قوائم السلف والمالكين */
  UI.isVendorParty = function (p) { return p.ptype === 'shop' || p.ptype === 'service'; };
  UI.personOpts = function () { return [{ v: '', t: '— اختر —' }].concat(UI.st.people.filter(function (p) { return !UI.isVendorParty(p); }).map(function (p) { return { v: p.id, t: p.name }; })).concat([{ v: '__new', t: '＋ شخص أو جهة جديدة…' }]); };
  UI.toast = function (t, undo) {
    var e = document.getElementById('toast'); e.textContent = t; e.className = undo ? 'u' : ''; UI.undoFn = undo || null;
    if (undo) { var b = document.createElement('button'); b.className = 'tundo'; b.dataset.act = 'toastUndo'; b.textContent = 'تراجع'; e.appendChild(b); }
    e.hidden = false; clearTimeout(UI.toast.t); UI.toast.t = setTimeout(function () { e.hidden = true; UI.undoFn = null; }, undo ? 7000 : 2200);
  };
  UI.itemName = function (id) { var i = E.item(UI.st, id); return i ? i.name : '—'; };
  UI.accName = function (id) { var a = E.account(UI.st, id); return a ? a.name : '—'; };
  UI.personName = function (id) { var p = E.byId(UI.st.people, id); return p ? p.name : '—'; };
  UI.potLabel = { monthly: 'شهري', annual: 'سنوي', offBudget: 'خارج الميزانية' };

  /* ---------- التنقل والحفظ ---------- */
  /* M11: يُحفظ موضع التمرير عند الدخول لصفحة فرعية ويُستعاد عند الرجوع */
  UI.keepScroll = function () { var b = document.querySelector('#app .body'); UI.cur.sy = window.scrollY; UI.cur.by = b ? b.scrollTop : 0; };
  UI.restore = function () { var b = document.querySelector('#app .body'); if (b) b.scrollTop = UI.cur.by || 0; window.scrollTo(0, UI.cur.sy || 0); };
  UI.go = function (name, p) { UI.keepScroll(); UI.cur.dirty = !!(UI.dirtyNow && UI.dirtyNow()); UI.stack.push(UI.cur); UI.cur = { name: name, p: p || {} }; UI.render(); window.scrollTo(0, 0); };
  UI.back = function () { if (!UI.stack.length) return UI.home(); UI.cur = UI.stack.pop(); UI.render(); UI.restore(); };
  UI.toList = function (name) { UI.stack = [{ name: 'main', p: {} }]; UI.cur = { name: name, p: {} }; UI.D = {}; UI.render(); window.scrollTo(0, 0); };
  UI.home = function () { UI.stack = []; UI.cur = { name: 'main', p: {} }; UI.D = {}; UI.render(); window.scrollTo(0, 0); };
  UI.save = function (opts) {
    opts = opts || {}; var s = UI.st, st = UI.store, p = [];
    if (opts.ops) p.push(st.saveColl('ops', opts.ops));
    ['transfers', 'jars', 'closes', 'people', 'accounts', 'items', 'files'].forEach(function (c) { if (opts[c] || opts.all) p.push(st.saveColl(c, s[c])); });
    if (opts.settings || opts.all) p.push(st.saveSettings());
    return Promise.all(p);
  };
  /* ترتيب عمليات الشهر في الذاكرة */
  UI.sortOps = function () { UI.st.ops.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.createdAt < y.createdAt ? -1 : 1); }); };
  /* شخص من نص: يوجد بالاسم أو يُنشأ */
  /* قائمة حسابات الوجهة لتحويل معلّق: نفس وعاء الوجهة الأصلية */
  UI.trDest = function (t) {
    var pot = E.potOfAccount ? E.potOfAccount(UI.st, t.toAccountId) : null;
    var l = UI.st.accounts.filter(function (a) { return !a.archived && a.pot === pot; }); if (l.length < 2) return '';
    return '<select class="inl" id="tto_' + t.id + '">' + l.map(function (a) { return '<option value="' + a.id + '"' + (a.id === (UI.D['tto_' + t.id] || t.toAccountId) ? ' selected' : '') + '>' + UI.esc(a.name) + '</option>'; }).join('') + '</select>';
  };
  /* حسابات المصدر لتحويل معلّق: نفس وعاء المصدر. من البنك: نص فقط */
  UI.trSrc = function (t) {
    if (!t.fromAccountId) return '<span class="one">البنك</span>';
    var pot = E.potOfAccount(UI.st, t.fromAccountId), l = UI.st.accounts.filter(function (a) { return !a.archived && a.pot === pot; });
    if (l.length < 2) return '<span class="one">' + UI.esc(UI.accName(t.fromAccountId)) + '</span>';
    return '<select class="inl" id="tfr_' + t.id + '">' + l.map(function (a) { return '<option value="' + a.id + '"' + (a.id === (UI.D['tfr_' + t.id] || t.fromAccountId) ? ' selected' : '') + '>' + UI.esc(a.name) + '</option>'; }).join('') + '</select>';
  };
  UI.potCls = function (it) { return it ? (it.pot === 'annual' ? ' pot-annual' : it.pot === 'offBudget' ? ' pot-off' : ' pot-monthly') : ''; };
  UI.potPill = function (it) { return it ? '<span class="potpill">' + (it.pot === 'annual' ? 'سنوي' : it.pot === 'offBudget' ? 'خارج الميزانية' : 'شهري') + '</span>' : ''; };
  UI.FAMILY_ITEMS = ['مصروف عائلة', 'العائلة', 'صندوق الإخوة', 'العطاء'];
  UI.personFromName = function (name) {
    name = (name || '').trim(); if (!name) return null;
    var p = UI.st.people.filter(function (x) { return x.name === name; })[0];
    if (!p) { p = { id: E.newId('pe'), name: name, isFamily: false }; UI.st.people.push(p); }
    return p;
  };
  UI.askPerson = function () { var n = prompt('اسم الشخص أو الجهة'); if (!n || !n.trim()) return null; var p = UI.personFromName(n); UI.save({ people: true }); return p.id; };
  /* ما يظهر في «سدّد»: الفاتورة غير المسددة فوراً، والدين النقدي عند حلول موعده */
  UI.payNow = function (d) { return d.outstanding > 0 && (d.debt.debtKind === 'goods' || (!!d.debt.dueDate && d.debt.dueDate <= UI.today())); };
  UI.badgeCount = function () {
    var s = UI.st, n = E.pendingTransfers(s).length;
    n += E.debts(s).filter(function (d) { return UI.payNow(d); }).length;
    return n + UI.reminders().length;
  };
  UI.closeDue = function () {
    var s = UI.st, t = UI.today(), ym = E.monthOf(t), N = E.daysInMonth(ym), d = E.dayOf(t), tgt = null;
    if (d >= N) tgt = ym; else if (d <= 5) tgt = UI.shiftMonth(ym, -1);
    if (!tgt || tgt < E.monthOf(s.settings.systemStart) || E.closeOf(s, tgt)) return null;
    return tgt;
  };
  UI.reminders = function () {
    var s = UI.st, out = [], m = E.monthOf(UI.today());
    var ch = s.items.filter(function (i) { return i.key === 'charity' && !i.archived; })[0];
    if (ch && UI.today().slice(8) >= '15' && !s.ops.some(function (o) { return !o.voided && o.itemId === ch.id && E.monthOf(o.date) === m; }) && !(s.settings.dismissed || {})['charity' + m]) out.push({ key: 'charity' + m, text: 'الصدقة لم تُسجَّل هذا الشهر' });
    var T = UI.yearSetup && UI.yearSetup(), td = UI.today();
    if (T && !UI.budgetLocked(T) && (td.slice(5, 7) === '12' || td.slice(5, 7) === '01') && !(s.settings.dismissed || {})['budget' + T]) out.push({ key: 'budget' + T, text: 'ميزانية ' + T + ' لم تُعتمد بعد', go: 'budgetWindow' });
    if (UI.carReminders) out = out.concat(UI.carReminders());
    return out;
  };
  UI.backupAge = function () {
    var le = UI.st.settings.lastExport; if (!le) return { days: null, cls: 'r', text: 'لم تُصدَّر نسخة بعد' };
    var L = new Date(le), ymd = L.getFullYear() + '-' + String(L.getMonth() + 1).padStart(2, '0') + '-' + String(L.getDate()).padStart(2, '0');
    var d = Math.max(0, Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(ymd + 'T00:00:00Z')) / 86400000)); /* بالأيام التقويمية لا بالساعات */
    return { days: d, cls: d >= 3 ? 'r' : d >= 1 ? '' : 'g', text: d < 1 ? 'نُسخت اليوم' : 'لم تُنسخ منذ ' + UI.ar(d) + (d === 1 ? ' يوم' : d === 2 ? ' يومين' : ' أيام') };
  };
  /* معاينة الأثر دون حفظ */
  UI.preview = function (input) {
    var s = UI.st, r = E.create(s, input);
    if (!r.ok) return null;
    var before = E.dailyNumber(s, input.date), n0 = s.ops.length, t0 = s.transfers.length;
    r.ops.forEach(function (o) { s.ops.push(o); }); r.transfers.forEach(function (t) { s.transfers.push(t); });
    var after = E.dailyNumber(s, input.date);
    s.ops.length = n0; s.transfers.length = t0;
    return { before: before, after: after, r: r };
  };
})();
