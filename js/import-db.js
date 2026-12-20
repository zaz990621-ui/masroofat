/* استيراد Daily Budget (CSV) على الجوال: يقرأ الملف محلياً، يطابق أزواج التعويض، ويعرض مطابقة قبل الاعتماد */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var CATMAP = { Groceries: 'مقاضي', Household: 'مقاضي', Drinks: 'مطاعم', Restaurant: 'مطاعم', Socializing: 'مطاعم', Fuel: 'بنزين', Transportation: 'تنقل' };
  var KW = [['applns', 'البيت'], ['carmnt', 'السيارات'], ['elec', 'الفواتير'], ['gift', 'العائلة'], ['groc', 'التموين الكبير'], ['rest', 'الترفيه'], ['gen', 'متفرقات']];

  function csvRows(t) {
    var rows = [], row = [], f = '', q = false, i, c;
    t = t.replace(/^\uFEFF/, '');
    for (i = 0; i < t.length; i++) {
      c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function isoDate(s) { var p = String(s).trim().split('/'); if (p.length !== 3) return null; var y = Number(p[2]); if (y < 100) y += 2000; var pad = function (n) { return (n < 10 ? '0' : '') + n; }; return y + '-' + pad(Number(p[0])) + '-' + pad(Number(p[1])); }
  UI.dbParse = function (text) {
    var rs = csvRows(text), h = rs[0] ? rs[0].map(function (x) { return x.trim().toLowerCase(); }) : [], ix = { id: h.indexOf('id'), date: h.indexOf('date'), note: h.indexOf('note'), cat: h.indexOf('category'), amt: h.indexOf('amount') };
    if (ix.id < 0 || ix.date < 0 || ix.cat < 0 || ix.amt < 0) return null;
    var out = [];
    rs.slice(1).forEach(function (r) {
      var d = isoDate(r[ix.date]), a = parseFloat(String(r[ix.amt]).replace(/,/g, ''));
      if (d && !isNaN(a)) out.push({ id: (r[ix.id] || '').trim(), date: d, note: (ix.note >= 0 ? r[ix.note] : '') || '', cat: (r[ix.cat] || '').trim(), amt: Math.round(a * 100) / 100 });
    });
    return out;
  };
  function payer(note) { var w = note.trim().toLowerCase().split(/\s+/)[0] || ''; return w === 'rc' ? 'acc_card' : w === 'r' ? 'acc_cur' : null; }
  function reimb(note) { var w = note.trim().toLowerCase().split(/\s+/)[0] || ''; return w === 'r-exp' ? 'annual' : w === 'rsav' ? 'reserve' : null; }
  function itemId(name) { var i = UI.st.items.filter(function (x) { return x.name === name && !x.archived; })[0]; return i ? i.id : ''; }

  /* يبني الخطة من الصفوف واختيارات المستخدم */
  UI.dbPlan = function (rows, D) {
    var cs = function (a) { return Math.round(a * 100); }, used = {}, pairs = [], rates = {}, skipped = [], unmatched = [], singles = [], exist = {};
    UI.st.ops.forEach(function (o) { if (o.srcId) exist[o.srcId] = 1; });
    var sys = UI.st.settings.systemStart;
    rows.forEach(function (r, i) { r.i = i; });
    rows.forEach(function (r) {
      if (r.cat === '---') { var m = r.date.slice(0, 7); if (!rates[m]) rates[m] = r.amt; used[r.i] = 1; }
    });
    rows.forEach(function (r) {
      if (used[r.i] || r.amt <= 0) return;
      var rk = reimb(r.note), isRef = /^rc\s+refund/i.test(r.note.trim());
      if (!rk && !isRef) return;
      var m = rows.filter(function (x) { return !used[x.i] && x.i !== r.i && x.amt < 0 && x.date === r.date && cs(-x.amt) === cs(r.amt) && payer(x.note); })[0];
      if (!m) { unmatched.push(r); used[r.i] = 1; return; }
      used[r.i] = 1; used[m.i] = 1;
      if (isRef) { skipped.push({ a: r, b: m, why: 'مرتجع ثم تحويل للادخار: يصافي نفسه' }); return; }
      var low = r.note.toLowerCase(), def = ''; KW.some(function (k) { if (low.indexOf(k[0]) >= 0) { def = k[1]; return true; } }); if (!def) def = 'متفرقات';
      pairs.push({ r: r, m: m, rk: rk, key: 'pi_' + pairs.length, def: itemId(def) });
    });
    rows.forEach(function (r) {
      if (used[r.i]) return;
      if (r.amt > 0) { unmatched.push(r); return; }
      var who = payer(r.note);
      singles.push({ r: r, acc: who || 'acc_card', cat: r.cat });
    });
    var cats = {}; singles.forEach(function (s) { cats[s.cat] = (cats[s.cat] || 0) + 1; });
    var ops = [];
    pairs.forEach(function (p) {
      var id = (D && D[p.key]) || p.def; if (!id) return;
      ops.push({ kind: 'expense', amount: -p.m.amt, date: p.m.date, itemId: id, accountId: payer(p.m.note), note: 'DB ' + p.m.id + '/' + p.r.id + ': ' + p.m.note + ' + ' + p.r.note, isExceptional: p.rk === 'reserve', srcId: p.m.id, done: true });
    });
    singles.forEach(function (s) {
      var id = (D && D['cm_' + s.cat]) || itemId(CATMAP[s.cat] || 'أخرى'); if (!id) return;
      ops.push({ kind: 'expense', amount: -s.r.amt, date: s.r.date, itemId: id, accountId: s.acc, note: 'DB ' + s.r.id + ': ' + s.r.note, srcId: s.r.id });
    });
    ops = ops.filter(function (o) { return !exist[o.srcId] && o.date >= sys; });
    return { pairs: pairs, singles: singles, skipped: skipped, unmatched: unmatched, rates: rates, cats: cats, ops: ops };
  };
  /* يطبّق الخطة على نسخة (للمعاينة) أو على الحالة الحقيقية */
  UI.dbApply = function (st, plan) {
    var res = { errors: [], ops: [], transfers: [] };
    Object.keys(plan.rates).forEach(function (m) { if (m >= E.monthOf(st.settings.systemStart)) { st.settings.dailyRates = st.settings.dailyRates || {}; st.settings.dailyRates[m] = plan.rates[m]; } });
    plan.ops.forEach(function (o) {
      var input = Object.assign({}, o); delete input.done;
      var r = E.create(st, input); if (!r.ok) { res.errors.push(o.srcId + ': ' + r.errors.join('، ')); return; }
      E.commit(st, r); res.ops = res.ops.concat(r.ops);
      r.transfers.forEach(function (t) { if (o.done) E.markDone(st, t.id, o.date); });
      res.transfers = res.transfers.concat(r.transfers);
    });
    return res;
  };

  S.importDBOld = function () {
    var D = UI.D, h = '';
    if (!D.dbrows) {
      h += '<div class="card" style="font-size:14px;color:#5b6475">اختر ملف CSV من Daily Budget. يُقرأ الملف على جوالك فقط ولا يُرفع إلى أي مكان. ستظهر لك مطابقة الأرقام وقائمة التصنيف قبل أي اعتماد.</div><button class="cta" data-act="pickDB">اختيار الملف</button><input type="file" id="dbfile" accept=".csv,text/csv,text/plain" hidden>';
      return UI.page('استيراد Daily Budget', h);
    }
    var plan = UI.dbPlan(D.dbrows, D), sim = JSON.parse(JSON.stringify(UI.st)), ap = UI.dbApply(sim, plan);
    var last = D.dbrows.reduce(function (m, r) { return r.date > m ? r.date : m; }, ''), expected = D.dbrows.filter(function (r) { return r.date >= UI.st.settings.systemStart; }).reduce(function (t, r) { return t + r.amt; }, 0);
    var dn = E.dailyNumber(sim, last), appNum = dn.ok ? dn.number : null, okm = appNum != null && Math.abs(appNum - expected) < 0.005;
    h += UI.err() + '<div class="card" style="border:2px solid ' + (okm ? '#2e9e5b' : '#d9822b') + '"><div style="display:flex;justify-content:space-between"><span>الرقم المتوقع من الملف (' + UI.dateShort(last) + ')</span><b>' + f2(expected) + '</b></div><div style="display:flex;justify-content:space-between"><span>الرقم في التطبيق بعد الاستيراد</span><b>' + (appNum == null ? '—' : f2(appNum)) + '</b></div><div style="margin-top:6px;font-size:14px;color:' + (okm ? '#1e7a43' : '#a85a10') + '">' + (okm ? 'تطابق كامل ✓' : 'لا يتطابق: راجع التصنيف أو الصفوف غير المطابقة أدناه') + '</div></div>';
    h += '<div style="font-size:14px;color:#5b6475;margin:6px 0">' + UI.ar(plan.ops.length) + ' عملية جاهزة · ' + UI.ar(plan.pairs.length) + ' زوج تعويض · اليومية: ' + Object.keys(plan.rates).map(function (m) { return UI.monthName(m).split(' ')[0] + ' ' + f2(plan.rates[m]); }).join('، ') + '</div>';
    var monthly = UI.st.items.filter(function (i) { return i.pot === 'monthly' && !i.archived; }).map(function (i) { return { v: i.id, t: i.name }; });
    h += '<div class="sect">تصنيف فئات Daily Budget</div>';
    Object.keys(plan.cats).forEach(function (c) { var d = D['cm_' + c] || itemId(CATMAP[c] || 'أخرى'); h += UI.rowSel(c + ' (' + UI.ar(plan.cats[c]) + ')', 'cm_' + c, monthly, d); });
    if (plan.pairs.length) {
      var all = UI.st.items.filter(function (i) { return (i.pot === 'annual' || i.pot === 'monthly') && !i.archived; }).map(function (i) { return { v: i.id, t: i.name }; });
      h += '<div class="sect">أزواج التعويض (تصير عملية واحدة)</div>';
      plan.pairs.forEach(function (p) { h += UI.rowSel(UI.dateShort(p.m.date) + ' · ' + f2(-p.m.amt) + ' · ' + (p.rk === 'annual' ? 'من السنوي' : 'من الاحتياط'), p.key, all, D[p.key] || p.def, esc(p.r.note + ' / ' + p.m.note)); });
    }
    if (plan.skipped.length) { h += '<div class="sect">تُركت لأنها تصافي نفسها</div>'; plan.skipped.forEach(function (s) { h += '<div class="item"><span>' + esc(s.a.note) + ' ↔ ' + esc(s.b.note) + '<div class="s">' + UI.dateShort(s.a.date) + ' · ' + f2(s.a.amt) + ' · ' + s.why + '</div></span></div>'; }); }
    if (plan.unmatched.length) { h += '<div class="sect" style="color:#a12626">صفوف لم أستطع مطابقتها (لن تُستورد)</div>'; plan.unmatched.forEach(function (r) { h += '<div class="item"><span>' + esc(r.note) + ' · ' + esc(r.cat) + '<div class="s">' + UI.dateShort(r.date) + ' · ' + f2(r.amt) + '</div></span></div>'; }); }
    if (ap.errors.length) h += '<div class="err">' + ap.errors.map(esc).join('<br>') + '</div>';
    return UI.page('استيراد Daily Budget', h, plan.ops.length ? '<button class="cta" data-act="doImportDB">اعتماد الاستيراد</button>' : '');
  };
  S.importDB = function () { return UI.page('استيراد Daily Budget', '<div class="card">أُوقف هذا الاستيراد: كان يصنّف العمليات بجدول فئات خاص به ويتجاهل الفورمز. الأرشيف يُحمَّل من ملفي «تهجير موحد» المعتمدين، والإدخال الجديد من التطبيق مباشرة.</div>'); };
  UI.extra.pickDB = function () { var f = document.getElementById('dbfile'); if (f) f.click(); };
  UI.extra.dbFile = function (f) {
    if (!f) return; var rd = new FileReader();
    rd.onload = function () { var rows = UI.dbParse(String(rd.result)); if (!rows || !rows.length) { UI.cur.err = ['الملف ليس بصيغة Daily Budget المتوقعة (ID, Date, Note, Category, Amount)']; return UI.render(); } UI.cur.err = null; UI.D = { dbrows: rows }; UI.render(); };
    rd.readAsText(f);
  };
  UI.extra.doImportDB = function () {
    var D = UI.D, plan = UI.dbPlan(D.dbrows, D); if (!plan.ops.length) return;
    if (!confirm('استيراد ' + plan.ops.length + ' عملية؟ يمكن إلغاء أي عملية لاحقاً من السجل.')) return;
    var r = UI.dbApply(UI.st, plan); UI.sortOps();
    UI.st.settings.imports = UI.st.settings.imports || {}; UI.st.settings.imports.DB = new Date().toISOString();
    UI.save({ ops: r.ops, transfers: 1, settings: 1 }).then(function () { UI.toast('تم الاستيراد: ' + r.ops.length + ' عملية' + (r.errors.length ? ' (مع ' + r.errors.length + ' خطأ)' : '')); UI.home(); });
  };
})();
