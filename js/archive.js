/* الأرشيف (ما قبل بداية النظام): مخزن منفصل لا يمس الأرصدة ولا الأرقام اليومية.
   استيراد من ملفي «تهجير موحد» (العمليات + أسطر التفاصيل) ثم الأوصاف من خام الديلي والفورمز، كله على الجوال. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  UI.A = { year: 'all', view: 'items', item: '', q: '', kinds: 'exp' };
  var YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

  function csv(t) {
    var rows = [], row = [], f = '', q = false, i, c; t = String(t).replace(/^\uFEFF/, '');
    for (i = 0; i < t.length; i++) { c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') rows.push(row); row = []; }
      else f += c; }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  UI.arcCsv = csv;
  function num(s) { var n = parseFloat(String(s == null ? '' : s).replace(/[,\s]/g, '')); return isNaN(n) ? null : Math.round(n * 100) / 100; }
  function isoAny(s) {
    s = String(s || '').trim(); var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (m) { var y = Number(m[3]); if (y < 100) y += 2000; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
    return null;
  }
  function days(a, b) { return Math.abs((new Date(a) - new Date(b)) / 864e5); }

  /* ---------- قراءة ملفات التهجير ---------- */
  var OPS_COLS = { id: 'المعرّف', src: 'المصدر', date: 'التاريخ', amount: 'المبلغ', kind: 'النوع', item: 'البند', tag: 'الوسم', car: 'السيارة', pay: 'حساب الدفع', split: 'تقسيم الدفع',
    conf: 'الثقة الإجمالية', itemSrc: 'مصدر البند', payConf: 'ثقة الحساب', note: 'ملاحظات', an: 'رقم AN', dbNeg: 'رقم DB السالب', dbPos: 'رقم DB الموجب', match: 'المطابقة',
    rawNote: 'المكتوب الخام', rawCat: 'الفئة الخام / البند القديم', sub1: 'تفريع 1', sub2: 'تفريع 2', docOnly: 'توثيق فقط', arch: 'يدخل الأرشيف', sup: 'حساب الدعم', supAmt: 'مبلغ الدعم', img: 'رابط صورة', img2: 'رابط صورة 2', file: 'رابط ملف' };
  var LINE_COLS = { parent: 'العملية الأم (AN)', id: 'رقم السطر (DB)', date: 'التاريخ', amount: 'مبلغ السطر', rawCat: 'فئة DB الخام', item: 'البند عند التطبيق', pay: 'حساب الدفع', rawNote: 'المكتوب الخام' };
  function cols(h, map) { var ix = {}, ok = true; Object.keys(map).forEach(function (k) { ix[k] = h.indexOf(map[k]); if (ix[k] < 0 && ['arch', 'sup', 'supAmt', 'img', 'img2', 'file'].indexOf(k) < 0) ok = false; }); return ok ? ix : null; }
  /* يتعرف على نوع الملف من عناوينه */
  UI.arcParse = function (text) {
    var rs = csv(text); if (!rs.length) return null; var h = rs[0].map(function (x) { return x.trim(); });
    var ix = cols(h, OPS_COLS), g;
    if (ix) {
      var out = [];
      rs.slice(1).forEach(function (r) {
        var d = isoAny(r[ix.date]), a = num(r[ix.amount]); if (!d || a == null) return;
        var o = { id: (r[ix.id] || '').trim(), date: d, year: Number(d.slice(0, 4)), amount: a }; if (!o.id) return;
        ['src', 'kind', 'item', 'tag', 'car', 'pay', 'split', 'conf', 'itemSrc', 'payConf', 'note', 'an', 'dbNeg', 'dbPos', 'match', 'rawNote', 'rawCat', 'sub1', 'sub2'].forEach(function (k) { o[k] = (r[ix[k]] || '').trim(); });
        o.docOnly = !!(r[ix.docOnly] || '').trim(); if (ix.sup >= 0) { o.sup = (r[ix.sup] || '').trim(); var sa = num(r[ix.supAmt]); o.supAmt = (ix.supAmt >= 0 && (r[ix.supAmt] || '').trim() && sa != null) ? sa : null; } ['img', 'img2', 'file'].forEach(function (k) { var u = ix[k] >= 0 ? (r[ix[k]] || '').trim() : ''; if (/^https?:\/\//i.test(u)) o[k] = u; }); o.inArchive = ix.arch < 0 ? true : /^(1|true|نعم)$/i.test((r[ix.arch] || '').trim());
        out.push(o);
      });
      return { type: 'ops', rows: out, hasSup: ix.sup >= 0, hasLinks: ix.img >= 0 || ix.file >= 0 };
    }
    g = cols(h, LINE_COLS);
    if (g) {
      var ls = [];
      rs.slice(1).forEach(function (r) { var a = num(r[g.amount]), d = isoAny(r[g.date]); if (!d || a == null) return;
        ls.push({ parent: (r[g.parent] || '').trim(), id: (r[g.id] || '').trim(), date: d, amount: a, rawCat: (r[g.rawCat] || '').trim(), item: (r[g.item] || '').trim(), pay: (r[g.pay] || '').trim(), rawNote: (r[g.rawNote] || '').trim() }); });
      return { type: 'lines', rows: ls };
    }
    return null;
  };

  /* يبني الأرشيف من الصفوف والأسطر ويتحقق من سلامته */
  UI.arcBuild = function (ops, lines) {
    var byId = {}, errs = [], dup = {}, kept = [];
    ops.forEach(function (o) { if (!o.inArchive) return; if (byId[o.id]) { dup[o.id] = 1; return; } o.lines = []; byId[o.id] = o; kept.push(o); });
    lines.forEach(function (l) { var p = byId[l.parent]; if (p) p.lines.push({ id: l.id, date: l.date, amount: l.amount, rawCat: l.rawCat, item: l.item, pay: l.pay, rawNote: l.rawNote }); });
    kept.forEach(function (o) {
      if (o.lines.length) { var s = Math.round(o.lines.reduce(function (t, l) { return t + l.amount * 100; }, 0)); if (Math.abs(s - Math.round(o.amount * 100)) > 1) errs.push(o.id + ': مجموع الأسطر ' + f2(s / 100) + ' لا يساوي المبلغ ' + f2(o.amount)); }
    });
    Object.keys(dup).forEach(function (k) { errs.push('معرّف مكرر في الملف: ' + k); });
    var orphan = lines.filter(function (l) { return !byId[l.parent]; }).length; if (orphan) errs.push(orphan + ' سطر بلا عملية أم');
    return { ops: kept, errors: errs, skippedLive: ops.length - kept.length };
  };
  var EXP = { 'مصروف': 1, 'استرداد': -1 };
  UI.arcTotals = function (ops) { var t = {}; ops.forEach(function (o) { var s = EXP[o.kind]; if (!s) return; t[o.year] = Math.round(((t[o.year] || 0) + s * o.amount) * 100) / 100; }); return t; };

  /* ---------- استيراد الأرشيف ---------- */
  S.importArchive = function () {
    var D = UI.D, h = UI.err();
    if (!D.arcFiles) {
      h += '<div class="card" style="font-size:14px;color:#5b6475">اختر الملفين معاً من الشيتين «العمليات» و«أسطر التفاصيل» في ملف «تهجير موحد» (من جوجل شيتس: ملف ← تنزيل ← CSV، مرة لكل شيت). يُقرآن على جوالك فقط، ويُحفظ الأرشيف منفصلاً فلا يغيّر أرصدتك ولا أرقامك اليومية.</div><button class="cta" data-act="pickArc">اختيار الملفين</button><input type="file" id="arcfiles" accept=".csv,text/csv,text/plain" multiple hidden>';
      return UI.page('استيراد الأرشيف', h);
    }
    var b = D.arcFiles, tot = UI.arcTotals(b.ops), cnt = {}; b.ops.forEach(function (o) { cnt[o.conf] = (cnt[o.conf] || 0) + 1; });
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>عمليات الأرشيف</span><b>' + UI.ar(b.ops.length) + '</b></div><div style="display:flex;justify-content:space-between"><span>أسطر التفاصيل</span><b>' + UI.ar(b.ops.reduce(function (t, o) { return t + o.lines.length; }, 0)) + '</b></div>' +
      '<div style="display:flex;justify-content:space-between"><span>عمليات تُركت (من ١ ديسمبر ٢٠٢٦ فصاعداً)</span><b>' + UI.ar(b.skippedLive) + '</b></div></div>';
    h += '<div class="sect">صافي المصروف في كل سنة (يجب أن يطابق الملف)</div>';
    YEARS.forEach(function (y) { if (tot[y] != null) h += '<div class="row"><span class="l">' + UI.ar(y) + '</span><span class="v">' + f2(tot[y]) + '</span></div>'; });
    h += '<div class="sect">درجات الثقة</div>';
    ['مؤكد', 'قاعدة', 'تقدير', 'ناقص'].forEach(function (k) { if (cnt[k]) h += '<div class="row"><span class="l">' + k + '</span><span class="v">' + UI.ar(cnt[k]) + '</span></div>'; });
    var ex = UI.st.archive.length; if (ex) h += '<div class="card" style="font-size:13px;color:#8a4b00">يوجد أرشيف سابق (' + UI.ar(ex) + ' عملية). الاعتماد يستبدله بالكامل، والأوصاف تُستورد بعده من جديد.</div>';
    if (b.errors.length) h += '<div class="err">' + b.errors.slice(0, 12).map(esc).join('<br>') + (b.errors.length > 12 ? '<br>… و' + UI.ar(b.errors.length - 12) + ' أخرى' : '') + '</div>';
    return UI.page('استيراد الأرشيف', h, (b.errors.length ? '' : '<button class="cta" data-act="doImportArchive">اعتماد الأرشيف</button>') + '<button class="cta sec" data-act="resetArc">اختيار ملفات أخرى</button>');
  };
  UI.extra.resetArc = function () { UI.D = {}; UI.render(); };
  UI.extra.resetDesc = function () { UI.D = {}; UI.render(); };
  UI.extra.pickArc = function () { var f = document.getElementById('arcfiles'); if (f) f.click(); };
  UI.extra.arcFiles = function (files) {
    if (!files || !files.length) return; var texts = [], n = 0, list = Array.prototype.slice.call(files);
    list.forEach(function (f, i) { var rd = new FileReader(); rd.onload = function () { texts[i] = String(rd.result); if (++n === list.length) done(); }; rd.readAsText(f); });
    function done() {
      var ops = null, lines = [];
      texts.forEach(function (t) { var p = UI.arcParse(t); if (!p) return; if (p.type === 'ops') ops = (ops || []).concat(p.rows); else lines = lines.concat(p.rows); });
      if (!ops || !ops.length) { UI.cur.err = ['لم أجد شيت «العمليات». اختر ملف CSV الخاص به (وملف «أسطر التفاصيل» معه).']; return UI.render(); }
      UI.cur.err = null; UI.D = { arcFiles: UI.arcBuild(ops, lines) }; UI.render();
    }
  };
  UI.extra.doImportArchive = function () {
    var b = UI.D.arcFiles; if (!b || b.errors.length) return;
    if (!confirm('حفظ ' + b.ops.length + ' عملية في الأرشيف؟ لا يتغير شيء في أرصدتك.')) return;
    var old = UI.st.archive.map(function (o) { return o.id; });
    UI.st.archive = b.ops;
    UI.store.deleteIds('archive', old).then(function () { return UI.store.saveColl('archive', UI.st.archive); }).then(function () {
      UI.st.settings.imports = UI.st.settings.imports || {}; UI.st.settings.imports.Archive = new Date().toISOString(); return UI.save({ settings: 1 });
    }).then(function () { UI.toast('حُفظ الأرشيف: ' + b.ops.length + ' عملية'); UI.home(); });
  };


  /* ---------- تحديث «الدعم» في الأرشيف الموجود (دون المساس بالأوصاف) ---------- */
  S.archiveSupport = function () {
    var D = UI.D, h = UI.err();
    if (!D.supRes) {
      var have = UI.st.archive.filter(function (o) { return o.sup !== undefined; }).length;
      h += '<div class="card" style="font-size:14px;color:#5b6475">يضيف إلى الأرشيف الموجود من شيت «العمليات» في ملف «تهجير موحد» (CSV): عمودي «حساب الدعم» و«مبلغ الدعم» (به يُعرف ما موّله السنوي exp وما موّله الادخار)، وروابط الصور والملفات (تظهر في تفاصيل العملية). لا يغيّر الأوصاف ولا المبالغ ولا الأرصدة، ويقرأ الملف على جوالك فقط.</div><div class="row"><span class="l">عمليات الأرشيف التي فيها الدعم الآن</span><span class="v">' + UI.ar(have) + ' من ' + UI.ar(UI.st.archive.length) + '</span></div><div class="row"><span class="l">وفيها صورة أو ملف الآن</span><span class="v">' + UI.ar(UI.st.archive.filter(function (o) { return o.img || o.file; }).length) + '</span></div><button class="cta" data-act="pickSup">اختيار ملف «العمليات»</button><input type="file" id="supfile" accept=".csv,text/csv,text/plain" hidden>';
      return UI.page('تحديث بيانات الأرشيف', h);
    }
    var r = D.supRes;
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>تطابقت وتُحدَّث</span><b>' + UI.ar(r.ok.length) + '</b></div><div style="display:flex;justify-content:space-between"><span>مموّلة من السنوي (exp)</span><b>' + UI.ar(r.exp) + '</b></div><div style="display:flex;justify-content:space-between"><span>لها صورة أو ملف</span><b>' + UI.ar(r.lnk || 0) + '</b></div><div style="display:flex;justify-content:space-between"><span>عمليات التطبيق (ديسمبر) لها مرفقات</span><b>' + UI.ar((r.live || []).length) + '</b></div><div style="display:flex;justify-content:space-between"><span>غير موجودة في الأرشيف</span><b>' + UI.ar(r.miss) + '</b></div><div style="display:flex;justify-content:space-between"><span>تاريخ أو مبلغ مختلف (تُترك)</span><b>' + UI.ar(r.bad) + '</b></div></div>';
    if (r.bad) h += '<div class="err">يوجد ' + UI.ar(r.bad) + ' عملية بتاريخ أو مبلغ مختلف عن الأرشيف، لن تُحدَّث. تأكد أنه نفس الملف الذي استوردت منه.</div>';
    return UI.page('تحديث بيانات الأرشيف', h, ((r.ok.length || (r.live || []).length) ? '<button class="cta" data-act="doSup">تحديث ' + UI.ar(r.ok.length + (r.live || []).length) + ' عملية</button>' : '') + '<button class="cta sec" data-act="resetArc">اختيار ملف آخر</button>');
  };
  UI.extra.pickSup = function () { var f = document.getElementById('supfile'); if (f) f.click(); };
  UI.extra.supFile = function (files) {
    if (!files || !files.length) return; var rd = new FileReader();
    rd.onload = function () {
      var p = UI.arcParse(String(rd.result)), rows = p && p.type === 'ops' ? p.rows : null;
      if (!rows || !rows.length || (!p.hasSup && !p.hasLinks)) { UI.cur.err = ['الملف لا يحوي أعمدة الدعم ولا روابط المرفقات. اختر شيت «العمليات» من ملف «تهجير موحد» الأحدث.']; return UI.render(); }
      var by = {}; UI.st.archive.forEach(function (o) { by[o.id] = o; });
      var ok = [], live = [], miss = 0, bad = 0, exp = 0, lnk = 0;
      rows.forEach(function (x) {
        if (!x.inArchive) { if (x.img || x.img2 || x.file) { var lo = null, key = x.an || x.id; UI.st.ops.forEach(function (q) { if (!lo && !q.voided && q.formsId && q.formsId === key) lo = q; }); if (lo) live.push({ o: lo, img: x.img, img2: x.img2, file: x.file }); } return; } var o = by[x.id]; if (!o) { miss++; return; }
        if (o.date !== x.date || Math.round(o.amount * 100) !== Math.round(x.amount * 100)) { bad++; return; }
        ok.push({ o: o, sup: x.sup, supAmt: x.supAmt, img: x.img, img2: x.img2, file: x.file }); if (/exp$/i.test(x.sup || '')) exp++; if (x.img || x.img2 || x.file) lnk++;
      });
      UI.cur.err = null; UI.D = { supRes: { ok: ok, live: live, miss: miss, bad: bad, exp: exp, lnk: lnk } }; UI.render();
    };
    rd.readAsText(files[0]);
  };
  UI.extra.doSup = function () {
    var r = UI.D.supRes; if (!r || !(r.ok.length || (r.live || []).length)) return; var live = r.live || [];
    if (!confirm('تحديث ' + (r.ok.length + (r.live || []).length) + ' عملية (الأرشيف وعمليات التطبيق)؟ لا يتغير شيء في الأوصاف ولا الأرصدة.')) return;
    r.ok.forEach(function (x) { if (x.sup !== undefined) { x.o.sup = x.sup; x.o.supAmt = x.supAmt; } if (x.img) x.o.img = x.img; if (x.img2) x.o.img2 = x.img2; if (x.file) x.o.file = x.file; });
    live.forEach(function (x) { if (x.img) x.o.img = x.img; if (x.img2) x.o.img2 = x.img2; if (x.file) x.o.file = x.file; });
    UI.store.saveColl('archive', UI.st.archive).then(function () { return live.length ? UI.save({ ops: live.map(function (x) { return x.o; }) }) : 0; }).then(function () { UI.toast('حُدِّثت البيانات'); UI.D = {}; UI.back(); });
  };

  /* ---------- استيراد الأوصاف ---------- */
  /* ملف الديلي: عمود الوصف يُكتشف من العنوان، وإلا أكثر عمود مليء بعد الأعمدة الخمسة */
  UI.descParseDaily = function (text) {
    var rs = csv(text), h = rs[0] ? rs[0].map(function (x) { return x.trim(); }) : [], lh = h.map(function (x) { return x.toLowerCase(); });
    var ix = { id: lh.indexOf('id'), date: lh.indexOf('date'), cat: lh.indexOf('category'), amt: lh.indexOf('amount'), note: lh.indexOf('note') };
    if (ix.id < 0 || ix.date < 0 || ix.amt < 0) return null;
    var dc = -1; lh.forEach(function (x, i) { if (dc < 0 && /^(desc|description|details|memo|وصف|الوصف|تفاصيل)/.test(x)) dc = i; });
    var body = rs.slice(1);
    if (dc < 0) { var best = 0; for (var c = 0; c < h.length; c++) { if ([ix.id, ix.date, ix.cat, ix.amt, ix.note].indexOf(c) >= 0) continue; var k = body.filter(function (r) { return (r[c] || '').trim() && isNaN(Number(String(r[c]).replace(/,/g, ''))); }).length; if (k > best) { best = k; dc = c; } } }
    if (dc < 0 && ix.note >= 0) dc = ix.note; /* لا عمود وصف: الوصف هو الملاحظة الكاملة */
    var out = {}, n = 0; if (dc < 0) return { rows: out, count: 0, col: '' };
    body.forEach(function (r) { var d = (r[dc] || '').trim(); if (!d) return; var id = (r[ix.id] || '').trim(), dt = isoAny(r[ix.date]), a = num(r[ix.amt]); if (!id || !dt || a == null) return; out[id] = { desc: d, date: dt, amount: Math.abs(a) }; n++; });
    return { rows: out, count: n, col: h[dc] || ('عمود ' + (dc + 1)) };
  };
  /* ملف الفورمز الخام */
  UI.descParseForms = function (text) {
    var rs = csv(text), h = rs[0] ? rs[0].map(function (x) { return x.trim(); }) : [], ix = function (n) { return h.indexOf(n); };
    if (ix('ID') < 0 || ix('البند') < 0 || ix('القيمة') < 0) return null; var out = {}, n = 0;
    rs.slice(1).forEach(function (r) {
      var id = (r[ix('ID')] || '').trim(); if (!/^AN\d+/.test(id)) return; var item = (r[ix('البند')] || '').trim(), g = function (c) { var k = ix(c); return k >= 0 ? (r[k] || '').trim() : ''; };
      var d = [g('تفريع بند 1'), g('تفريع بند 2'), g('نوع الصيانة'), g('وصف الغرض')].filter(Boolean).join(' · '); if (!d) return;
      out[id] = { desc: d, date: isoAny(g('التاريخ')) || '', amount: Math.abs(num(g('القيمة')) || 0) }; n++;
    });
    return { rows: out, count: n };
  };
  /* ملف عام: عمودان (رقم العملية، الوصف) */
  UI.descParseSimple = function (text) {
    var rs = csv(text), h = rs[0] ? rs[0].map(function (x) { return x.trim().toLowerCase(); }) : [];
    var a = h.indexOf('id'), b = h.findIndex(function (x) { return /^(desc|description|الوصف|وصف)/.test(x); }); if (a < 0 || b < 0 || h.length > 4) return null; var out = {}, n = 0;
    rs.slice(1).forEach(function (r) { var id = (r[a] || '').trim(), d = (r[b] || '').trim(); if (id && d) { out[id] = { desc: d, date: '', amount: 0 }; n++; } }); return { rows: out, count: n };
  };
  /* يطابق الأوصاف مع الأرشيف ويتحقق من أن التصدير هو نفسه (تاريخ ومبلغ) */
  UI.descPlan = function (daily, forms, simple) {
    var plan = { ops: [], lines: [], mismatch: [], missing: 0, total: 0 }, dbd = (daily && daily.rows) || {}, fm = (forms && forms.rows) || {}, sm = (simple && simple.rows) || {};
    var okD = function (src, dt, amt, loose) { if (!src.date) return true; if (loose) return Math.abs(src.amount - amt) <= Math.max(1, amt * 0.03); return src.date === dt && Math.abs(src.amount - amt) < 0.006; };
    UI.st.archive.forEach(function (o) {
      var parts = [], bad = false;
      if (o.an && fm[o.an]) { var s = fm[o.an]; if (!s.date || (days(s.date, o.date) <= 1)) parts.push(s.desc); else { bad = true; plan.mismatch.push(o.an + ' (تاريخ مختلف)'); } }
      if (o.an && sm[o.an] && !(fm[o.an] && fm[o.an].desc)) parts.push(sm[o.an].desc);
      o.lines.forEach(function (l) { var s = dbd[l.id]; if (!s) { var m = sm[l.id]; if (m) plan.lines.push({ o: o, l: l, d: m.desc }); return; } if (okD(s, l.date, l.amount)) { if (s.desc !== l.rawNote) plan.lines.push({ o: o, l: l, d: s.desc }); } else { bad = true; plan.mismatch.push(l.id); } });
      if (!o.lines.length) {
        (o.dbNeg ? o.dbNeg.split('+') : []).forEach(function (id) {
          var s = dbd[id] || null, m = sm[id] || null;
          if (s) { var single = !o.an; if (okD(s, o.date, o.amount, !single)) { if (s.desc !== o.rawNote) parts.push(single ? s.desc : 'Daily: ' + s.desc); } else { bad = true; plan.mismatch.push(id); } }
          else if (m) parts.push(m.desc);
        });
        if (!o.dbNeg && o.src === 'DB' && dbd[o.id]) { var s2 = dbd[o.id]; if (okD(s2, o.date, o.amount)) { if (s2.desc !== o.rawNote) parts.push(s2.desc); } else { bad = true; plan.mismatch.push(o.id); } }
      }
      if (!bad && parts.length) plan.ops.push({ o: o, d: parts.join(' | ') });
    });
    plan.total = plan.ops.length + plan.lines.length;
    return plan;
  };
  S.importDesc = function () {
    var D = UI.D, h = UI.err();
    if (!UI.st.archive.length) return UI.page('استيراد الأوصاف', '<div class="card">استورد الأرشيف أولاً.</div>');
    if (!D.dfiles) {
      h += '<div class="card" style="font-size:14px;color:#5b6475">اختر ملفات الخام الأصلية معاً: تصدير Daily Budget الذي فيه الوصف، وتصدير الفورمز (إن لزم)، وأي ملف وصف إضافي (عمودان: ID وDescription). تُقرأ على جوالك فقط. لا أقبل ملفاً إلا إذا تطابق تاريخ ومبلغ صفوفه مع الأرشيف.</div><button class="cta" data-act="pickDesc">اختيار الملفات</button><input type="file" id="descfiles" accept=".csv,text/csv,text/plain" multiple hidden>';
      return UI.page('استيراد الأوصاف', h);
    }
    var p = UI.descPlan(D.dfiles.daily, D.dfiles.forms, D.dfiles.simple);
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>أوصاف عمليات</span><b>' + UI.ar(p.ops.length) + '</b></div><div style="display:flex;justify-content:space-between"><span>أوصاف أسطر تفاصيل</span><b>' + UI.ar(p.lines.length) + '</b></div>' +
      (D.dfiles.daily ? '<div style="font-size:13px;color:#5b6475;margin-top:6px">عمود وصف الديلي: ' + esc(D.dfiles.daily.col) + ' · ' + UI.ar(D.dfiles.daily.count) + ' وصف</div>' : '') + '</div>';
    if (p.mismatch.length) h += '<div class="err">' + UI.ar(p.mismatch.length) + ' صفاً لا يطابق تاريخه أو مبلغه الأرشيف فلن يُستورد وصفه (يعني أن التصدير ليس نفسه): ' + esc(p.mismatch.slice(0, 8).join('، ')) + '</div>';
    var bad = p.mismatch.length > Math.max(5, p.total * 0.02);
    if (bad) h += '<div class="err">نسبة المخالفات عالية، التصدير غالباً من تاريخ آخر. لن أسمح بالاعتماد.</div>';
    return UI.page('استيراد الأوصاف', h, (p.total && !bad ? '<button class="cta" data-act="doImportDesc">اعتماد الأوصاف</button>' : '') + '<button class="cta sec" data-act="resetDesc">اختيار ملفات أخرى</button>');
  };
  UI.extra.pickDesc = function () { var f = document.getElementById('descfiles'); if (f) f.click(); };
  UI.extra.descFiles = function (files) {
    if (!files || !files.length) return; var texts = [], n = 0, list = Array.prototype.slice.call(files);
    list.forEach(function (f, i) { var rd = new FileReader(); rd.onload = function () { texts[i] = String(rd.result); if (++n === list.length) done(); }; rd.readAsText(f); });
    function done() {
      var r = {}; texts.forEach(function (t) { var d = UI.descParseDaily(t); if (d && !r.daily) { r.daily = d; return; } var f = UI.descParseForms(t); if (f && !r.forms) { r.forms = f; return; } var s = UI.descParseSimple(t); if (s) { if (r.simple) { Object.assign(r.simple.rows, s.rows); r.simple.count += s.count; } else r.simple = s; } });
      if (!r.daily && !r.forms && !r.simple) { UI.cur.err = ['لم أتعرف على أي ملف. المطلوب: تصدير Daily Budget (ID, Date, Note, Category, Amount + عمود الوصف) أو الفورمز.']; return UI.render(); }
      UI.cur.err = null; UI.D = { dfiles: r }; UI.render();
    }
  };
  UI.extra.doImportDesc = function () {
    var D = UI.D, p = UI.descPlan(D.dfiles.daily, D.dfiles.forms, D.dfiles.simple); if (!p.total) return;
    if (!confirm('إضافة ' + p.total + ' وصفاً إلى الأرشيف؟')) return;
    var touched = {}; p.ops.forEach(function (x) { x.o.desc = x.d; touched[x.o.id] = x.o; }); p.lines.forEach(function (x) { x.l.desc = x.d; touched[x.o.id] = x.o; });
    UI.store.saveColl('archive', Object.keys(touched).map(function (k) { return touched[k]; })).then(function () { UI.toast('أُضيف ' + p.total + ' وصف'); UI.home(); });
  };

  /* ---------- عرض الأرشيف ---------- */
  function sel() {
    var A = UI.A; return UI.st.archive.filter(function (o) { return A.year === 'all' || o.year === Number(A.year); });
  }
  var BADGE = { 'تقدير': '#d9822b', 'ناقص': '#c0392b' };
  function opRow(o) {
    var b = BADGE[o.conf] ? '<span style="color:' + BADGE[o.conf] + ';font-size:12px"> · ' + o.conf + '</span>' : '';
    return '<div class="item" data-act="arcOp" data-id="' + esc(o.id) + '"><span>' + UI.dateShort(o.date) + ' · ' + esc(o.item || o.kind) + (o.tag ? ' · ' + esc(o.tag) : '') + b +
      '<div class="s">' + esc(o.desc || o.note || o.rawNote || '') + ' ' + esc(o.pay || '') + ((o.img || o.file) ? ' · 📎' : '') + (o.sup ? ' · <span style="color:' + (/exp$/i.test(o.sup) ? '#e8801a' : '#5b6475') + '">' + (/exp$/i.test(o.sup) ? 'ممّول من السنوي' : /sav$/i.test(o.sup) ? 'ممّول من الادخار' : esc(o.sup)) + '</span>' : '') + '</div></span><b>' + (o.kind === 'استرداد' ? '−' : '') + f2(o.amount) + '</b></div>';
  }

  /* ---------- دمج الأرشيف في السجل (للقراءة فقط) ---------- */
  UI.arcFind = function (q, from, to) { return (UI.st.archive || []).filter(function (o) { return o.date >= from && o.date <= to && arcMatch(o, q); }); };
  UI.arcRow = opRow;
  function arcMatch(o, q) { return !q || [o.desc, o.note, o.item, o.tag, o.rawNote, o.pay, o.id, o.an, o.car].join(' ').toLowerCase().indexOf(q.toLowerCase()) >= 0; }
  UI.archHist = function (tab, ym, yr, q) {
    var arc = UI.st.archive; if (!arc || !arc.length) return '';
    var h = '', title = function (t, n) { return '<div class="sect">' + t + (n != null ? ' · ' + UI.ar(n) : '') + '</div>'; };
    if (tab === 'annual') {
      var by = {}; arc.forEach(function (o) { if (o.year !== yr || !EXP[o.kind] || !arcMatch(o, q)) return; var k = o.item || '—'; by[k] = by[k] || { v: 0, n: 0 }; by[k].v += EXP[o.kind] * o.amount; by[k].n++; });
      var ks = Object.keys(by).sort(function (a, b) { return by[b].v - by[a].v; });
      if (ks.length) h += title('الأرشيف · ' + UI.ar(yr) + ' (للقراءة فقط)', ks.reduce(function (t, k) { return t + by[k].n; }, 0)) + '<div style="font-size:13px;color:#5b6475;margin:-4px 0 6px">كل ما صُرف في السنة بأي وعاء. ما موّله الادخار لا يدخل ميزانية السنوي أعلاه.</div>' + ks.map(function (k) { return '<div class="item" data-act="arcCell" data-y="' + yr + '" data-item="' + esc(k) + '"><span>' + esc(k) + '<div class="s">' + UI.ar(by[k].n) + ' عملية · أرشيف</div></span><b>' + f2(by[k].v) + '</b></div>'; }).join('');
    } else {
      var want = tab === 'monthly';
      var l = arc.filter(function (o) { return o.date.slice(0, 7) === ym && !!EXP[o.kind] === want && arcMatch(o, q); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (l.length) h += title('الأرشيف', l.length) + l.slice(0, 300).map(opRow).join('');
    }
    if (q) {
      var all = arc.filter(function (o) { return arcMatch(o, q); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (all.length) h += title('نتائج الأرشيف لكل السنوات', all.length) + all.slice(0, 100).map(opRow).join('') + (all.length > 100 ? '<div style="font-size:13px;color:#5b6475;margin:6px 0">أعرض أحدث ١٠٠. للمزيد: الإعدادات ← الأرشيف.</div>' : '');
    }
    return h;
  };
  /* مصروفات الأرشيف الممّولة من السنوي لسنة معيّنة (للسجل السنوي) */
  UI.arcAnnual = function (yr, q) { var arc = UI.st.archive || []; return arc.filter(function (o) { return o.year === yr && EXP[o.kind] && /exp$/i.test(o.sup || '') && arcMatch(o, q); }); };
  UI.arcRow = opRow; UI.arcSign = EXP;
  S.archive = function () {
    var A = UI.A, all = UI.st.archive, h = '';
    if (!all.length) return UI.page('الأرشيف', '<div class="card" style="font-size:14px;color:#5b6475">لا أرشيف بعد. من الإعدادات: استيراد الأرشيف.</div>');
    h += '<div class="chips">' + ['all'].concat(YEARS).map(function (y) { return '<button class="chip' + (String(A.year) === String(y) ? ' on' : '') + '" data-act="arcYear" data-y="' + y + '">' + (y === 'all' ? 'الكل' : UI.ar(y)) + '</button>'; }).join('') + '</div>';
    h += '<div class="chips"><button class="chip' + (A.view === 'items' ? ' on' : '') + '" data-act="arcView" data-v="items">البنود</button><button class="chip' + (A.view === 'matrix' ? ' on' : '') + '" data-act="arcView" data-v="matrix">البند عبر السنوات</button><button class="chip' + (A.view === 'list' ? ' on' : '') + '" data-act="arcView" data-v="list">كل العمليات</button></div>';
    var rows = sel();
    if (A.view === 'matrix') {
      var tot = {}, items = {}; all.forEach(function (o) { var s = EXP[o.kind]; if (!s || !o.item) return; items[o.item] = items[o.item] || {}; items[o.item][o.year] = Math.round(((items[o.item][o.year] || 0) + s * o.amount) * 100) / 100; });
      h += '<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:12px;min-width:100%"><tr><th style="text-align:right;padding:4px">البند</th>' + YEARS.map(function (y) { return '<th style="padding:4px">' + UI.ar(y) + '</th>'; }).join('') + '</tr>';
      Object.keys(items).sort(function (a, b) { var t = function (k) { return YEARS.reduce(function (s, y) { return s + (items[k][y] || 0); }, 0); }; return t(b) - t(a); }).forEach(function (k) {
        h += '<tr><td style="padding:4px;white-space:nowrap">' + esc(k) + '</td>' + YEARS.map(function (y) { var v = items[k][y]; return '<td style="padding:4px;text-align:center" ' + (v ? 'data-act="arcCell" data-y="' + y + '" data-item="' + esc(k) + '"' : '') + '>' + (v ? UI.ar(Math.round(v)) : '·') + '</td>'; }).join('') + '</tr>';
      });
      return UI.page('الأرشيف', h + '</table></div>');
    }
    if (A.view === 'list' || A.item) {
      var q = (A.q || '').trim().toLowerCase();
      var l = rows.filter(function (o) { return (!A.item || o.item === A.item) && (!q || [o.desc, o.note, o.item, o.tag, o.rawNote, o.pay, o.id, o.an].join(' ').toLowerCase().indexOf(q) >= 0); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      h += '<div class="row"><input class="inl" id="arq" type="search" placeholder="بحث في الأرشيف" value="' + esc(A.q) + '"></div>';
      if (A.item) h += '<div class="sect">' + esc(A.item) + ' <button class="chip" data-act="arcItemClear">إلغاء الفلتر</button></div>';
      var shown = l.slice(0, 200); h += '<div style="font-size:13px;color:#5b6475;margin:4px 0">' + UI.ar(l.length) + ' عملية' + (l.length > 200 ? ' (أعرض أحدث ٢٠٠)' : '') + '</div>' + shown.map(opRow).join('');
      return UI.page('الأرشيف', h);
    }
    var by = {}, t = 0, nonexp = 0; rows.forEach(function (o) { var s = EXP[o.kind]; if (!s) { nonexp++; return; } var k = o.item || '—'; by[k] = by[k] || { v: 0, n: 0 }; by[k].v += s * o.amount; by[k].n++; t += s * o.amount; });
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>صافي المصروف</span><b>' + f2(t) + '</b></div><div style="font-size:13px;color:#5b6475">' + UI.ar(rows.length) + ' عملية · ' + UI.ar(nonexp) + ' غير مصروف (تحويلات، سلف، عجز…)</div></div>';
    Object.keys(by).sort(function (a, b) { return by[b].v - by[a].v; }).forEach(function (k) { h += '<div class="item" data-act="arcItem" data-item="' + esc(k) + '"><span>' + esc(k) + '<div class="s">' + UI.ar(by[k].n) + ' عملية</div></span><b>' + f2(by[k].v) + '</b></div>'; });
    return UI.page('الأرشيف', h);
  };
  /* مرفقات الأرشيف: روابط درايف العامة. الصورة تُعرض مصغّرة داخل التطبيق ويفتح الضغط عليها الأصل، وإن تعذّر العرض (بلا اتصال) يبقى الرابط */
  function driveId(u) { var m = /[?&]id=([\w-]+)/.exec(u || '') || /\/d\/([\w-]+)/.exec(u || ''); return m ? m[1] : ''; }
  UI.driveId = driveId;
  UI.arcAttach = function (o) {
    var h = '', one = function (u, label) {
      var id = driveId(u); if (!id) return '';
      var view = 'https://drive.google.com/file/d/' + id + '/view', th = 'https://drive.google.com/thumbnail?id=' + id + '&sz=w1000';
      return '<div class="sect">' + label + '</div><a href="' + esc(view) + '" target="_blank" rel="noopener" style="display:block"><img src="' + esc(th) + '" alt="" loading="lazy" style="max-width:100%;border-radius:12px;display:block;margin:0 auto" onerror="this.style.display=\'none\';this.parentNode.nextSibling.style.display=\'flex\'"></a>' +
        '<a class="item" href="' + esc(view) + '" target="_blank" rel="noopener" style="display:none"><span>تعذّر عرض المعاينة هنا<div class="s">اضغط لفتحه في درايف</div></span>' + UI.ic('chev', 18) + '</a>';
    };
    h += one(o.img, 'الصورة') + one(o.img2, 'الصورة 2') + one(o.file, 'الملف');
    return h;
  };
  S.arcOp = function (p) {
    var o = UI.st.archive.filter(function (x) { return x.id === p.id; })[0]; if (!o) return UI.page('عملية', '<div class="card">غير موجودة</div>');
    var h = '<div class="card"><div style="display:flex;justify-content:space-between"><span>' + esc(o.kind) + '</span><b>' + f2(o.amount) + '</b></div><div style="font-size:14px;color:#5b6475">' + UI.ar(o.date) + (o.item ? ' · ' + esc(o.item) : '') + (o.tag ? ' · ' + esc(o.tag) : '') + (o.car ? ' · ' + esc(o.car) : '') + '</div></div>';
    h += UI.arcAttach(o);
    var R = function (a, b) { return b ? '<div class="row"><span class="l">' + a + '</span><span class="v">' + esc(b) + '</span></div>' : ''; };
    h += R('الوصف', o.desc) + R('حساب الدفع', o.pay + (o.split ? ' (' + o.split + ')' : '')) + R('الثقة', o.conf + (o.payConf && o.payConf !== 'مؤكد' ? ' · الحساب: ' + o.payConf : '')) + R('ملاحظة', o.note) + R('المكتوب في الديلي', o.rawNote) + R('الفئة الأصلية', o.rawCat + (o.sub1 ? ' / ' + o.sub1 : '') + (o.sub2 ? ' / ' + o.sub2 : '')) + R('رقم الفورمز', o.an) + R('رقم الديلي', o.dbNeg + (o.dbPos ? ' ← ' + o.dbPos : ''));
    if (o.lines.length) { h += '<div class="sect">الأسطر (' + UI.ar(o.lines.length) + ')</div>' + o.lines.map(function (l) { return '<div class="item"><span>' + esc(l.desc || l.rawNote || l.rawCat) + '<div class="s">' + esc(l.id + ' · ' + l.rawCat + ' · ' + l.pay) + '</div></span><b>' + f2(l.amount) + '</b></div>'; }).join(''); }
    return UI.page('تفاصيل العملية', h);
  };
  UI.extra.arcYear = function (t) { UI.A.year = t.dataset.y; UI.render(); };
  UI.extra.arcView = function (t) { UI.A.view = t.dataset.v; UI.A.item = ''; UI.render(); };
  UI.extra.arcItem = function (t) { UI.A.item = t.dataset.item; UI.render(); };
  UI.extra.arcItemClear = function () { UI.A.item = ''; UI.render(); };
  UI.extra.arcCell = function (t) { UI.A.year = t.dataset.y; UI.A.item = t.dataset.item; UI.A.view = 'items'; if (UI.cur.name !== 'archive') UI.go('archive', {}); else UI.render(); };
  UI.extra.arcOp = function (t) { UI.go('arcOp', { id: t.dataset.id }); };
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'arq') return; UI.A.q = e.target.value; var pos = e.target.selectionStart; UI.render(); var n = document.getElementById('arq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'supfile') UI.extra.supFile(e.target.files); else if (e.target.id === 'arcfiles') UI.extra.arcFiles(e.target.files); else if (e.target.id === 'descfiles') UI.extra.descFiles(e.target.files);
  });
})();
