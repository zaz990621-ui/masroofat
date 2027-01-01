/* K9 غربلة الإعدادات (0.2.96): ست صفوف بلا أقسام. النسخ الاحتياطي في نقطة الرئيسية، والميزانية صفحة واحدة. */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0;

  /* النقطة: أحدث نسخة من اليدوي ورفع درايف الناجح */
  UI.backupAge = function () {
    var le = UI.st.settings.lastExport, t1 = le ? Date.parse(le) : 0, t2 = UI.drive && UI.drive.lastOk ? UI.drive.lastOk() : 0, best = Math.max(t1 || 0, t2 || 0);
    if (!best) return { days: null, cls: 'r', text: 'لم تُنسخ نسخة بعد' };
    var L = new Date(best), ymd = L.getFullYear() + '-' + String(L.getMonth() + 1).padStart(2, '0') + '-' + String(L.getDate()).padStart(2, '0');
    var d = Math.max(0, Math.round((Date.parse(UI.today() + 'T00:00:00Z') - Date.parse(ymd + 'T00:00:00Z')) / 86400000));
    return { days: d, cls: d >= 3 ? 'r' : d >= 1 ? '' : 'g', text: d < 1 ? 'نُسخت اليوم' : 'لم تُنسخ منذ ' + UI.ar(d) + (d === 1 ? ' يوم' : d === 2 ? ' يومين' : ' أيام') };
  };

  /* صفحة النسخ: صف درايف داخلها */
  var baseBackup = S.backup;
  S.backup = function () {
    var h = baseBackup.apply(this, arguments), mark = '<div class="sect">استعادة</div>';
    if (typeof h !== 'string' || !UI.drive || !UI.drive.status || h.indexOf(mark) < 0) return h;
    var s = UI.drive.status(), col = s.c === '#1f8f5a' ? '#1f8f5a' : s.c === '#c0392b' ? '#c0392b' : '#e0a020';
    var row = '<div class="sect">النسخ إلى درايف</div><button class="item" data-go="driveSync"><span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:' + col + ';margin-left:8px"></span>الرفع التلقائي<div class="s">' + esc(s.t) + '</div></span>' + UI.ic('chev', 18) + '</button>';
    return h.replace(mark, row + mark);
  };

  /* الحسابات: صف المحافظ داخلها */
  var baseAcc = S.settingsAccounts;
  S.settingsAccounts = function () {
    var h = baseAcc.apply(this, arguments), mark = '<button class="item" data-go="accountNew">';
    if (typeof h !== 'string' || h.indexOf(mark) < 0) return h;
    var on = !!(UI.st.settings && UI.st.settings.fx);
    return h.replace(mark, '<button class="item" data-go="fxHome"><span>المحافظ<div class="s">' + (on ? 'مفعّلة' : 'غير مفعّلة') + '</div></span>' + UI.ic('chev', 18) + '</button>' + mark);
  };

  /* عن التطبيق: سياسة الاستخدام داخله */
  var baseAbout = S.about;
  S.about = function () {
    var h = baseAbout.apply(this, arguments);
    if (typeof h !== 'string') return h;
    return h.replace('<div class="row">', '<button class="item" data-go="charter"><span>سياسة الاستخدام<div class="s">الميثاق، الإصدار ' + esc(window.CHARTER_VERSION || '') + '</div></span>' + UI.ic('chev', 18) + '</button><div class="row">');
  };

  /* الإعدادات: ستة صفوف */
  S.settings = function () {
    var T = UI.budgetTarget(), lk = UI.budgetLocked(T), er = E.audit(UI.st).filter(function (r) { return r.level === 'err'; }).length;
    var dot = function (c) { return '<span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:' + c + ';margin-left:8px"></span>'; };
    var row = function (go, title, sub, lead) { return '<button class="item" data-go="' + go + '"><span>' + (lead || '') + title + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + UI.ic('chev', 18) + '</button>'; };
    var h = row('settingsMoney', 'الميزانية', 'اليومية والراتب والسقف وميزانية السنة');
    h += row('settingsItems', 'البنود', 'الأسماء والوسوم وما يُسأل عنه عند الإدخال');
    h += row('settingsAccounts', 'الحسابات والأرصدة', 'الأرصدة الافتتاحية ومصادر الدفع والمحافظ');
    h += row('remSettings', 'التذكيرات', 'إيقاف نوع، أو إعادة ما أُجِّل');
    h += row('tools', 'أدوات متقدمة', er ? UI.ar(er) + ' خطأ في سلامة البيانات يحتاج مراجعة' : 'فحص السلامة، استيراد، ضبط الرصيد', dot(er ? '#c0392b' : '#1f8f5a'));
    h += row('about', 'عن التطبيق', 'الإصدار ' + APP_VERSION + ' · السياسة');
    return UI.page('الإعدادات', h);
  };

  /* الميزانية: اليومية (هذا الشهر والتالي) والراتب وسقف الاحتياط وميزانية السنة */
  S.settingsMoney = function () {
    var s = UI.st, set = s.settings, cur = E.monthOf(UI.today()), start = E.monthOf(set.systemStart), months = [];
    if (UI.D && UI.D.bmAll) { var m = start; while (m <= UI.shiftMonth(cur, 1) && months.length < 40) { months.push(m); m = UI.shiftMonth(m, 1); } }
    else months = [cur, UI.shiftMonth(cur, 1)];
    var T = UI.budgetTarget(), lk = UI.budgetLocked(T);
    var h = '<div class="sect">اليومية</div>' + months.map(function (m) { return UI.numRow(UI.monthName(m), 'rate_' + m, (set.dailyRates || {})[m] || '', 'اليومية'); }).join('');
    h += '<button class="item" data-act="bmToggle"><span style="color:#1557b0">' + (UI.D && UI.D.bmAll ? 'عرض هذا الشهر والتالي فقط' : 'تعديل أشهر أخرى') + '</span></button>';
    h += '<div class="sect">الراتب والاحتياط</div>' + UI.numRow('الراتب الشهري', 'set_salary', set.salary || '') + UI.numRow('سقف الاحتياط', 'set_reserveCap', set.reserveCap || '') + UI.numRow('سقف الدين', 'set_loanCap', set.loanCap || '', '0 يعطّله');
    h += UI.numRow('نبّهني إذا نزلت الرقمية عن', 'set_lowCard', set.lowCard == null ? 200 : set.lowCard, '0 يعطّله');
    var W = UI.yearSetup(), open_ = !!(W && !UI.budgetLocked(W));
    h += '<div class="sect">ميزانية السنة</div><button class="item" data-go="budgetWindow"><span><span style="display:inline-block;width:10px;height:10px;border-radius:5px;background:' + (open_ ? '#e0a020' : '#1f8f5a') + ';margin-left:8px"></span>ميزانية السنة<div class="s">' + (open_ ? 'تجهيز ' + W : 'المعتمد والمصروف') + '</div></span>' + UI.ic('chev', 18) + '</button>';
    return UI.page('الميزانية', h, '<button class="cta" data-act="saveBudgetHub">حفظ</button>');
  };
  UI.extra.bmToggle = function () { UI.D.bmAll = !UI.D.bmAll; UI.render(); };
  UI.extra.saveBudgetHub = function () {
    var set = UI.st.settings; set.dailyRates = set.dailyRates || {};
    document.querySelectorAll('[id^=rate_]').forEach(function (i) { var m = i.id.slice(5), v = UI.pf(i.value); if (v > 0) set.dailyRates[m] = v; else delete set.dailyRates[m]; });
    ['salary', 'reserveCap', 'loanCap', 'lowCard'].forEach(function (k) { var el = document.getElementById('set_' + k); if (!el) return; var v = UI.pf(el.value); set[k] = isNaN(v) ? 0 : v; });
    UI.save({ settings: 1 }).then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };
})();
