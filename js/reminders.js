/* J2 + «لاحقاً»: تأجيل التذكير 3 أيام، وإيقاف نوع كامل، وإيقاف عنصر واحد. للإظهار فقط، لا يمس أي رصيد ولا عملية. */
(function () {
  'use strict';
  var UI = window.UI, S = UI.screens, esc = UI.esc;
  var KINDS = [
    { id: 'charity', re: /^charity/, name: 'الصدقة الشهرية' },
    { id: 'budget', re: /^budget/, name: 'اعتماد ميزانية السنة' },
    { id: 'car', re: /^maint/, name: 'صيانة السيارات' },
    { id: 'backup', re: /^backup/, name: 'النسخة الاحتياطية اليدوية' },
    { id: 'drive', re: /^ds-/, name: 'الرفع إلى درايف' },
    { id: 'order', re: /^order/, name: 'الطلبيات المتأخرة' },
    { id: 'warranty', re: /^war/, name: 'انتهاء الضمان' },
    { id: 'renewal', re: /^ren/, name: 'تجديد الاشتراكات' },
    { id: 'trip', re: /^trip/, name: 'رحلة بلا تاريخ وصول' },
    { id: 'zakat', re: /^zk/, name: 'الزكاة' },
    { id: 'due', re: /^due-/, name: 'استحقاقات البنود' }
  ];
  var SNOOZE_DAYS = 3;
  var kindOf = function (key) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i].re.test(key || '')) return KINDS[i].id; return ''; };
  var off = function (id) { return !!((UI.st.settings.remOff || {})[id]); };
  var addDays = function (ymd, n) { var d = new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000); return d.toISOString().slice(0, 10); };

  var baseRem = UI.reminders;
  UI.reminders = function () {
    var gone = UI.st.settings.dismissed || {}, out = baseRem.apply(this, arguments).concat(UI.dueList().filter(function (r) { return !gone[r.key]; })), sn = UI.st.settings.snooze || {}, td = UI.today();
    return out.filter(function (r) { var k = kindOf(r.key); return !(k && off(k)) && !(sn[r.key] && sn[r.key] > td); });
  };
  var baseDue = UI.carDue;
  if (baseDue) UI.carDue = function () { return off('car') ? 0 : baseDue.apply(this, arguments); };

  /* بانتظار إجراء: «لاحقاً» تؤجل، و«إيقاف» تُخفي هذا التذكير نهائياً (الزران خلف «⋯») */
  UI.extra.remSnooze = function (t) {
    var s = UI.st.settings; s.snooze = s.snooze || {}; s.snooze[t.dataset.rkey] = addDays(UI.today(), SNOOZE_DAYS);
    UI.save({ settings: true }); UI.toast('يعود بعد ' + UI.ar(SNOOZE_DAYS) + ' أيام'); UI.render();
  };

  S.remSettings = function () {
    var s = UI.st.settings, nOff = Object.keys(s.dismissed || {}).filter(function (k) { return !/^ds-|^backup-/.test(k); }).length + Object.keys(s.snooze || {}).filter(function (k) { return s.snooze[k] > UI.today(); }).length;
    var h = '<div style="font-size:13px;color:#5b6475;margin:4px 0 10px">إيقاف نوع يخفيه من «بانتظار إجراء» ومن العدّاد، ولا يمس أي رصيد أو عملية. «لاحقاً» في التذكير يؤجله ' + UI.ar(SNOOZE_DAYS) + ' أيام، و«إيقاف» فيه يخفي ذلك التذكير وحده.</div>';
    h += KINDS.map(function (k) { return '<div class="row"><span class="l">' + esc(k.name) + '</span><button class="mini ' + (off(k.id) ? 'sec' : '') + '" data-act="remKind" data-k="' + k.id + '">' + (off(k.id) ? 'موقوف' : '✓ يعمل') + '</button></div>'; }).join('');
    h += '<div class="sect">المؤجل والموقوف</div><div class="row"><span class="l">تذكيرات مؤجلة أو موقوفة فرادى<small>' + UI.ar(nOff) + ' الآن</small></span><button class="mini sec" data-act="remReset">أعدها كلها</button></div>';
    return UI.page('التذكيرات', h);
  };
  UI.extra.remKind = function (t) { var s = UI.st.settings; s.remOff = s.remOff || {}; s.remOff[t.dataset.k] = !s.remOff[t.dataset.k]; UI.save({ settings: true }); UI.render(); };
  UI.extra.remReset = function () {
    var s = UI.st.settings; s.snooze = {}; s.dismissed = {};
    UI.save({ settings: true }); UI.toast('أُعيدت التذكيرات'); UI.render();
  };

  var baseSettings = S.settings;
  S.settings = function () {
    var h = baseSettings.apply(this, arguments), mark = '<div class="sect">البيانات</div>';
    var row = '<button class="item" data-go="remSettings"><span>التذكيرات<div class="s">إيقاف نوع، أو إعادة ما أُجِّل</div></span>' + UI.ic('chev', 18) + '</button>';
    return typeof h === 'string' && h.indexOf(mark) > -1 ? h.replace(mark, row + mark) : h;
  };

  /* ---------- مواعيد استحقاق البنود السنوية: تتكرر كل سنة. المبلغ للتذكير والتعبئة فقط، وتغييره لا يمس ما سُجّل ---------- */
  var E = window.Engine;
  var addMonth = function (ymd) { var p = ymd.split('-').map(Number), y = p[0], m = p[1] + 1; if (m > 12) { m = 1; y++; } var last = new Date(Date.UTC(y, m, 0)).getUTCDate(); return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + Math.min(p[2], last)).slice(-2); };
  var inYear = function (first, y) { var md = first.slice(5); if (md === '02-29' && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1) md = '02-28'; return y + '-' + md; };
  UI.dueList = function () {
    var s = UI.st, td = UI.today(), lim = addMonth(td), done = {}, out = [];
    s.ops.forEach(function (o) { if (!o.voided && o.dueRef) done[o.dueRef] = 1; });
    s.items.forEach(function (it) {
      if (it.archived) return;
      (it.dues || []).forEach(function (d) {
        for (var y = Number(d.first.slice(0, 4)); ; y++) {
          var on = inYear(d.first, y); if (on > lim) break;
          var ref = d.id + ':' + y; if (done[ref]) continue;
          out.push({ key: 'due-' + ref, due: { itemId: it.id, ref: ref, date: on, amount: d.amount, label: d.label || '', party: d.party }, on: on,
            text: it.name + (d.label ? ' · ' + d.label : '') + (d.amount ? ' · ' + UI.f2(d.amount) : '') + (on < td ? ' · متأخر منذ ' : ' · موعده ') + UI.dateShort(on) });
        }
      });
    });
    return out.sort(function (a, b) { return a.on < b.on ? -1 : 1; });
  };
  UI.extra.logDue = function (t) {
    var r = UI.dueList().filter(function (x) { return x.key === t.dataset.rkey; })[0]; if (!r) return UI.render();
    var d = r.due;
    UI.D = { itemId: d.itemId, amountStr: d.amount ? String(d.amount) : '', date: UI.today(), accountId: UI.st.settings.mainAccount.annual, note: d.label, dueRef: d.ref, dueItem: d.itemId, dueDate: d.date, supplier: d.party && E.byId(UI.st.people, d.party) ? UI.personName(d.party) : '' };
    UI.go('amount');
  };
  S.itemDues = function (p) {
    var it = E.item(UI.st, p.id), D = UI.D;
    if (D.dueFor !== it.id) {
      D = UI.D = { dueFor: it.id, dids: (it.dues || []).map(function (d) { return d.id; }) };
      (it.dues || []).forEach(function (d) { D['dp_' + d.id] = d.party ? UI.personName(d.party) : ''; D['dd_' + d.id] = d.first; D['da_' + d.id] = d.amount ? String(d.amount) : ''; D['dl_' + d.id] = d.label || ''; });
    }
    var h = '<div style="font-size:13px;color:#5b6475;padding:4px 2px 10px">دفعات «' + esc(it.name) + '» وتتكرر كل سنة. يجيك التذكير قبل الموعد بشهر ولا يخصم شيئاً. تغيير المبلغ لا يمس ما سجلته.</div>' + UI.err();
    h += D.dids.map(function (id) {
      var v = D['dd_' + id] || '';
      return '<div class="card">' + UI.rowText('الوصف', 'dl_' + id, D['dl_' + id], 'مثال: إيجار') +
        '<div class="row"><span class="l">أول موعد</span><span class="v">' + (v ? UI.dateShort(v) + ' ' + UI.ar(v.slice(0, 4)) : 'اختر') + UI.ic('chev', 18) + '</span><input class="ov" type="date" id="dd_' + id + '" aria-label="أول موعد" value="' + v + '"></div>' +
        UI.rowText('المبلغ', 'da_' + id, D['da_' + id], 'اختياري', '', 'decimal') + UI.rowText('الجهة المستحقة', 'dp_' + id, D['dp_' + id], 'اختياري', 'duepeople') + '<button class="mini sec" data-act="dueDel" data-id="' + id + '">حذف الموعد</button></div>';
    }).join('');
    h += '<datalist id="duepeople">' + UI.st.people.map(function (p) { return '<option value="' + UI.esc(p.name) + '">'; }).join('') + UI.looseNames().map(function (x) { return '<option value="' + UI.esc(x.name) + '">'; }).join('') + '</datalist>';
    h += '<button class="item" data-act="dueAdd"><span style="color:#1557b0">＋ موعد</span></button>';
    return UI.page('مواعيد ' + it.name, h, '<button class="cta" data-act="dueSave" data-id="' + it.id + '">حفظ</button>');
  };
  UI.extra.dueAdd = function () { UI.D.dids.push(E.newId('du')); UI.render(); };
  UI.extra.dueDel = function (t) { UI.D.dids = UI.D.dids.filter(function (x) { return x !== t.dataset.id; }); UI.render(); };
  UI.extra.dueSave = function (t) {
    var it = E.item(UI.st, t.dataset.id), D = UI.D;
    if (D.dids.some(function (id) { return !D['dd_' + id]; })) { D.err = ['اختر تاريخ كل موعد، أو احذفه.']; return UI.render(); }
    it.dues = D.dids.map(function (id) { var a = UI.pf(D['da_' + id]); var nm = (D['dp_' + id] || '').trim(), pt = nm ? UI.partyEnsure(nm, 'friend') : null; return { id: id, first: D['dd_' + id], amount: a > 0 ? a : 0, label: (D['dl_' + id] || '').trim(), party: pt ? pt.id : undefined }; });
    UI.save({ items: 1, people: 1 }).then(function () { UI.D = {}; UI.toast('تم الحفظ'); UI.back(); });
  };
})();
