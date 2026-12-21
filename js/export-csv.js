/* تصدير للقراءة (CSV) + تذكير النسخة الاحتياطية الأسبوعي (المرحلة C1).
   التصدير لا يغيّر أي بيانات، وليس نسخة احتياطية: لا يحدّث عدّاد «آخر نسخة». */
(function () {
  'use strict';
  var UI = window.UI, E = Engine;
  UI.extra = UI.extra || {};

  /* ---------- كتابة CSV ---------- */
  function cell(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') v = JSON.stringify(v);
    var s = String(v);
    if (typeof v === 'string' && /^[=+@\t\r]/.test(s)) s = "'" + s; /* لا تُنفَّذ كمعادلة في Excel */
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(header, rows) {
    return '\uFEFF' + [header.map(cell).join(',')].concat(rows.map(function (r) { return r.map(cell).join(','); })).join('\r\n') + '\r\n';
  }
  /* جدول من سجلات: أعمدة أولى معروفة بأسماء عربية، ثم بقية المفاتيح كما هي */
  function table(recs, core) {
    var skip = {}, keys = [], seen = {};
    core.forEach(function (c) { if (c.key) skip[c.key] = 1; (c.skip || []).forEach(function (k) { skip[k] = 1; }); });
    recs.forEach(function (r) { Object.keys(r).forEach(function (k) { if (!seen[k] && !skip[k]) { seen[k] = 1; keys.push(k); } }); });
    var header = core.map(function (c) { return c.title; }).concat(keys);
    var rows = recs.map(function (r) {
      return core.map(function (c) { return c.get(r); }).concat(keys.map(function (k) { return r[k]; }));
    });
    return toCsv(header, rows);
  }

  function itemName(id) { var i = id && E.item(UI.st, id); return i ? i.name : (id || ''); }
  function accName(id) { var a = id && UI.st.accounts.filter(function (x) { return x.id === id; })[0]; return a ? a.name : (id || ''); }
  function personName(id) { var p = id && (UI.st.people || []).filter(function (x) { return x.id === id; })[0]; return p ? p.name : ''; }

  UI.csvFiles = function () {
    var s = UI.st, bal = E.balances(s), d = UI.today(), out = [];
    out.push({ name: 'عمليات-' + d + '.csv', text: table(s.ops, [
      { title: 'التاريخ', key: 'date', get: function (r) { return r.date; } },
      { title: 'النوع', key: 'kind', get: function (r) { return r.kind; } },
      { title: 'المبلغ', key: 'amount', get: function (r) { return r.amount; } },
      { title: 'البند', key: 'itemId', get: function (r) { return itemName(r.itemId); } },
      { title: 'الحساب', key: 'accountId', get: function (r) { return accName(r.accountId); } },
      { title: 'الشخص', key: 'personId', get: function (r) { return personName(r.personId); } },
      { title: 'الملاحظة', key: 'note', get: function (r) { return r.note || ''; } }
    ]) });
    out.push({ name: 'تحويلات-' + d + '.csv', text: table(s.transfers, [
      { title: 'التاريخ', key: 'date', get: function (r) { return r.date || ''; } },
      { title: 'المبلغ', key: 'amount', get: function (r) { return r.amount; } },
      { title: 'من', key: 'fromAccountId', get: function (r) { return accName(r.fromAccountId); } },
      { title: 'إلى', key: 'toAccountId', get: function (r) { return accName(r.toAccountId); } },
      { title: 'الحالة', key: 'status', get: function (r) { return r.status; } },
      { title: 'البيان', key: 'label', get: function (r) { return r.label || ''; } }
    ]) });
    out.push({ name: 'حسابات-' + d + '.csv', text: table(s.accounts, [
      { title: 'الحساب', key: 'name', get: function (r) { return r.name; } },
      { title: 'الوعاء', key: 'pot', get: function (r) { return (UI.potNames || {})[r.pot] || r.pot; } },
      { title: 'الافتتاحي', key: 'opening', get: function (r) { return r.opening || 0; } },
      { title: 'الرصيد الحالي', get: function (r) { return E.riyal(bal[r.id] || 0); } }
    ]) });
    if (s.archive && s.archive.length) out.push({ name: 'أرشيف-' + d + '.csv', text: table(s.archive, []) });
    return out;
  };

  function download(files) {
    files.forEach(function (f, i) {
      setTimeout(function () {
        var u = URL.createObjectURL(new Blob([f.text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');
        a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      }, i * 600);
    });
  }

  UI.extra.exportCsv = function () {
    var files = UI.csvFiles(), objs = [];
    try { objs = files.map(function (f) { return new File([f.text], f.name, { type: 'text/csv' }); }); } catch (e) { objs = []; }
    if (objs.length && navigator.canShare && navigator.canShare({ files: objs })) {
      navigator.share({ files: objs }).then(function () { UI.toast('تم التصدير للقراءة'); }).catch(function () {});
      return;
    }
    download(files); UI.toast('تم تنزيل ' + UI.ar(files.length) + ' ملفات');
  };

  /* ---------- تذكير أسبوعي بالنسخة الاحتياطية ---------- */
  var base = UI.reminders;
  UI.reminders = function () {
    var out = base ? base() : [];
    try {
      var ba = UI.backupAge(), dis = UI.st.settings.dismissed || {}, key, text;
      if (ba.days === null) { if (!UI.st.ops.length) return out; key = 'backup-' + E.monthOf(UI.today()); text = 'لم تُصدَّر نسخة احتياطية بعد'; }
      else if (ba.days >= 7) { key = 'backup' + Math.floor(ba.days / 7); text = 'مرّ ' + UI.ar(ba.days) + ' يوماً على آخر نسخة احتياطية'; }
      if (key && !dis[key]) out.push({ key: key, text: text, go: 'backup' });
    } catch (e) {}
    return out;
  };
})();
