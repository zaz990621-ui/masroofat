/* مراجعة ديسمبر: تقارن عمليات التطبيق (من 1 ديسمبر) بملف «تهجير موحد». لا تغيير تلقائي: الإلغاء بيدك وبتأكيد */
(function () {
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f2 = UI.f2, FROM = '2026-12-01';
  var ACC = { 'الرقمية': 'acc_card', 'الراجحي جاري': 'acc_cur' };
  function cs(a) { return Math.round(Math.abs(a) * 100); }
  function days(a, b) { return Math.abs((new Date(a) - new Date(b)) / 864e5); }
  function itemName(o) { var it = o.itemId && E.item(UI.st, o.itemId); return it ? it.name : ''; }
  /* التمويل: من يتحمل المصروف في التطبيق مقابل «حساب الدعم» في الملف (exp = السنوي، Sav = الاحتياط، بدون دعم أو فارغ = الشهري) */
  var POT = { monthly: 'الشهري', annual: 'السنوي', reserve: 'الاحتياط' };
  function fundDiff(o, r) {
    if (o.documentOnly || r.sup === undefined) return '';
    var sup = String(r.sup || '').trim(), want = /exp$/i.test(sup) ? 'annual' : /sav$/i.test(sup) ? 'reserve' : (sup === '' || sup === 'بدون دعم') ? 'monthly' : null;
    if (!want) return '';
    if (want !== 'monthly' && r.supAmt != null && cs(r.supAmt) !== cs(r.amount)) return '';
    var it = o.itemId && E.item(UI.st, o.itemId); if (!it || it.pot === 'offBudget') return '';
    var B = E.burdenPot(UI.st, o); if (!B || B === want) return '';
    return 'التمويل: يتحمله ' + (POT[B] || B) + ' ← الملف يقول ' + POT[want];
  }
  UI.decCompare = function (rows) {
    var src = rows.filter(function (r) { return r.date >= FROM && r.kind === 'مصروف'; });
    var app = UI.st.ops.filter(function (o) { return !o.voided && o.kind === 'expense' && o.date >= FROM; });
    var usedA = {}, usedR = {}, same = 0, diff = [];
    function diffs(o, r) {
      var d = [], n = itemName(o);
      if (o.date !== r.date) d.push('التاريخ: ' + o.date + ' ← ' + r.date);
      if (r.item && n && r.item !== n) d.push('البند: ' + n + ' ← ' + r.item);
      var want = ACC[r.pay]; if (want && o.accountId && !o.documentOnly && o.accountId !== want) d.push('الحساب: ' + UI.accName(o.accountId) + ' ← ' + r.pay);
      var fd = fundDiff(o, r); if (fd) d.push(fd);
      return d;
    }
    function pass(maxDays) {
      app.forEach(function (o) {
        if (usedA[o.id]) return;
        var best = null, bd = 99;
        src.forEach(function (r, i) { if (usedR[i] || cs(r.amount) !== cs(o.amount)) return; var dd = days(o.date, r.date); if (dd <= maxDays && dd < bd) { bd = dd; best = i; } });
        if (best === null) return; usedA[o.id] = 1; usedR[best] = 1;
        var d = diffs(o, src[best]); if (d.length) diff.push({ o: o, r: src[best], d: d }); else same++;
      });
    }
    pass(0); pass(3);
    return {
      same: same, diff: diff,
      extra: app.filter(function (o) { return !usedA[o.id]; }),
      missing: src.filter(function (r, i) { return !usedR[i]; }),
      total: app.length, srcTotal: src.length
    };
  };
  function line(o) { return UI.ar(o.date) + ' · ' + f2(o.amount) + ' · ' + esc(itemName(o) || '—') + (o.accountId && !o.documentOnly ? ' · ' + esc(UI.accName(o.accountId)) : ''); }
  S.decReview = function () {
    var D = UI.D, h = UI.err(), r = D.dr;
    if (!r) {
      h += '<div class="card" style="font-size:14px;color:#5b6475">تقارن عمليات التطبيق من 1 ديسمبر 2026 بملف «تصحيح ديسمبر» (CSV، صفوف ديسمبر المعتمدة) وتعرض المختلف فقط. لا تغيّر شيئاً بنفسها، والإلغاء بيدك. يقرأ الملف على جوالك فقط. خذ نسخة احتياطية قبل أي إلغاء.</div><button class="cta" data-act="pickDec">اختيار ملف «العمليات»</button><input type="file" id="decfile" accept=".csv,text/csv,text/plain" hidden>';
      return UI.page('مراجعة ديسمبر', h);
    }
    h += '<div class="card"><div style="display:flex;justify-content:space-between"><span>عمليات التطبيق من 1 ديسمبر</span><b>' + UI.ar(r.total) + '</b></div><div style="display:flex;justify-content:space-between"><span>صفوف الملف</span><b>' + UI.ar(r.srcTotal) + '</b></div><div style="display:flex;justify-content:space-between"><span>مطابقة تماماً</span><b>' + UI.ar(r.same) + '</b></div><div style="display:flex;justify-content:space-between"><span>مختلفة</span><b>' + UI.ar(r.diff.length) + '</b></div><div style="display:flex;justify-content:space-between"><span>زائدة في التطبيق</span><b>' + UI.ar(r.extra.length) + '</b></div><div style="display:flex;justify-content:space-between"><span>ناقصة من التطبيق</span><b>' + UI.ar(r.missing.length) + '</b></div></div>';
    if (r.extra.length) {
      h += '<div class="sect">زائدة: في التطبيق وليست في الملف</div>';
      r.extra.forEach(function (o) { h += '<div class="card"><div data-go="opDetail" data-p=\'{"id":"' + o.id + '"}\'>' + line(o) + (o.note ? '<div class="s" style="font-size:12px;color:#5b6475">' + esc(String(o.note).slice(0, 80)) + '</div>' : '') + '</div><button class="mini sec" data-act="decVoid" data-id="' + o.id + '" style="margin-top:8px">إلغاء العملية</button></div>'; });
    }
    if (r.diff.length) {
      h += '<div class="sect">مختلفة: اضغط لفتحها وتعديلها</div>';
      r.diff.forEach(function (x) { h += '<button class="item" data-go="opDetail" data-p=\'{"id":"' + x.o.id + '"}\'><span>' + line(x.o) + '<div class="s">' + x.d.map(esc).join('<br>') + '</div></span>' + UI.ic('chev', 18) + '</button>'; });
    }
    if (r.missing.length) {
      h += '<div class="sect">ناقصة: في الملف وليست في التطبيق (أضفها يدوياً إن لزم)</div>';
      r.missing.forEach(function (x) { h += '<div class="card">' + UI.ar(x.date) + ' · ' + f2(x.amount) + ' · ' + esc(x.item || '—') + ' · ' + esc(x.pay || '') + '<div class="s" style="font-size:12px;color:#5b6475">' + esc(x.id) + (x.note ? ' · ' + esc(x.note.slice(0, 60)) : '') + '</div></div>'; });
    }
    if (!r.extra.length && !r.diff.length && !r.missing.length) h += '<div class="card">كل عمليات ديسمبر مطابقة للملف.</div>';
    var fixable = (r.diff || []).filter(function (x) { return x.d.some(function (t) { return t.indexOf('البند:') === 0; }); }).length;
    return UI.page('مراجعة ديسمبر', h, (fixable ? '<button class="cta" data-act="decApply">تصحيح البنود (' + UI.ar(fixable) + ' عملية)</button>' : '') + '<button class="cta sec" data-act="resetDec">اختيار ملف آخر</button>');
  };
  UI.extra.pickDec = function () { var f = document.getElementById('decfile'); if (f) f.click(); };
  UI.extra.resetDec = function () { UI.D = {}; UI.render(); };
  UI.extra.decFile = function (files) {
    if (!files || !files.length) return; var rd = new FileReader();
    rd.onload = function () {
      var p = UI.arcParse(String(rd.result));
      if (!p || p.type !== 'ops' || !p.rows.length) { UI.cur.err = ['الملف ليس شيت «العمليات» من «تهجير موحد».']; return UI.render(); }
      UI.cur.err = null; UI.D = { dr: UI.decCompare(p.rows), drRows: p.rows }; UI.render();
    };
    rd.readAsText(files[0]);
  };
  UI.extra.decVoid = function (t) {
    var id = t.dataset.id, o = E.op(UI.st, id); if (!o) return;
    if (!confirm('إلغاء عملية ' + o.date + ' بمبلغ ' + o.amount + '؟ يمكن استرجاعها من تفاصيلها.')) return;
    var r = E.voidOp(UI.st, id); if (!r.ok) { UI.cur.err = r.errors; return UI.render(); }
    UI.save({ ops: r.changed, transfers: 1 }).then(function () { UI.D = { dr: UI.decCompare(UI.D.drRows), drRows: UI.D.drRows }; UI.cur.err = null; UI.render(); UI.toast('أُلغيت العملية'); });
  };


  /* تصحيح البند فقط (لا يمس الأرصدة ولا التحويلات): يمر عبر E.editOp وقواعده، وما رفضته القواعد يبقى في القائمة لتعدله بيدك */
  UI.extra.decApply = function () {
    var r = UI.D.dr; if (!r) return;
    var todo = r.diff.filter(function (x) { return x.r.item && x.d.some(function (t) { return t.indexOf('البند:') === 0; }); });
    if (!todo.length) return;
    if (!confirm('تغيير البند في ' + todo.length + ' عملية؟ لا يتغير أي مبلغ أو رصيد. خذ نسخة احتياطية قبلها إن لم تكن فعلت.')) return;
    var changed = [], failed = [], ok = 0;
    todo.forEach(function (x) {
      var it = UI.st.items.filter(function (i) { return !i.archived && i.name === x.r.item; })[0];
      if (!it) { failed.push(x.o.date + ' ' + x.o.amount + ': لا بند باسم ' + x.r.item); return; }
      var res = E.editOp(UI.st, x.o.id, { itemId: it.id });
      if (!res.ok) { failed.push(x.o.date + ' ' + x.o.amount + ': ' + (res.errors || []).join(' ')); return; }
      ok++; (res.changed || []).forEach(function (o) { if (changed.indexOf(o) < 0) changed.push(o); });
    });
    UI.st.settings.dayClose = UI.st.settings.dayClose || {};
    Object.keys(UI.st.settings.dayClose).forEach(function (k) { if (k >= FROM) delete UI.st.settings.dayClose[k]; });
    if (UI.freezeDays) UI.freezeDays();
    UI.save({ ops: changed, transfers: 1, settings: 1 }).then(function () {
      UI.D = { dr: UI.decCompare(UI.D.drRows), drRows: UI.D.drRows }; UI.cur.err = failed.length ? ['لم تُعدَّل ' + failed.length + ': ' + failed.join(' | ')] : null; UI.render(); UI.toast('عُدّل البند في ' + ok + ' عملية');
    });
  };

  /* إرفاق رابط صورة أو ملف من درايف بأي عملية */
  S.opLink = function (p) {
    var o = E.op(UI.st, p.id); if (!o) return UI.page('مرفق', '<div class="empty">غير موجودة</div>');
    if (!UI.D || UI.D.lkFor !== o.id) UI.D = { lkFor: o.id, lk_img: o.img || '', lk_file: o.file || '' };
    var h = UI.err() + '<div class="card" style="font-size:14px;color:#5b6475">الصق رابط الصورة أو الملف من درايف (مثل https://drive.google.com/open?id=...). يجب أن يكون الرابط عاماً (أي شخص لديه الرابط يستعرضه). يُحفظ الرابط فقط، والصورة تبقى في درايف.</div>' +
      UI.rowText('رابط الصورة', 'lk_img', UI.D.lk_img, 'https://drive.google.com/...') + UI.rowText('رابط الملف', 'lk_file', UI.D.lk_file, 'اختياري');
    return UI.page('مرفق العملية', h, '<button class="cta" data-act="opLinkSave" data-id="' + o.id + '">حفظ</button>' + ((o.img || o.file) ? '<button class="cta danger" data-act="opLinkClear" data-id="' + o.id + '">إزالة المرفقات</button>' : ''));
  };
  UI.extra.opLinkSave = function (t) {
    var o = E.op(UI.st, t.dataset.id); if (!o) return; var D = UI.D, im = (D.lk_img || '').trim(), fl = (D.lk_file || '').trim();
    if ((im && !UI.driveId(im)) || (fl && !UI.driveId(fl))) { UI.cur.err = ['الرابط ليس رابط ملف من درايف. انسخه من «مشاركة ← نسخ الرابط».']; return UI.render(); }
    if (im) o.img = im; else delete o.img; if (fl) o.file = fl; else delete o.file;
    UI.save({ ops: [o] }).then(function () { UI.toast('حُفظ المرفق'); UI.D = {}; UI.cur.err = null; UI.back(); });
  };
  UI.extra.opLinkClear = function (t) {
    var o = E.op(UI.st, t.dataset.id); if (!o || !confirm('إزالة رابط المرفقات من هذه العملية؟ لا يُحذف شيء من درايف.')) return;
    delete o.img; delete o.img2; delete o.file; UI.save({ ops: [o] }).then(function () { UI.toast('أُزيلت الروابط'); UI.D = {}; UI.back(); });
  };
  document.addEventListener('change', function (e) { if (e.target.id === 'decfile') UI.extra.decFile(e.target.files); });
})();
