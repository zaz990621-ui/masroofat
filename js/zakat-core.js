/* الزكاة (J1، الميثاق القسم 11): الحساب وقراءة ملف الردود. دوال بلا واجهة.
   البيانات في مجموعة files: zkcfg (الملاك)، zkyear (سنة)، zkcase (حالة)، zkpay (دفعة قديمة أو ربط عملية بحالة). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Zakat = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FIRST = 1436, LAST_SPLIT = 1448, OZ = 31.1034768, GOLD_NISAB = 85, SILVER_G = 595, RATE = 0.025;
  /* متوسط شهر الاستحقاق: n نصاب النقود (595 جم فضة، ربيع الآخر)، g جرام 24 (رمضان). البنك الدولي، 3.75 */
  var PRICES = {
    1436: { n: 1216, g: 138.92 }, 1437: { n: 1035, g: 155.07 }, 1438: { n: 1210, g: 151.62 }, 1439: { n: 1199, g: 155.92 },
    1440: { n: 1073, g: 155.74 }, 1441: { n: 1227, g: 205.96 }, 1442: { n: 1761, g: 216.54 }, 1443: { n: 1719, g: 233.18 },
    1444: { n: 1484, g: 237.88 }, 1445: { n: 1644, g: 266.44 }, 1446: { n: 2318, g: 359.65 }, 1447: { n: 3418, g: 592.72 },
    1448: { n: 4434 }
  };
  function r2(v) { return Math.round((v + 1e-9) * 100) / 100; }
  function num(v) { var x = Number(v); return isFinite(x) && x > 0 ? x : 0; }

  /* ---------- التاريخ الهجري (أم القرى) ---------- */
  var fmt = null;
  function hijri(ymd) {
    fmt = fmt || new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
    var o = {};
    fmt.formatToParts(new Date(ymd + 'T12:00:00Z')).forEach(function (p) {
      if (p.type === 'day') o.d = parseInt(p.value, 10); else if (p.type === 'month') o.m = parseInt(p.value, 10); else if (p.type === 'year' || p.type === 'relatedYear') o.y = parseInt(p.value, 10);
    });
    return o;
  }
  function addDays(ymd, n) { return new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function greg(y, m, d) {
    var g = addDays('2026-06-16', Math.round((y - 1448) * 354.367 + (m - 1) * 29.53 + d - 1));
    for (var i = 0; i <= 12; i++) {
      var list = i ? [addDays(g, i), addDays(g, -i)] : [g];
      for (var k = 0; k < list.length; k++) { var h = hijri(list[k]); if (h.y === y && h.m === m && h.d === d) return list[k]; }
    }
    return g;
  }
  function split(y) { return y <= LAST_SPLIT; }
  function dueDate(y, sec, rec) {
    if (rec && rec.date && rec.date[sec]) return rec.date[sec];
    return greg(y, sec === 'gold' && split(y) ? 9 : 4, 1);
  }

  /* ---------- الحساب ---------- */
  function prices(y, rec) {
    var p = PRICES[y] || {};
    return { nisab: num(rec && rec.nisab) || p.n || 0, g24: num(rec && rec.g24) || p.g || 0 };
  }
  function pureGold(w) { w = w || {}; return r2(num(w.g24) + num(w.g21) * 21 / 24 + num(w.g18) * 18 / 24); }
  /* لكل مالك نصابه: ذهبه ونقوده يضم بعضها إلى بعض لإكمال النصاب */
  function calc(y, rec, owners) {
    var p = prices(y, rec), rows = [], money = 0, gold = 0, pureAll = 0;
    owners.forEach(function (id) {
      var mm = (rec.money || {})[id] || {}, w = (rec.gold || {})[id] || {};
      var m = r2(num(mm.cash) + num(mm.invest) + num(mm.loans)), pure = pureGold(w), gv = p.g24 ? r2(pure * p.g24) : 0;
      var together = m > 0 && p.nisab > 0 && m + gv >= p.nisab;
      var md = together ? r2(m * RATE) : 0;
      var gd = pure > 0 && p.g24 && (pure >= GOLD_NISAB || together) ? r2(gv * RATE) : 0;
      if (m > 0 || pure > 0) rows.push({ owner: id, money: m, pure: pure, goldValue: gv, moneyDue: md, goldDue: gd });
      money += md; gold += gd; pureAll += pure;
    });
    return { rows: rows, moneyDue: r2(money), goldDue: r2(gold), nisab: p.nisab, g24: p.g24, hasMoney: rows.some(function (r) { return r.money > 0; }), hasGold: pureAll > 0 };
  }

  /* حالة المالك مع النصاب. r سطر من calc فيه مال أو ذهب لهذا القسم */
  function status(sec, r, nisab) {
    var money = r.money || 0, total = money + (r.goldValue || 0), together = money > 0 && nisab > 0 && total >= nisab;
    if (sec === 'money') {
      if (!(nisab > 0)) return 'اكتب النصاب';
      if (together) return money >= nisab ? 'بلغ النصاب' : 'بلغ النصاب بضم الذهب';
      return 'دون النصاب، باقي له ' + fmt2(r2(nisab - total));
    }
    if (r.pure >= GOLD_NISAB) return 'بلغ النصاب';
    if (together) return 'بلغ النصاب بضم النقد';
    return 'دون النصاب، باقي له ' + fmt2(r2(GOLD_NISAB - r.pure)) + ' جم';
  }
  function fmt2(v) { return v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function files(state, kind) { return (state.files || []).filter(function (f) { return f.kind === kind; }); }
  function cfg(state) { return files(state, 'zkcfg')[0] || null; }
  function owners(state) { var c = cfg(state); return ['me'].concat((c && c.owners) || []); }
  function yearRec(state, y) { return files(state, 'zkyear').filter(function (f) { return f.y === y; })[0] || null; }

  /* ---------- الدفعات ---------- */
  function isZakatOp(state, o) {
    if (!(o.tagIds && o.tagIds.length)) return false;
    var it = (state.items || []).filter(function (i) { return i.id === o.itemId; })[0];
    return !!it && (it.tags || []).some(function (t) { return t.name === 'زكاة' && o.tagIds.indexOf(t.id) >= 0; });
  }
  function payments(state) {
    var links = {}, out = [];
    files(state, 'zkpay').forEach(function (f) {
      if (f.opId) links[f.opId] = f;
      else out.push({ id: f.id, owner: f.owner || 'me', date: f.date, hy: f.hy || hijri(f.date).y, amount: f.amount, caseId: f.caseId || '', rid: f.rid || '', recipient: f.recipient || '', desc: f.desc || '', urls: f.urls || [], src: f.self ? 'self' : 'forms' });
    });
    (state.ops || []).forEach(function (o) {
      if (o.voided || (o.kind !== 'expense' && o.kind !== 'loan')) return;
      var l = links[o.id]; if (!l && (o.kind !== 'expense' || !isZakatOp(state, o))) return;
      var back = (state.ops || []).reduce(function (t, x) { return x.kind === 'refund' && !x.voided && x.originalOpId === o.id ? t + x.amount : t; }, 0);
      out.push({ id: l ? l.id : o.id, opId: o.id, owner: (l && l.owner) || 'me', date: o.date, hy: hijri(o.date).y, amount: r2(o.amount - back), caseId: (l && l.caseId) || '', rid: (l && l.rid) || '', gift: !!(l && l.gift), recipient: (l && l.recipient) || o.supplier || '', desc: o.note || '', urls: [], src: 'app' });
    });
    return out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }
  /* ما دُفع عن شخص ولم يرجع بعد. السداد يغطي أقدم السلف أولاً، زكاةً كانت أو غيرها */
  function owed(state, personId) {
    var zk = {}; files(state, 'zkpay').forEach(function (f) { if (f.opId) zk[f.opId] = 1; });
    var live = (state.ops || []).filter(function (o) { return !o.voided && o.personId === personId; });
    var paid = live.reduce(function (t, o) { return o.kind === 'loanRepayment' ? t + Math.round(o.amount * 100) : t; }, 0);
    var sum = 0, acc = '';
    live.filter(function (o) { return o.kind === 'loan'; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).forEach(function (o) {
      var c = Math.round(o.amount * 100), used = Math.min(c, paid); paid -= used;
      if (zk[o.id] && c > used) { sum += c - used; acc = o.accountId; }
    });
    return { amount: sum / 100, accountId: acc };
  }

  /* المتبقي لكل مالك = مستحق أقسامه المعتمدة − ما أُخرج عنه من 1436. «المتبقي عليك» لـ«me» وحده */
  function summary(state) {
    var own = owners(state), due = 0, draft = 0, byYear = {}, paid = 0, before = 0;
    function row(y) { return byYear[y] || (byYear[y] = { due: 0, draft: 0, paid: 0, money: '', gold: '' }); }
    var by = {};
    function who(id) { return by[id] || (by[id] = { due: 0, paid: 0, left: 0 }); }
    own.forEach(who);
    files(state, 'zkyear').forEach(function (rec) {
      var c = calc(rec.y, rec, own), x = row(rec.y);
      ['money', 'gold'].forEach(function (s) {
        var a = rec.appr && rec.appr[s];
        if (a) (a.rows || []).forEach(function (r) { who(r.owner).due += s === 'money' ? r.moneyDue : r.goldDue; });
      });
      ['money', 'gold'].forEach(function (s) {
        var a = rec.appr && rec.appr[s], has = s === 'money' ? c.hasMoney : c.hasGold;
        if (a) { x.due += a.due; due += a.due; x[s] = 'ok'; }
        else if (has) { var v = s === 'money' ? c.moneyDue : c.goldDue; x.draft += v; draft += v; x[s] = 'draft'; }
      });
    });
    payments(state).forEach(function (p) {
      if (p.hy < FIRST) { before++; return; }
      paid += p.amount; row(p.hy).paid += p.amount; who(p.owner).paid += p.amount;
    });
    Object.keys(byYear).forEach(function (y) { ['due', 'draft', 'paid'].forEach(function (k) { byYear[y][k] = r2(byYear[y][k]); }); });
    Object.keys(by).forEach(function (k) { var w = by[k]; w.due = r2(w.due); w.paid = r2(w.paid); w.left = r2(w.due - w.paid); });
    return { due: r2(due), draft: r2(draft), paid: r2(paid), balance: r2(due - paid), byOwner: by, byYear: byYear, before: before };
  }

  /* ---------- قراءة ملف الردود ---------- */
  function normName(n) {
    return String(n || '').replace(/[\u064B-\u0652\u0640\u200E\u200F]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function latin(t) { return String(t == null ? '' : t).replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; }).replace(/[\u06F0-\u06F9]/g, function (c) { return c.charCodeAt(0) - 0x6F0; }).replace(/\u066B/g, '.'); }
  function csv(t) {
    var rows = [], row = [], f = '', q = false, i, c; t = t.replace(/^\uFEFF/, '');
    var first = t.split('\n')[0], sep = first.indexOf('\t') >= 0 ? '\t' : first.split(';').length > first.split(',').length ? ';' : ',';
    for (i = 0; i < t.length; i++) {
      c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1) rows.push(row); row = []; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); if (row.length > 1) rows.push(row); }
    return rows;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* تاريخ ميلادي أو هجري أو رقم Excel أو سنة هجرية وحدها. dmy: ترتيب يوم/شهر في الملف */
  var MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
    'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'اغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12 };
  function monthNo(w) { w = normName(w); return MONTHS[w] || (/^[a-z]+$/.test(w) ? MONTHS[w.slice(0, 3)] : 0) || 0; }
  /* 20-Aug-14 و20 Aug 2014 و August 20, 2014 و20 أغسطس 2014 إلى سنة-شهر-يوم */
  function named(s) {
    var m = /^(?:[^\d,،]+[,،]\s*)?(\d{1,2})[\s\-\/]+([A-Za-z\u0621-\u0652]+)\.?[\s\-\/,،]+(\d{4}|\d{2})(?!\d)/.exec(s), d, mo, y;
    if (m) { d = m[1]; mo = monthNo(m[2]); y = m[3]; }
    else if ((m = /^(?:[A-Za-z]+,\s*)?([A-Za-z]+)\.?[\s\-]+(\d{1,2})[\s,\-]+(\d{4}|\d{2})(?!\d)/.exec(s))) { d = m[2]; mo = monthNo(m[1]); y = m[3]; }
    if (!m || !mo) return s;
    y = Number(y); if (y < 100) y += 2000;
    return y + '-' + mo + '-' + d;
  }
  function parseDate(v, dmy) {
    var s = named(latin(v).replace(/[\u200E\u200F]/g, '').replace(/\s*هـ\s*$/, '').trim()); if (!s) return null;
    var m, y, a, b;
    if (/^1[34]\d\d$/.test(s)) return { date: greg(Number(s), 9, 1), hy: Number(s), yearOnly: true };
    if (/^\d{5}(\.\d+)?$/.test(s)) { var d = addDays('1899-12-30', Math.floor(Number(s))); return { date: d, hy: hijri(d).y }; }
    if ((m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/.exec(s))) { y = Number(m[1]); a = Number(m[2]); b = Number(m[3]); }
    else if ((m = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4}|\d{2})/.exec(s))) {
      y = Number(m[3]); if (y < 100) y += 2000;
      var p = Number(m[1]), q = Number(m[2]);
      if (p > 12 || (dmy && q <= 12)) { b = p; a = q; } else { a = p; b = q; }
    } else return null;
    if (!(a >= 1 && a <= 12 && b >= 1 && b <= 31)) return null;
    if (y < 1600) return { date: greg(y, a, Math.min(b, 30)), hy: y };
    var g = y + '-' + pad(a) + '-' + pad(b);
    return { date: g, hy: hijri(g).y };
  }
  /* قد يكون في الورقة جدولان: الأعمدة تُؤخذ من جوار «اسم الحالة» فقط */
  function findCol(head, names, from, to) {
    var lo = Math.max(0, from || 0), hi = Math.min(head.length - 1, to == null ? head.length - 1 : to), i, j;
    for (i = 0; i < names.length; i++) for (j = lo; j <= hi; j++) if (normName(head[j]) === normName(names[i])) return j;
    for (i = 0; i < names.length; i++) for (j = lo; j <= hi; j++) if (normName(head[j]).indexOf(normName(names[i])) >= 0) return j;
    return -1;
  }
  function links(v) { return String(v || '').match(/https?:\/\/[^\s,،;"]+/g) || []; }
  function parseRows(rows) {
    var h = -1, i;
    for (i = 0; i < Math.min(rows.length, 5); i++) if (findCol(rows[i], ['المبلغ']) >= 0) { h = i; break; }
    if (h < 0) return null;
    var head = rows[h], a = findCol(head, ['اسم الحالة']), lo = a < 0 ? 0 : a - 3, hi = a < 0 ? null : a + 4;
    var col = function (names) { return findCol(head, names, lo, hi); };
    var c = {
      date: col(['تاريخ الزكاة', 'تاريخ']), ts: col(['Timestamp', 'طابع زمني', 'الطابع الزمني']), amount: col(['المبلغ']),
      name: col(['اسم الحالة', 'الحالة']), recipient: col(['اسم المستلم', 'المستلم']), url: col(['صورة وصف الحالة', 'صورة']), desc: col(['وصف الحالة'])
    };
    if (c.desc === c.url) c.desc = -1;
    var body = rows.slice(h + 1), dmy = body.some(function (r) { var m = /^(\d{1,2})[\/-](\d{1,2})[\/-]\d{2,4}/.exec(latin(r[c.date] || r[c.ts] || '').trim()); return m && Number(m[1]) > 12; });
    var out = [], bad = 0, sample = '';
    body.forEach(function (r) {
      var cell = function (k) { return c[k] >= 0 ? String(r[c[k]] == null ? '' : r[c[k]]).trim() : ''; };
      if (!cell('amount') && !cell('name') && !cell('date')) return;
      var am = latin(cell('amount')).match(/\d[\d,\u066C]*(\.\d+)?/), amount = am ? parseFloat(am[0].replace(/[,\u066C]/g, '')) : NaN;
      var d = parseDate(cell('date'), dmy) || parseDate(cell('ts'), dmy);
      if (!(amount > 0) || !d) { bad++; if (!sample) sample = 'التاريخ «' + cell('date') + '» والمبلغ «' + cell('amount') + '»'; return; }
      var urls = links(cell('url')), text = [cell('desc'), urls.length ? '' : cell('url')].filter(Boolean).join(' · ');
      out.push({ date: d.date, hy: d.hy, amount: r2(amount), name: cell('name').replace(/\s+/g, ' '), recipient: cell('recipient'), urls: urls, desc: text });
    });
    return { rows: out, bad: bad, sample: sample, total: r2(out.reduce(function (t, x) { return t + x.amount; }, 0)) };
  }

  return { FIRST: FIRST, LAST_SPLIT: LAST_SPLIT, GOLD_NISAB: GOLD_NISAB, SILVER_G: SILVER_G, OZ: OZ, PRICES: PRICES, r2: r2, hijri: hijri, greg: greg, split: split, dueDate: dueDate, prices: prices, pureGold: pureGold, calc: calc, status: status, cfg: cfg, owners: owners, yearRec: yearRec, payments: payments, owed: owed, summary: summary, normName: normName, csv: csv, parseDate: parseDate, parseRows: parseRows };
});
