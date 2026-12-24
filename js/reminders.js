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
    { id: 'est', re: /^est\d/, name: 'عمليات بتقدير للمراجعة' }
  ];
  var SNOOZE_DAYS = 3;
  var kindOf = function (key) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i].re.test(key || '')) return KINDS[i].id; return ''; };
  var off = function (id) { return !!((UI.st.settings.remOff || {})[id]); };
  var addDays = function (ymd, n) { var d = new Date(Date.parse(ymd + 'T00:00:00Z') + n * 86400000); return d.toISOString().slice(0, 10); };

  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), sn = UI.st.settings.snooze || {}, td = UI.today();
    return out.filter(function (r) { var k = kindOf(r.key); return !(k && off(k)) && !(sn[r.key] && sn[r.key] > td); });
  };
  var baseDue = UI.carDue;
  if (baseDue) UI.carDue = function () { return off('car') ? 0 : baseDue.apply(this, arguments); };

  /* بانتظار إجراء: «لاحقاً» تؤجل، و«إيقاف» تُخفي هذا التذكير نهائياً */
  var basePending = S.pending;
  S.pending = function () {
    var h = basePending.apply(this, arguments); if (typeof h !== 'string') return h;
    return h.replace(/<button class="mini sec" data-act="dismiss" data-rkey="([^"]+)">لاحقاً<\/button>/g,
      '<button class="mini sec" data-act="remSnooze" data-rkey="$1">لاحقاً</button><button class="mini sec" data-act="dismiss" data-rkey="$1">إيقاف</button>');
  };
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
})();
