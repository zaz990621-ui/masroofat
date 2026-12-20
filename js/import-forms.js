/* استيراد Google Forms (CSV) على الجوال: يربط كل صف بعملية موجودة (من Daily Budget) أو يقترح إضافته */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2;
  UI.extra = UI.extra || {};
  var MAP = { 'اجهزة ومستلزمات': 'البيت', 'ملابس وعطور': 'الملابس والعناية', 'تجميل وعناية': 'الملابس والعناية', 'هدايا ومصروف': 'العائلة', 'صيانة سيارات': 'السيارات', 'فواتير': 'الفواتير', 'سفر': 'السفر', 'صحة': 'الصحة', 'تأمين': 'السيارات', 'اجار': 'السكن', 'خيري': 'العطاء', 'اطفال': 'ألعاب الأطفال', 'تعليم': 'التعليم', 'عام': 'متفرقات', 'تموين كبير': 'التموين الكبير' };
  var PAY = { 'r cash_back': 'acc_card', 'r': 'acc_cur', 'cash': 'acc_cash' };
  var csv = function (t) {
    var rows = [], row = [], f = '', q = false, i, c; t = t.replace(/^\uFEFF/, '');
    for (i = 0; i < t.length; i++) { c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1) rows.push(row); row = []; }
      else f += c; }
    if (f !== '' || row.length) { row.push(f); if (row.length > 1) rows.push(row); } return rows;
  };
  function iso(s) { var m = String(s || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/); if (!m) return null; var y = Number(m[3]); if (y < 100) y += 2000; return y + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2); }
  function days(a, b) { return Math.abs((new Date(a) - new Date(b)) / 864e5); }
  function itemId(name) { var i = UI.st.items.filter(function (x) { return x.name === name && !x.archived; })[0]; return i ? i.id : ''; }

  UI.formsParse = function (text) {
    var rs = csv(text); if (!rs.length) return null;
    var h = rs[0].map(function (x) { return x.trim(); }), ix = function (n) { return h.indexOf(n); };
    if (ix('ID') < 0 || ix('البند') < 0 || ix('القيمة') < 0) return null;
    var out = [];
    rs.slice(1).forEach(function (r) {
      var id = (r[ix('ID')] || '').trim(); if (!/^AN\d+/.test(id)) return;
      var item = (r[ix('البند')] || '').trim(), d = iso(r[ix('التاريخ')]) || iso(r[ix('Timestamp')]), a = parseFloat(String(r[ix('القيمة')]).replace(/,/g, ''));
      if (!d || isNaN(a)) return;
      var col = function (n) { var k = ix(n); return k >= 0 ? (r[k] || '').trim() : ''; };
      var sup = col('حساب الدعم').toLowerCase();
      out.push({ id: id, date: d, item: item, sub: col(item) || '', topup: col('شحن رصيد'), type: col('نوع الصيانة'), car: col('صيانة سيارات'), amt: Math.round(a * 100) / 100,
        support: /exp/.test(sup) ? 'annual' : /sav/.test(sup) ? 'reserve' : 'none', payRaw: col('حساب الدفع'), payer: PAY[col('حساب الدفع').toLowerCase()] || null, remaining: col('حساب المتبقي'), desc: col('وصف الغرض') });
    });
    return out;
  };
  function label(r) { return [r.sub, r.type, r.desc].filter(Boolean).join(' · ') || r.item; }
  UI.formsPlan = function (rows, D) {
    var sys = UI.st.settings.systemStart, st = UI.st, cs = function (a) { return Math.round(Math.abs(a) * 100); };
    var linked = {}; st.ops.forEach(function (o) { if (o.formsId) linked[o.formsId] = 1; });
    var taken = {}, plan = { link: [], add: [], manual: [], done: [] };
    rows.filter(function (r) { return r.date >= sys; }).forEach(function (r) {
      if (linked[r.id]) { plan.done.push(r); return; }
      if (r.amt <= 0 || r.topup || (!r.payer && !/ادخار/.test(r.remaining))) { plan.manual.push(r); return; }
      var cands = st.ops.filter(function (o) { return !o.voided && o.kind === 'expense' && !o.formsId && !taken[o.id] && cs(o.amount) === cs(r.amt) && days(o.date, r.date) <= 3; })
        .sort(function (a, b) { return days(a.date, r.date) - days(b.date, r.date); });
      var newName = MAP[r.item] || 'متفرقات';
      if (cands.length) { taken[cands[0].id] = 1; plan.link.push({ r: r, op: cands[0], key: 'fi_' + r.id, def: itemId(newName) }); return; }
      var docOnly = /ادخار/.test(r.remaining), def = itemId(newName);
      if (!docOnly && r.support === 'none') def = itemId('أخرى') || def;
      plan.add.push({ r: r, key: 'fi_' + r.id, def: def, docOnly: docOnly });
    });
    return plan;
  };
  function buildAdd(a, D) {
    var id = (D && D[a.key]) || a.def; if (!id || id === '__skip') return null;
    var it = E.item(UI.st, id), r = a.r, o = { kind: 'expense', amount: r.amt, date: r.date, itemId: id, note: 'AN ' + r.id + ' · ' + label(r), formsId: r.id };
    if (a.docOnly) o.documentOnly = true; else { o.accountId = r.payer; o.isExceptional = r.support === 'reserve' && it && it.pot === 'annual'; }
    var c = UI.cars && r.car && UI.cars().filter(function (x) { return x.name === r.car || x.name.indexOf(r.car) >= 0; })[0]; if (c && UI.isCarItem(it)) o.carId = c.id;
    return o;
  }
  UI.formsApply = function (st, plan, D) {
    var res = { ops: [], removed: [], errors: [], warn: [], linked: 0, added: 0 };
    plan.link.forEach(function (l) {
      var o = E.op(st, l.op.id), id = (D && D[l.key]) || l.def; if (id === '__skip') return;
      var patch = { note: 'AN ' + l.r.id + ' · ' + label(l.r) + (o.note ? ' | ' + o.note : '') };
      if (id && id !== o.itemId) patch.itemId = id;
      var c = UI.cars && l.r.car && UI.cars().filter(function (x) { return x.name === l.r.car || x.name.indexOf(l.r.car) >= 0; })[0]; if (c && UI.isCarItem(E.item(st, id || o.itemId))) patch.carId = c.id;
      var r = E.editOp(st, o.id, patch);
      if (!r.ok && patch.itemId) { var keep = patch.itemId; delete patch.itemId; r = E.editOp(st, o.id, patch); if (r.ok) res.warn.push(l.r.id + ': رُبطت دون تغيير البند لأن تعويضها تمّ (البند الحالي: ' + UI.itemName(o.itemId) + ')'); }
      if (!r.ok) { res.errors.push(l.r.id + ': ' + r.errors.join('، ')); return; }
      var op = E.op(st, o.id); op.formsId = l.r.id; res.ops = res.ops.concat(r.changed.filter(function (x) { return x.id !== o.id; }), [op]); res.removed = res.removed.concat(r.removed || []); res.linked++;
    });
    plan.add.forEach(function (a) {
      var input = buildAdd(a, D); if (!input) return; var r = E.create(st, input);
      if (!r.ok) { res.errors.push(a.r.id + ': ' + r.errors.join('، ')); return; }
      E.commit(st, r); res.ops = res.ops.concat(r.ops); res.added++;
    });
    return res;
  };
  S.importFormsOld = function () {
    var D = UI.D, h = '';
    if (!D.frows) {
      h += '<div class="card" style="font-size:14px;color:#5b6475">اختر ملف CSV من الفورمز. يُقرأ على جوالك فقط. كل صف يُربط بعملية موجودة (من Daily Budget) بنفس المبلغ ضمن ٣ أيام، فيأخذ البند الصحيح والوصف ورقم AN بدل أن تتكرر العملية. ما لا يُطابق يُعرض لتعتمده أو تتجاهله.</div><button class="cta" data-act="pickForms">اختيار الملف</button><input type="file" id="ffile" accept=".csv,text/csv,text/plain" hidden>';
      return UI.page('استيراد الفورمز', h);
    }
    var plan = UI.formsPlan(D.frows, D), all = UI.st.items.filter(function (i) { return (i.pot === 'annual' || i.pot === 'monthly') && !i.archived; }).map(function (i) { return { v: i.id, t: i.name }; }).concat([{ v: '__skip', t: 'تجاهل' }]);
    var sim = JSON.parse(JSON.stringify(UI.st)), ap = UI.formsApply(sim, plan, D);
    h += UI.err() + '<div class="card" style="font-size:14px">' + UI.ar(plan.link.length) + ' صف يُربط بعملية موجودة · ' + UI.ar(plan.add.length) + ' يُضاف · ' + UI.ar(plan.manual.length) + ' يدوي' + (plan.done.length ? ' · ' + UI.ar(plan.done.length) + ' مربوط سابقاً' : '') + '</div>';
    if (plan.link.length) { h += '<div class="sect">تُربط بعمليات موجودة (التصنيف يتغير للبند المختار)</div>'; plan.link.forEach(function (l) { h += UI.rowSel(l.r.id + ' · ' + UI.dateShort(l.r.date) + ' · ' + f2(l.r.amt), l.key, all, D[l.key] || l.def, esc(label(l.r) + ' ↔ ' + UI.opTitle(l.op))); }); }
    if (plan.add.length) { h += '<div class="sect">عمليات جديدة تُضاف</div>'; plan.add.forEach(function (a) { h += UI.rowSel(a.r.id + ' · ' + UI.dateShort(a.r.date) + ' · ' + f2(a.r.amt) + (a.docOnly ? ' · توثيق فقط' : ''), a.key, all, D[a.key] || a.def, esc(label(a.r) + ' · ' + (a.r.support === 'annual' ? 'دعم من السنوي' : a.r.support === 'reserve' ? 'من الاحتياط' : 'بدون دعم') + (a.docOnly ? ' · ' + a.r.remaining : ''))); }); }
    if (plan.manual.length) { h += '<div class="sect" style="color:#a12626">تحتاج قراراً منك (لن تُستورد)</div>'; plan.manual.forEach(function (r) { h += '<div class="item"><span>' + esc(r.id) + ' · ' + UI.dateShort(r.date) + ' · ' + f2(r.amt) + '<div class="s">' + esc(label(r) + ' · ' + (r.topup ? 'شحن رصيد' : r.amt <= 0 ? 'مرتجع/سالب' : 'دفع بـ ' + r.payRaw)) + '</div></span></div>'; }); }
    if (ap.warn.length) h += '<div class="card" style="font-size:13px;color:#8a4b00">' + ap.warn.map(esc).join('<br>') + '</div>';
    if (ap.errors.length) h += '<div class="err">' + ap.errors.map(esc).join('<br>') + '</div>';
    return UI.page('استيراد الفورمز', h, plan.link.length + plan.add.length ? '<button class="cta" data-act="doImportForms">اعتماد</button>' : '');
  };
  UI.extra.pickForms = function () { var f = document.getElementById('ffile'); if (f) f.click(); };
  UI.extra.formsFile = function (f) {
    if (!f) return; var rd = new FileReader();
    rd.onload = function () { var rows = UI.formsParse(String(rd.result)); if (!rows || !rows.length) { UI.cur.err = ['الملف ليس بصيغة الفورمز المتوقعة (ID, البند, القيمة…)']; return UI.render(); } UI.D = { frows: rows }; UI.render(); };
    rd.readAsText(f);
  };
  UI.extra.doImportForms = function () {
    var D = UI.D, plan = UI.formsPlan(D.frows, D); if (!plan.link.length && !plan.add.length) return;
    if (!confirm('ربط ' + plan.link.length + ' وإضافة ' + plan.add.length + '؟ يمكن التراجع عن أي عملية من السجل.')) return;
    var r = UI.formsApply(UI.st, plan, D); UI.sortOps();
    UI.st.settings.imports = UI.st.settings.imports || {}; UI.st.settings.imports.Forms = new Date().toISOString();
    UI.save({ ops: r.ops, transfers: 1, settings: 1 }).then(function () { return r.removed.length ? UI.store.deleteIds('transfers', r.removed) : 0; }).then(function () { UI.toast('رُبط ' + r.linked + ' · أُضيف ' + r.added + (r.errors.length ? ' (مع ' + r.errors.length + ' خطأ)' : '')); UI.home(); });
  };
  /* موقوف بقرار 20 ديسمبر 2026: الإدخال من التطبيق مباشرة، وأرقام الديلي والمبلغ والتاريخ لا تصلح أساساً للربط (انظر قاموس التعريفات) */
  S.importForms = function () { return UI.page('استيراد الفورمز', '<div class="card">أُوقف استيراد الفورمز. الإدخال من التطبيق مباشرة، وما قبل ديسمبر في الأرشيف. لمرفقات عملية بعينها استخدم «إرفاق رابط صورة أو ملف» في تفاصيلها.</div>'); };
})();
