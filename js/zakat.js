/* قسم «الزكاة» (J1، الميثاق 11): المتبقي، السنوات، الحالات والبلاغات، الدفعات، واستيراد ردود الفورمز.
   الدفعة الجديدة مصروف عادي (العطاء، وسم «زكاة»، استثنائي من الاحتياط). المستورد سجل زكاة فقط ولا يمس أي رصيد. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, Z = Zakat, S = UI.screens, esc = UI.esc, f2 = UI.f2, ar = UI.ar;
  var X = UI.extra = UI.extra || {};
  var PROV = ['موجود', 'مطلّق', 'عاجز', 'متوفى'];

  /* ---------- أدوات ---------- */
  function all(kind) { return (UI.st.files || []).filter(function (f) { return f.kind === kind; }); }
  function byId(id) { return (UI.st.files || []).filter(function (f) { return f.id === id; })[0]; }
  function put(rec) { UI.st.files = UI.st.files || []; if (!byId(rec.id)) UI.st.files.push(rec); }
  function save() { return UI.save({ files: 1 }); }
  function removeFiles(ids) { UI.st.files = UI.st.files.filter(function (f) { return ids.indexOf(f.id) < 0; }); return UI.store.deleteIds('files', ids); }
  function cfg() { var c = Z.cfg(UI.st); if (!c) { c = { id: 'zk_cfg', kind: 'zkcfg', owners: [] }; put(c); } return c; }
  function selfId() { var c = Z.cfg(UI.st), id = c && c.selfId; return id && E.byId(UI.st.people, id) ? id : ''; }
  function owner(id) { return id === 'me' ? (selfId() ? UI.personName(selfId()) : 'أنا') : UI.personName(id); }
  function caseName(id) { var c = id && byId(id); return c ? c.name : ''; }
  function fail(e) { UI.cur.err = e; UI.render(); window.scrollTo(0, document.body.scrollHeight); }
  function pj(o) { return " data-p='" + esc(JSON.stringify(o)) + "'"; }
  function item(go, p, title, sub, right) { return '<button class="item" data-go="' + go + '"' + (p ? pj(p) : '') + '><span>' + title + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span>' + (right != null ? '<span class="amt">' + right + '</span>' : UI.ic('chev', 18)) + '</button>'; }
  function num(v) { var x = UI.pf(v); return isFinite(x) && x > 0 ? x : 0; }
  function val(v) { return v ? String(v) : ''; }
  function field(label, id, v, sub, mode) { return '<div class="row"><label class="l" for="' + id + '">' + label + (sub ? '<small>' + sub + '</small>' : '') + '</label><input class="inl" id="' + id + '" inputmode="' + (mode || 'decimal') + '" value="' + esc(v == null ? '' : v) + '" style="direction:ltr" autocomplete="off"></div>'; }
  function gdate(d) { var p = d.split('-').map(Number); return ar(p[2]) + '/' + ar(p[1]) + '/' + ar(p[0]); }
  function hdate(d) { var h = Z.hijri(d); return ar(h.d) + '/' + ar(h.m) + '/' + ar(h.y); }

  /* المال والذهب يُعتمد كل واحد لحاله، فالسنة «معتمدة» إذا اعتُمد الاثنان فقط */
  function yearStatus(x) {
    if (x.money === 'ok' && x.gold === 'ok') return 'معتمدة';
    if (x.money === 'ok') return 'المال معتمد · الذهب لم يُعتمد';
    if (x.gold === 'ok') return 'الذهب معتمد · المال لم يُعتمد';
    return x.money || x.gold ? 'مسودة' : 'لم تُدخل';
  }

  /* ---------- الرئيسية ---------- */
  /* مكونات العرض: شريط المخرج من المستحق، وشارة الحالة */
  function bar(w) {
    var pct = w.due > 0 ? Math.min(100, Math.round(w.paid / w.due * 100)) : w.paid > 0 ? 100 : 0;
    return '<div class="zk-bar' + (w.due > 0 && w.left <= 0 ? ' full' : '') + '"><i style="width:' + pct + '%"></i></div>';
  }
  function badge(w) {
    if (!w.due && !w.paid) return '<span class="zk-badge off">ما فيه مستحق</span>';
    if (w.left > 0) return '<span class="zk-badge due">باقي ' + f2(w.left) + '</span>';
    return '<span class="zk-badge ok">' + (w.left < 0 ? 'زيادة ' + f2(-w.left) : 'تم ✓') + '</span>';
  }
  function ownerBox(id, w, o) {
    var name = owner(id);
    return '<button class="zk-p" data-go="person"' + pj({ id: id }) + '><span class="zk-ph"><span class="zk-av">' + esc(name.trim().charAt(0)) + '</span><span class="zk-nm">' + esc(name) + '</span>' + badge(w) + '</span>' + bar(w) +
      '<span class="zk-pf"><span>أخرج ' + f2(w.paid) + ' من ' + f2(w.due) + '</span>' + (o ? '<span class="zk-badge owe">لك عنده ' + f2(o) + '</span>' : '') + '</span></button>';
  }
  function tile(go, n, label, dot) { return '<button class="zk-tile" data-go="' + go + '"><b>' + n + '</b><span>' + label + '</span>' + (dot ? '<i>' + ar(dot) + '</i>' : '') + '</button>'; }
  S.zakat = function () {
    var s = Z.summary(UI.st), now = Z.hijri(UI.today()).y, h = '';
    var me = s.byOwner.me, own = Z.owners(UI.st), done = me.due > 0 && me.left <= 0;
    h += '<div class="zk-top zk-hero' + (done ? ' done' : '') + '"><small>' + (me.left < 0 ? 'أخرجت زيادة' : done ? 'زكاتك مكتملة ✓' : 'المتبقي عليك') + '</small><b>' + f2(Math.abs(me.left)) + '</b>' + bar(me) + '<div><span>المستحق<em>' + f2(me.due) + '</em></span><span>المخرج<em>' + f2(me.paid) + '</em></span></div></div>';
    h += '<div class="zk-tiles">' + tile('zkCases', ar(all('zkcase').length), 'الحالات', openReports().length) + tile('zkPays', ar(Z.payments(UI.st).length), 'الدفعات') + tile('zkOwners', ar(own.length), 'من تزكي عنهم') + '</div>';
    if (own.length > 1) h += '<div class="sect">عن غيرك</div>' + own.filter(function (id) { return id !== 'me'; }).map(function (id) { return ownerBox(id, s.byOwner[id], Z.owed(UI.st, id).amount); }).join('');
    if (s.draft > 0) h += '<div class="zk-note">فيه ' + f2(s.draft) + ' في سنوات لم تُعتمد، وما دخلت في المتبقي.</div>';
    if (s.before) h += '<div class="zk-note">' + ar(s.before) + ' دفعة قبل ' + ar(Z.FIRST) + ' محفوظة وما تدخل في الحساب.</div>';
    var used = [], empty = [];
    for (var y = now; y >= Z.FIRST; y--) {
      var x = s.byYear[y] || { due: 0, draft: 0, paid: 0, money: '', gold: '' };
      var st = yearStatus(x), dot = x.money === 'approved' && x.gold === 'approved' ? ' ok' : x.due || x.draft ? ' due' : '';
      var row = item('zkYear', { y: y }, '<span class="zk-dot' + dot + '"></span>' + ar(y) + ' هـ', st + (x.paid ? ' · المخرج ' + f2(x.paid) : ''), x.due || x.draft ? f2(x.due + x.draft) : '—');
      (y === now || x.due || x.draft || x.paid || st !== 'لم تُدخل' ? used : empty).push(row);
    }
    h += '<div class="sect">السنوات' + (own.length > 1 ? ' · مجموع الجميع' : '') + '</div><div class="zk-card">' + used.join('') + '</div>';
    if (empty.length) h += '<details class="zk-more"><summary>سنوات ما أدخلت أرقامها (' + ar(empty.length) + ')</summary><div class="zk-card">' + empty.join('') + '</div></details>';
    h += '<div class="zk-card zk-old">' + item('zkImport', null, 'استيراد ردود الفورمز', 'ملف Excel أو CSV من الجوال') + '</div>';
    return UI.page('الزكاة', h);
  };

  /* ---------- من تزكي عنهم ---------- */
  S.zkOwners = function () {
    var own = Z.owners(UI.st);
    var h = '<div class="zk-note">نفس أشخاص التطبيق، ما فيه تعريف مستقل. أضف من يملك مالاً أو ذهباً. كل واحد له نصابه لحاله.</div>';
    var fam = UI.st.people.filter(function (p) { return (p.ptype ? p.ptype === 'family' : p.isFamily) && own.indexOf(p.id) < 0; });
    h += UI.rowSel('أنت في قائمة الأشخاص', 'zkself', [{ v: '', t: 'ما أضفت نفسي' }].concat(fam.map(function (p) { return { v: p.id, t: p.name }; })), selfId());
    h += own.map(function (id) { return '<div class="row"><span class="l">' + esc(owner(id)) + '</span>' + (id === 'me' ? '' : '<button class="mini sec" data-act="zkOwnerDel" data-id="' + id + '">إزالة</button>') + '</div>'; }).join('');
    var opts = [{ v: '', t: 'اختر من أشخاص العائلة' }].concat(fam.filter(function (p) { return p.id !== selfId(); }).map(function (p) { return { v: p.id, t: p.name }; })).concat([{ v: '__new', t: '＋ شخص جديد…' }]);
    h += UI.rowSel('أضف', 'zkadd', opts, '');
    h += '<div class="zk-note">تظهر هنا أسماء «العائلة» فقط. إذا ما لقيت الشخص، غيّر نوعه إلى «عائلة» من «الأشخاص والجهات».</div>';
    return UI.page('من تزكي عنهم', h);
  };
  X.zkOwnerDel = function (t) {
    var id = t.dataset.id;
    if (all('zkyear').some(function (r) { return (r.money || {})[id] || (r.gold || {})[id]; })) return UI.toast('له أرقام في سنوات سابقة، ما يُزال');
    if (Z.payments(UI.st).some(function (x) { return x.owner === id; })) return UI.toast('له دفعات زكاة، ما يُزال');
    var c = cfg(); c.owners = c.owners.filter(function (x) { return x !== id; }); save().then(UI.render);
  };
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'zkself' || !UI.cur || UI.cur.name !== 'zkOwners') return;
    var v = e.target.value === '__new' ? UI.D.zkself : e.target.value; delete UI.D.zkself;
    cfg().selfId = v || ''; save().then(UI.render);
  });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'zkadd' || !UI.cur || UI.cur.name !== 'zkOwners') return;
    var id = UI.D.zkadd; delete UI.D.zkadd; if (!id || id === '__new') return UI.render();
    var p = E.byId(UI.st.people, id); if (p && !p.ptype) p.isFamily = true;
    var c = cfg(); if (c.owners.indexOf(id) < 0) c.owners.push(id);
    UI.save({ files: 1, people: 1 }).then(UI.render);
  });

  /* ---------- السنة ---------- */
  function prevWith(y, key) {
    return all('zkyear').filter(function (r) { return r.y < y && r[key] && Object.keys(r[key]).length; }).sort(function (a, b) { return b.y - a.y; })[0];
  }
  function draftFrom(y) {
    var rec = Z.yearRec(UI.st, y), D = { zfor: 'y' + y }, own = Z.owners(UI.st);
    var gold = rec && rec.gold ? rec.gold : ((prevWith(y, 'gold') || {}).gold || {});
    D.goldCopied = !(rec && rec.gold) && Object.keys(gold).length > 0;
    own.forEach(function (id) {
      var m = ((rec && rec.money) || {})[id] || {}, w = gold[id] || {};
      D['zk_c_' + id] = val(m.cash); D['zk_i_' + id] = val(m.invest); if (id === 'me') D.zk_l_me = val(m.loans);
      D['zk_g24_' + id] = val(w.g24); D['zk_g21_' + id] = val(w.g21); D['zk_g18_' + id] = val(w.g18);
    });
    var p = Z.prices(y, rec);
    D.zk_nisab = val(p.nisab); D.zk_price = val(p.g24);
    D.zk_dm = Z.dueDate(y, 'money', rec); D.zk_dg = Z.dueDate(y, 'gold', rec);
    return D;
  }
  /* يبني سجل السنة من المسودة. القسم المعتمد لا يتغير */
  function recFrom(y) {
    var D = UI.D, old = Z.yearRec(UI.st, y), rec = old ? JSON.parse(JSON.stringify(old)) : { id: 'zk_y' + y, kind: 'zkyear', y: y };
    var appr = rec.appr || {}, own = Z.owners(UI.st), p = Z.PRICES[y] || {}, money = {}, gold = {};
    own.forEach(function (id) {
      var m = { cash: num(D['zk_c_' + id]), invest: num(D['zk_i_' + id]) }; if (id === 'me') m.loans = num(D.zk_l_me);
      if (m.cash || m.invest || m.loans) money[id] = m;
      var w = { g24: num(D['zk_g24_' + id]), g21: num(D['zk_g21_' + id]), g18: num(D['zk_g18_' + id]) };
      if (w.g24 || w.g21 || w.g18) gold[id] = w;
    });
    if (!appr.money) { rec.money = money; var n = num(D.zk_nisab); rec.nisab = n && n !== p.n ? n : undefined; }
    if (!appr.gold) {
      /* الأوزان المنسوخة من سنة سابقة تظهر في الخانات ولا تُحفظ إلا بحفظ أو اعتماد */
      rec.gold = gold; var g = num(D.zk_price); rec.g24 = g && g !== p.g ? g : undefined;
    }
    rec.date = { money: D.zk_dm, gold: Z.split(y) ? D.zk_dg : D.zk_dm };
    return rec;
  }
  function resultHtml(y, sec) {
    var rec = recFrom(y), a = rec.appr && rec.appr[sec], c = Z.calc(y, rec, Z.owners(UI.st));
    var rows = a ? a.rows : c.rows.filter(function (r) { return sec === 'money' ? r.money > 0 : r.pure > 0; });
    if (sec === 'gold' && !a && c.hasGold && !c.g24) return '<div class="zk-res"><span>سعر الجرام غير متوفر</span><b>—</b></div>';
    var nisab = a ? a.nisab : c.nisab;
    var line = function (name, sub, due) { return '<div class="zk-line"><span>' + esc(name) + '<small>' + sub + '</small></span><b>' + due + '</b></div>'; };
    /* قبل الاعتماد يظهر كل مالك، وبعده أصحاب الأرقام المعتمدة فقط */
    var list = a ? rows : Z.owners(UI.st).map(function (id) { return rows.filter(function (r) { return r.owner === id; })[0] || { owner: id }; });
    var h = list.map(function (r) {
      if (!(sec === 'money' ? r.money > 0 : r.pure > 0)) return line(owner(r.owner), sec === 'money' ? 'ما فيه أرصدة' : 'ما فيه ذهب', '—');
      var due = sec === 'money' ? r.moneyDue : r.goldDue, base = sec === 'money' ? f2(r.money) : f2(r.pure) + ' جم خالص = ' + f2(r.goldValue);
      return line(owner(r.owner), base + ' · ' + Z.status(sec, r, nisab), sec === 'money' && !nisab ? '—' : f2(due));
    }).join('');
    var tot = a ? a.due : sec === 'money' ? c.moneyDue : c.goldDue;
    return h + '<div class="zk-res"><span>' + (a ? 'المعتمد' : 'المستحق') + '</span><b>' + f2(tot) + '</b></div>';
  }
  S.zkYear = function (p) {
    var y = Number(p.y); if (UI.D.zfor !== 'y' + y) { UI.D = draftFrom(y); setTimeout(function () { autoPrice(y); }, 0); }
    var D = UI.D, rec = Z.yearRec(UI.st, y), appr = (rec && rec.appr) || {}, own = Z.owners(UI.st), split = Z.split(y);
    var dis = function (h, on) { return on ? h.replace(/<input /g, '<input disabled ') : h; };
    var dateRow = function (label, id, d) { return UI.rowDate(label, id, d).replace('<span class="v">', '<span class="v"><small class="zk-h">' + hdate(d) + ' هـ</small>'); };
    var btn = function (sec) {
      return appr[sec] ? '<button class="btn2" data-act="zkReopen" data-y="' + y + '" data-s="' + sec + '">إعادة فتح</button>' : '<button class="cta" data-act="zkApprove" data-y="' + y + '" data-s="' + sec + '">اعتماد ' + (sec === 'money' ? 'المال' : 'الذهب') + '</button>';
    };
    var h = UI.err();
    /* المال */
    h += '<div class="sect">المال' + (appr.money ? ' ✓' : '') + '</div>';
    var hm = dateRow(split ? 'تاريخ الجرد' : 'تاريخ الجرد (مال وذهب)', 'zk_dm', D.zk_dm);
    hm += field('نصاب النقود', 'zk_nisab', D.zk_nisab, 'قيمة ' + ar(Z.SILVER_G) + ' جم فضة، لكل واحد');
    own.forEach(function (id) {
      if (own.length > 1) hm += '<div class="zk-own">' + esc(owner(id)) + '</div>';
      hm += field('النقد والأرصدة', 'zk_c_' + id, D['zk_c_' + id], 'الجاري ونقد المحافظ') + field('الاستثمار', 'zk_i_' + id, D['zk_i_' + id], 'أسهم المضاربة بقيمتها؛ أسهم الأرباح لا');
      if (id === 'me') hm += field('سلف لك تدخلها', 'zk_l_me', D.zk_l_me);
    });
    h += dis(hm, appr.money);
    if (y > Z.LAST_SPLIT && !appr.money) h += '<button class="item" data-act="zkFill"><span style="color:#1557b0">عبّئ أرصدتي من التطبيق<div class="s">كل أرصدتك، والعملات بتكلفتها بالريال، ما عدا حساب اسمه أمانة أو أبناء</div></span></button>';
    h += '<div id="zkr_money">' + resultHtml(y, 'money') + '</div>' + btn('money');
    /* الذهب */
    h += '<div class="sect">الذهب' + (appr.gold ? ' ✓' : '') + '</div>';
    if (D.goldCopied && !appr.gold) h += '<div class="zk-note">الأوزان منقولة من سنة سابقة، عدّلها إذا تغيرت.</div>';
    var hg = split ? dateRow('تاريخ الاستحقاق', 'zk_dg', D.zk_dg) : '';
    own.forEach(function (id) {
      if (own.length > 1) hg += '<div class="zk-own">' + esc(owner(id)) + '</div>';
      hg += '<div class="zk-g3">' + ['24', '21', '18'].map(function (k) { return '<label>عيار ' + ar(k) + '<input class="inl" id="zk_g' + k + '_' + id + '" inputmode="decimal" placeholder="جرام" value="' + esc(D['zk_g' + k + '_' + id] || '') + '" autocomplete="off"></label>'; }).join('') + '</div>';
    });
    hg += field('سعر جرام ٢٤', 'zk_price', D.zk_price, rec && rec.priceAt ? 'سعر ' + gdate(rec.priceAt) : '');
    h += dis(hg, appr.gold);
    if (y >= Z.LAST_SPLIT && (!appr.gold || !appr.money)) h += '<button class="item" data-act="zkPrice" data-y="' + y + '"><span style="color:#1557b0">اجلب سعر الذهب والفضة<div class="s">بتاريخ الاستحقاق، أو اليوم إن ما جاء</div></span></button>';
    h += '<div id="zkr_gold">' + resultHtml(y, 'gold') + '</div>' + btn('gold');
    return UI.page('زكاة ' + ar(y), h, appr.money && appr.gold ? '' : '<button class="cta sec" data-act="zkSaveYear" data-y="' + y + '">حفظ بدون اعتماد</button>');
  };
  function liveCalc() {
    if (!UI.cur || UI.cur.name !== 'zkYear') return;
    var y = Number(UI.cur.p.y);
    ['money', 'gold'].forEach(function (s) { var el = document.getElementById('zkr_' + s); if (el) el.innerHTML = resultHtml(y, s); });
  }
  /* هذا المستمع يسبق مستمع التطبيق، فيخزّن القيمة قبل الحساب */
  document.addEventListener('input', function (e) { var el = e.target; if (/^zk_/.test(el.id || '') && el.type !== 'date') { UI.D[el.id] = UI.nd(el.value); liveCalc(); } });
  X.zkSaveYear = function (t) {
    var rec = recFrom(Number(t.dataset.y)), old = byId(rec.id);
    if (old) UI.st.files[UI.st.files.indexOf(old)] = rec; else put(rec);
    save().then(function () { UI.D = {}; UI.toast('تم الحفظ'); UI.back(); });
  };
  X.zkApprove = function (t) {
    var y = Number(t.dataset.y), sec = t.dataset.s, rec = recFrom(y), c = Z.calc(y, rec, Z.owners(UI.st));
    var due = sec === 'money' ? c.moneyDue : c.goldDue;
    if (sec === 'money' && !c.nisab) return fail(['اكتب نصاب النقود أو اجلب السعر.']);
    if (sec === 'gold' && c.hasGold && !c.g24) return fail(['اكتب سعر جرام ٢٤ أو اجلبه.']);
    var has = sec === 'money' ? c.hasMoney : c.hasGold;
    var msg = !has ? 'ما أدخلت ' + (sec === 'money' ? 'مالاً' : 'ذهباً') + ' في هذه السنة. اعتمادها بصفر؟' : 'اعتماد ' + (sec === 'money' ? 'المال' : 'الذهب') + ' لسنة ' + y + '\nالمستحق: ' + f2(due);
    if (rec.date[sec] > UI.today()) msg += '\nتنبيه: موعده ما جاء.';
    if (!confirm(msg)) return;
    rec.appr = rec.appr || {};
    rec.appr[sec] = { at: new Date().toISOString(), due: due, nisab: c.nisab, g24: c.g24, rows: c.rows.filter(function (r) { return sec === 'money' ? r.money > 0 : r.pure > 0; }) };
    var old = byId(rec.id); if (old) UI.st.files[UI.st.files.indexOf(old)] = rec; else put(rec);
    delete UI.cur.err;
    save().then(function () { UI.D = draftFrom(y); UI.toast('تم الاعتماد'); UI.render(); });
  };
  X.zkReopen = function (t) {
    var y = Number(t.dataset.y), rec = Z.yearRec(UI.st, y); if (!rec) return;
    if (!confirm('إعادة فتح القسم للتعديل؟ يخرج مستحقه من المتبقي حتى تعتمده من جديد.')) return;
    delete rec.appr[t.dataset.s]; save().then(function () { UI.D = draftFrom(y); UI.render(); });
  };
  /* تعبئة أرصدة المالك «أنا» من التطبيق (من 1449) */
  function myBalances() {
    var s = UI.st, b = E.balances(s), sum = 0, list = [];
    s.accounts.forEach(function (a) {
      var v = E.riyal(b[a.id] || 0);
      if (/أمان|أبناء|ابناء/.test(a.name)) return;
      if (v > 0) { sum += v; list.push(a.name); }
    });
    return { total: Z.r2(sum), names: list };
  }
  X.zkFill = function () {
    var m = myBalances(), y = Number(UI.cur.p.y);
    if (!confirm('أرصدة اليوم: ' + f2(m.total) + '\nمن: ' + m.names.join('، ') + '\nراجعها: لا تدخل أموال غيرك. أعبّيها في خانة «أنا»؟')) return;
    UI.D.zk_c_me = String(m.total); UI.render();
  };
  /* ---------- جلب السعر ---------- */
  function fetchMetal(code, date) {
    var urls = ['https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@' + date + '/v1/currencies/' + code + '.min.json', 'https://' + date + '.currency-api.pages.dev/v1/currencies/' + code + '.min.json'];
    var get = function (i) {
      return fetch(urls[i]).then(function (r) { if (!r.ok) throw new Error('http'); return r.json(); }).then(function (j) { var v = j[code] && j[code].sar; if (!(v > 0)) throw new Error('data'); return v / Z.OZ; })
        .catch(function (e) { if (i + 1 < urls.length) return get(i + 1); throw e; });
    };
    return get(0);
  }
  function getPrices(y, quiet) {
    var D = UI.D, td = UI.today(), dm = D.zk_dm > td ? td : D.zk_dm, dg = D.zk_dg > td ? td : D.zk_dg;
    if (!Z.split(y)) dg = dm;
    var rec0 = Z.yearRec(UI.st, y), appr = (rec0 && rec0.appr) || {};
    return Promise.all([appr.gold ? null : fetchMetal('xau', dg), appr.money ? null : fetchMetal('xag', dm)]).then(function (v) {
      if (UI.D !== D) return;
      var rec = recFrom(y);
      if (v[0]) { rec.g24 = Z.r2(v[0]); D.zk_price = String(rec.g24); rec.priceAt = dg; }
      /* نصاب 1436–1448 مدمج (متوسط الشهر) فلا يُستبدل */
      if (v[1] && !Z.PRICES[y]) { rec.nisab = Math.round(v[1] * Z.SILVER_G); D.zk_nisab = String(rec.nisab); rec.nisabAt = dm; }
      var old = byId(rec.id); if (old) UI.st.files[UI.st.files.indexOf(old)] = rec; else put(rec);
      return save().then(function () { UI.render(); if (!quiet) UI.toast('تم جلب السعر'); });
    }).catch(function () { if (!quiet) UI.toast('تعذّر جلب السعر، تأكد من الإنترنت أو اكتبه'); });
  }
  function autoPrice(y) {
    if (y < Z.LAST_SPLIT || !UI.cur || UI.cur.name !== 'zkYear' || !navigator.onLine) return;
    var D = UI.D, td = UI.today();
    var rec = Z.yearRec(UI.st, y) || {}, ap = rec.appr || {};
    var stale = function (at, due) { return at && at < due && due <= td; };
    if ((!ap.gold && ((!num(D.zk_price) && D.zk_dg <= td) || stale(rec.priceAt, D.zk_dg))) || (!ap.money && ((!num(D.zk_nisab) && D.zk_dm <= td) || stale(rec.nisabAt, D.zk_dm)))) getPrices(y, true);
  }
  X.zkPrice = function (t) { UI.toast('جارٍ جلب السعر…'); getPrices(Number(t.dataset.y)); };

  /* ---------- المرفقات ---------- */
  function thumbs(list, ref) {
    return list.length ? '<div class="attrow">' + list.map(function (a) { return '<button class="attth" data-attthumb="' + a.id + '" data-go="zkAtt"' + pj({ aid: a.id, ref: ref }) + ' aria-label="' + esc(a.name) + '"></button>'; }).join('') + '</div>' : '';
  }
  function addBtns(ref) { return '<div class="g2b"><button class="btn2" data-act="zkAttAdd" data-ref="' + ref + '">＋ صورة أو ملف</button><button class="btn2" data-act="zkAttPaste" data-ref="' + ref + '">لصق من الحافظة</button></div>'; }
  /* ref: 'd' مسودة الشاشة، 'c:<حالة>' الحالة، 'r:<حالة>:<بلاغ>' */
  function attHolder(ref) {
    if (ref === 'd') return { get: function () { return UI.D.zatt || []; }, set: function (v) { UI.D.zatt = v; }, saved: false };
    var p = ref.split(':'), c = byId(p[1]); if (!c) return null;
    var o = p[0] === 'c' ? c : (c.reports || []).filter(function (r) { return r.id === p[2]; })[0];
    return o ? { get: function () { return o.att || []; }, set: function (v) { o.att = v; }, saved: true } : null;
  }
  function attGot(ref, m) { var h = attHolder(ref); if (!h) return Promise.resolve(); h.set(h.get().concat([m])); return h.saved ? save() : Promise.resolve(); }
  X.zkAttAdd = function (t) { var ref = t.dataset.ref; UI.att.addMany(function (m) { return attGot(ref, m); }, UI.render); };
  X.zkAttPaste = function (t) { var ref = t.dataset.ref; UI.att.paste(function (m) { attGot(ref, m).then(UI.render); }); };
  S.zkAtt = function (p) {
    var h = attHolder(p.ref), a = h && h.get().filter(function (x) { return x.id === p.aid; })[0];
    if (!a) return UI.page('المرفق', '<div class="empty">المرفق غير موجود</div>');
    return UI.page('المرفق', '<img id="attbig" data-id="' + a.id + '"' + (a.fid ? ' data-fid="' + a.fid + '"' : '') + ' data-kind="' + (a.kind || '') + '" style="width:100%;border-radius:14px;margin-top:10px" alt=""><div class="zk-note">' + esc(a.name) + '</div>', '<button class="cta danger" data-act="zkAttDel" data-ref="' + p.ref + '" data-id="' + a.id + '">حذف المرفق</button>');
  };
  X.zkAttDel = function (t) {
    var h = attHolder(t.dataset.ref); if (!h || !confirm('حذف هذا المرفق نهائياً؟')) return;
    var gone = h.get().filter(function (x) { return x.id === t.dataset.id; });
    h.set(h.get().filter(function (x) { return x.id !== t.dataset.id; }));
    (h.saved ? save() : Promise.resolve()).then(function () { UI.att.drop(gone); UI.back(); });
  };

  /* ---------- الحالات ---------- */
  function openReports() {
    var out = [];
    all('zkcase').forEach(function (c) { (c.reports || []).forEach(function (r) { if (repState(r) === 'new') out.push({ c: c, r: r }); }); });
    return out;
  }
  /* البلاغ فرصة إخراج لا التزام: «جديد» ثم «ساهمنا» (أول ما تنربط به دفعة) أو «ما ساهمنا» */
  function repPays(r) { return Z.payments(UI.st).filter(function (p) { return p.rid === r.id; }); }
  function repState(r) {
    var o = r.opId && E.op(UI.st, r.opId);
    if (r.selfPaid || (o && !o.voided) || repPays(r).length) return 'done';
    return r.skipped ? 'skip' : 'new';
  }
  function hasNew(c) { return (c.reports || []).some(function (r) { return repState(r) === 'new'; }); }
  function paidBy() { var m = {}; Z.payments(UI.st).forEach(function (p) { if (!p.caseId) return; var x = m[p.caseId] || (m[p.caseId] = { n: 0, sum: 0, last: '' }); x.n++; x.sum += p.amount; if (p.date > x.last) x.last = p.date; }); return m; }
  S.zkCases = function () {
    var q = Z.normName(UI.D.zkq || ''), m = paidBy();
    var l = all('zkcase').filter(function (c) { return !q || Z.normName(c.name).indexOf(q) >= 0; }).sort(function (a, b) { return ((m[b.id] || {}).last || '') < ((m[a.id] || {}).last || '') ? -1 : 1; });
    l.sort(function (a, b) { return (hasNew(b) ? 1 : 0) - (hasNew(a) ? 1 : 0); });
    var h = (all('zkcase').length > 8 ? '<input class="field" id="zkq" placeholder="ابحث بالاسم" value="' + esc(UI.D.zkq || '') + '" style="margin:6px 0">' : '') + '<div id="zklist">' + caseRows(l, m) + '</div>';
    return UI.page('الحالات', h, '<button class="cta" data-go="zkCaseEdit" data-p=\'{"id":""}\'>حالة جديدة</button>');
  };
  function caseRows(l, m) {
    return l.map(function (c) { var x = m[c.id], open = hasNew(c); return item('zkCase', { id: c.id }, esc(c.name), (x ? ar(x.n) + ' دفعة' : 'لا دفعات') + (open ? ' · بلاغ جديد' : ''), x ? f2(x.sum) : '—'); }).join('') || '<div class="empty">لا حالات بعد</div>';
  }
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'zkq') return;
    var q = Z.normName(e.target.value); UI.D.zkq = e.target.value;
    var el = document.getElementById('zklist'); if (el) el.innerHTML = caseRows(all('zkcase').filter(function (c) { return !q || Z.normName(c.name).indexOf(q) >= 0; }), paidBy());
  });
  var CF = [['name', 'الاسم', 'text'], ['desc', 'وصف الاستحقاق', 'area'], ['phone', 'الجوال', 'tel'], ['address', 'العنوان', 'text'], ['rent', 'إيجار البيت', 'decimal']];
  S.zkCaseEdit = function (p) {
    var c = p.id ? byId(p.id) : null, D = UI.D;
    if (D.zfor !== 'ce' + p.id) { UI.D = D = { zfor: 'ce' + p.id, zatt: [], zkc_provider: (c && c.provider) || '' }; CF.forEach(function (f) { D['zkc_' + f[0]] = c && c[f[0]] ? String(c[f[0]]) : ''; }); }
    var h = UI.err() + CF.map(function (f) {
      if (f[2] === 'area') return '<label class="zk-lbl" for="zkc_desc">' + f[1] + '</label><textarea class="field" id="zkc_desc" rows="3">' + esc(D.zkc_desc) + '</textarea>';
      return UI.rowText(f[1], 'zkc_' + f[0], D['zkc_' + f[0]], '', '', f[2]);
    }).join('');
    h += UI.rowSel('عائلهم', 'zkc_provider', [{ v: '', t: '—' }].concat(PROV.map(function (x) { return { v: x, t: x }; })), D.zkc_provider);
    h += '<div class="sect">وثائق داعمة</div>' + thumbs(c ? c.att || [] : D.zatt, c ? 'c:' + c.id : 'd') + addBtns(c ? 'c:' + c.id : 'd');
    if (c) h += '<button class="item" data-act="zkCaseDel" data-id="' + c.id + '"><span style="color:#b42318">حذف الحالة</span></button>';
    return UI.page(c ? 'تعديل الحالة' : 'حالة جديدة', h, '<button class="cta" data-act="zkCaseSave" data-id="' + (p.id || '') + '">حفظ</button>');
  };
  X.zkCaseSave = function (t) {
    var D = UI.D, name = (D.zkc_name || '').trim(), id = t.dataset.id;
    if (!name) return fail(['اكتب اسم الحالة.']);
    if (all('zkcase').some(function (c) { return c.id !== id && Z.normName(c.name) === Z.normName(name); })) return fail(['فيه حالة بنفس الاسم.']);
    var c = id ? byId(id) : { id: E.newId('zkc'), kind: 'zkcase', reports: [], att: D.zatt || [], createdAt: new Date().toISOString() };
    CF.forEach(function (f) { c[f[0]] = f[2] === 'decimal' ? num(D['zkc_' + f[0]]) || '' : (D['zkc_' + f[0]] || '').trim(); });
    c.provider = D.zkc_provider || ''; put(c);
    save().then(function () { UI.D = {}; UI.toast('تم الحفظ'); if (id) UI.back(); else { UI.stack.pop(); UI.cur = { name: 'zkCase', p: { id: c.id } }; UI.stack.push({ name: 'zkCases', p: {} }); UI.render(); } });
  };
  X.zkCaseDel = function (t) {
    var c = byId(t.dataset.id); if (!c) return;
    if (Z.payments(UI.st).some(function (p) { return p.caseId === c.id; })) return UI.toast('لها دفعات، ما تُحذف');
    if (!confirm('حذف «' + c.name + '» وبلاغاتها ومرفقاتها؟')) return;
    var gone = (c.att || []).concat([].concat.apply([], (c.reports || []).map(function (r) { return r.att || []; })));
    removeFiles([c.id]).then(function () { UI.att.drop(gone); UI.D = {}; UI.toast('حُذفت'); UI.stack.pop(); UI.back(); });
  };
  S.zkCase = function (p) {
    var c = byId(p.id); if (!c) return UI.page('الحالة', '<div class="empty">غير موجودة</div>');
    var pays = Z.payments(UI.st).filter(function (x) { return x.caseId === c.id; }), sum = pays.reduce(function (t, x) { return t + x.amount; }, 0);
    var R = function (k, v) { return v ? '<div class="row"><span class="l">' + k + '</span><span class="v">' + v + '</span></div>' : ''; };
    var h = (c.desc ? '<div class="zk-desc">' + esc(c.desc) + '</div>' : '') +
      R('الجوال', c.phone ? '<a href="tel:' + esc(UI.nd(c.phone)) + '" dir="ltr">' + esc(c.phone) + '</a>' : '') + R('العنوان', esc(c.address || '')) + R('إيجار البيت', c.rent ? f2(c.rent) : '') + R('عائلهم', esc(c.provider || '')) + thumbs(c.att || [], 'c:' + c.id);
    var reps = (c.reports || []).slice().reverse();
    if (reps.length) h += '<div class="sect">البلاغات</div>' + reps.map(function (r) {
      var st = repState(r), got = repPays(r).reduce(function (t, x) { return t + x.amount; }, 0), o = r.opId && E.op(UI.st, r.opId);
      if (!got && st === 'done' && o) got = o.amount;
      var data = ' data-cid="' + c.id + '" data-rid="' + r.id + '"', go = ' data-go="zkPay"' + pj({ cid: c.id, rid: r.id });
      var tag = st === 'done' ? '<span class="zk-badge ok">ساهمنا' + (got ? ' ' + f2(got) : '') + '</span>' : st === 'skip' ? '<span class="zk-badge off">ما ساهمنا</span>' : '<span class="zk-badge due">جديد</span>';
      var btns = st === 'new' ? '<button class="btn2"' + go + '>ساهم</button><button class="btn2" data-act="zkRepSkip"' + data + '>ما نساهم</button>'
        : st === 'skip' ? '<button class="btn2" data-act="zkRepSkip"' + data + '>رجّعه للجديد</button>' : '<button class="btn2"' + go + '>دفعة ثانية</button>';
      return '<div class="zk-rep"><div class="zk-line"><span>' + esc(r.note || 'بلاغ') + '<small>' + gdate(r.date) + (r.amount ? ' · المذكور ' + f2(r.amount) : '') + '</small></span>' + tag + '</div>' + thumbs(r.att || [], 'r:' + c.id + ':' + r.id) +
        '<div class="g2b">' + btns + '</div>' + (st === 'done' ? '' : '<button class="zk-link" data-act="zkRepDel"' + data + '>حذف البلاغ</button>') + '</div>';
    }).join('');
    h += '<div class="sect">الدفعات ' + (pays.length ? ar(pays.length) + ' · ' + f2(sum) : '') + '</div>' + (pays.map(payRow).join('') || '<div class="empty">لا دفعات بعد</div>');
    h += item('zkCaseEdit', { id: c.id }, 'تعديل بيانات الحالة');
    return UI.page(esc(c.name), h, '<button class="cta" data-go="zkPay"' + pj({ cid: c.id }) + '>دفعة</button><button class="cta sec" data-go="zkReport"' + pj({ cid: c.id }) + '>بلاغ جديد</button>');
  };
  X.zkRepSkip = function (t) {
    var c = byId(t.dataset.cid), r = c && (c.reports || []).filter(function (x) { return x.id === t.dataset.rid; })[0]; if (!r) return;
    r.skipped = !r.skipped; save().then(UI.render);
  };
  S.zkReport = function (p) {
    var c = byId(p.cid), D = UI.D; if (!c) return UI.page('بلاغ', '<div class="empty">غير موجودة</div>');
    if (D.zfor !== 'rp' + p.cid) UI.D = D = { zfor: 'rp' + p.cid, zkr_date: UI.today(), zkr_amount: '', zkr_note: '', zatt: [] };
    var h = UI.err() + UI.rowText('البلاغ', 'zkr_note', D.zkr_note, 'وش المطلوب، ومن أبلغك') + field('المبلغ المذكور', 'zkr_amount', D.zkr_amount, 'اختياري، للعلم') + UI.rowDate('تاريخ الإبلاغ', 'zkr_date', D.zkr_date) +
      '<div class="sect">المستند</div>' + thumbs(D.zatt, 'd') + addBtns('d');
    return UI.page('بلاغ: ' + esc(c.name), h, '<button class="cta" data-act="zkRepSave" data-cid="' + c.id + '">حفظ</button>');
  };
  X.zkRepSave = function (t) {
    var D = UI.D, c = byId(t.dataset.cid); if (!c) return;
    c.reports = (c.reports || []).concat([{ id: E.newId('zkr'), date: D.zkr_date || UI.today(), amount: num(D.zkr_amount), note: (D.zkr_note || '').trim(), att: D.zatt || [] }]);
    save().then(function () { UI.D = {}; UI.toast('تم الحفظ'); UI.back(); });
  };
  X.zkRepDel = function (t) {
    var c = byId(t.dataset.cid); if (!c || !confirm('حذف هذا البلاغ ومستنده؟')) return;
    var gone = []; c.reports = (c.reports || []).filter(function (r) { if (r.id !== t.dataset.rid) return true; gone = r.att || []; return false; });
    save().then(function () { UI.att.drop(gone); UI.render(); });
  };

  /* ---------- دفعة جديدة (مصروف عادي) ---------- */
  function zakatItem() {
    var live = UI.st.items.filter(function (i) { return !i.archived; });
    return live.filter(function (i) { return i.name === 'العطاء'; })[0] || live.filter(function (i) { return (i.tags || []).some(function (t) { return t.name === 'زكاة'; }); })[0];
  }
  function reserveAcc() { return (UI.st.settings.mainAccount || {}).reserve || ''; }
  /* «زكاة مَن»: زكاتك مصروف على «العطاء». ما تدفعه عن غيرك سلفة عليه حتى يرجع.
     وما يدفعه هو بنفسه يُسجَّل في زكاته فقط ولا يمس حساباً */
  function payShares(D) {
    var own = Z.owners(UI.st);
    if (D.zkp_who === '__split') return own.map(function (id) { return { owner: id, amount: num(D['zkp_s_' + id]) }; }).filter(function (x) { return x.amount > 0; });
    var amount = num(D.zkp_amount);
    return amount ? [{ owner: own.indexOf(D.zkp_who) < 0 ? 'me' : D.zkp_who, amount: amount }] : [];
  }
  function pick(label, key, opts, val) {
    return '<span class="zk-lbl">' + label + '</span><div class="chips fw" id="' + key + '">' + opts.map(function (o) { return '<button class="chip' + (o.v === val ? ' on' : '') + '" data-act="zkPick" data-k="' + key + '" data-v="' + o.v + '">' + esc(o.t) + '</button>'; }).join('') + '</div>';
  }
  X.zkPick = function (t) { UI.D[t.dataset.k] = t.dataset.v; UI.render(); };
  S.zkPay = function (p) {
    var c = byId(p.cid), D = UI.D; if (!c) return UI.page('دفعة', '<div class="empty">غير موجودة</div>');
    var key = 'pay' + p.cid + (p.rid || ''), own = Z.owners(UI.st);
    if (D.zfor !== key) {
      var r = (c.reports || []).filter(function (x) { return x.id === p.rid; })[0];
      UI.D = D = { zfor: key, zkp_who: 'me', zkp_by: 'me', zkp_amount: '', zkp_date: UI.today(), zkp_acc: reserveAcc(), zkp_rec: '', zkp_note: (r && r.note) || '', zatt: [] };
    }
    var split = D.zkp_who === '__split', other = !split && D.zkp_who !== 'me', self = other && D.zkp_by === 'self', gift = D.zkp_by === 'gift', h = UI.err();
    if (own.length > 1) h += pick('زكاة مَن', 'zkp_who', own.map(function (id) { return { v: id, t: id === 'me' ? 'زكاتي' : owner(id) }; }).concat([{ v: '__split', t: 'أكثر من واحد' }]), D.zkp_who);
    var mineBy = [{ v: 'me', t: 'أنا، ويرجع لي' }, { v: 'gift', t: 'أنا، من مالي' }];
    if (other) h += pick('من دفع', 'zkp_by', mineBy.concat([{ v: 'self', t: 'هو بنفسه' }]), D.zkp_by);
    if (split) h += pick('اللي عن غيرك', 'zkp_by', mineBy, gift ? 'gift' : 'me');
    var rp = (c.reports || []).filter(function (x) { return x.id === p.rid; })[0];
    if (rp && rp.amount) h += '<div class="zk-note">المذكور في البلاغ ' + f2(rp.amount) + '، وادفع اللي تشوفه.</div>';
    if (split) h += own.map(function (id) { return field(id === 'me' ? 'زكاتي' : 'عن ' + esc(owner(id)), 'zkp_s_' + id, D['zkp_s_' + id]); }).join('');
    else h += field('المبلغ', 'zkp_amount', D.zkp_amount);
    h += UI.rowDate('تاريخ الدفع', 'zkp_date', D.zkp_date);
    if (!self) h += UI.rowSel('دفعت من', 'zkp_acc', UI.accOpts(null, true), D.zkp_acc);
    h += UI.rowText('استلم المبلغ', 'zkp_rec', D.zkp_rec, 'إيجار، وسيط، أو صاحب الحالة') + UI.rowText('ملاحظة', 'zkp_note', D.zkp_note, 'اختياري');
    if (!self) h += '<div class="sect">إثبات السداد</div>' + thumbs(D.zatt, 'd') + addBtns('d');
    var back = 'ما هي مصروف عليك: تنسجل سلفة عليه حتى يرجعها لك.', free = 'مصروف عليك في «العطاء»، وتنحسب في زكاته هو. للبالغ لازم يدري ويوافق.';
    h += '<div class="zk-note">' + (self ? 'تنحسب في زكاته فقط، وما تمس حساباتك.' : other ? (gift ? free : back) : split ? (gift ? 'الكل مصروف على «العطاء»، وكل واحد ينحسب له نصيبه.' : 'زكاتك مصروف على «العطاء»، وما عن غيرك سلفة عليه حتى يرجعها.') : 'تنحفظ مصروفاً على «العطاء» بوسم «زكاة» من الاحتياط، ولا تدخل ميزانية الشهري ولا السنوي.') + '</div>';
    return UI.page('دفعة: ' + esc(c.name), h, '<button class="cta" data-act="zkPaySave" data-cid="' + c.id + '" data-rid="' + (p.rid || '') + '">حفظ</button>');
  };
  document.addEventListener('change', function (e) {
    if ((e.target.id === 'zkp_who' || e.target.id === 'zkp_by') && UI.cur && UI.cur.name === 'zkPay') UI.render();
  });
  X.zkPaySave = function (t) {
    var D = UI.D, s = UI.st, list = payShares(D), rec = (D.zkp_rec || '').trim(), note = (D.zkp_note || '').trim(), cid = t.dataset.cid;
    if (!list.length) return fail(['اكتب المبلغ.']);
    var rid = t.dataset.rid || '', gift = D.zkp_by === 'gift';
    if (D.zkp_who !== 'me' && D.zkp_who !== '__split' && D.zkp_by === 'self') {
      var date = D.zkp_date || UI.today();
      put({ id: E.newId('zkp'), kind: 'zkpay', self: true, owner: list[0].owner, date: date, hy: Z.hijri(date).y, amount: list[0].amount, caseId: cid, rid: rid, recipient: rec, desc: note });
      return save().then(function () { UI.D = {}; UI.toast('تم الحفظ'); UI.back(); });
    }
    var mine = list.filter(function (x) { return x.owner === 'me'; })[0], tg = null, it = null;
    if (mine || gift) {
      it = zakatItem(); if (!it) return fail(['بند «العطاء» غير موجود.']);
      it.tags = it.tags || [];
      tg = it.tags.filter(function (x) { return x.name === 'زكاة'; })[0]; if (!tg) { tg = { id: E.newId('tg'), name: 'زكاة' }; it.tags.push(tg); }
    }
    var total = Z.r2(list.reduce(function (a, x) { return a + x.amount; }, 0));
    var lw = UI.lowBalance && UI.lowBalance(D.zkp_acc, total); if (lw && !confirm(lw)) return;
    var made = [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i], own = x.owner === 'me', input = own || gift
        ? { kind: 'expense', itemId: it.id, amount: x.amount, date: D.zkp_date, accountId: D.zkp_acc, isExceptional: true, tagIds: [tg.id], supplier: rec || undefined, note: own ? note || 'زكاة' : ['زكاة عن ' + owner(x.owner) + ' من مالي', note].filter(Boolean).join(' · ') }
        : { kind: 'loan', amount: x.amount, date: D.zkp_date, accountId: D.zkp_acc, personId: x.owner, note: ['زكاة دفعتها عنه', (byId(cid) || {}).name, note].filter(Boolean).join(' · ') };
      var r = E.create(s, input); if (!r.ok) return fail(r.errors);
      made.push({ r: r, owner: x.owner });
    }
    var ops = [], trs = 0;
    made.forEach(function (m, i) {
      var op = m.r.ops[0]; if (!i && (D.zatt || []).length) op.att = D.zatt.slice();
      E.commit(s, m.r); ops = ops.concat(m.r.ops); trs += m.r.transfers.length;
      put({ id: E.newId('zkp'), kind: 'zkpay', opId: op.id, owner: m.owner, caseId: cid, rid: rid, recipient: rec, gift: gift && m.owner !== 'me' });
    });
    UI.sortOps();
    UI.save({ ops: ops, transfers: 1, files: 1, items: 1 }).then(function () { UI.D = {}; UI.toast('تم الحفظ'); UI.back(); });
  };

  /* ---------- الدفعات ---------- */
  function payRow(p) {
    return item('zkPayView', { id: p.id }, esc(caseName(p.caseId) || 'بلا حالة'), gdate(p.date) + (p.owner !== 'me' ? ' · عن ' + esc(owner(p.owner)) : '') + (p.recipient ? ' · ' + esc(p.recipient) : '') + (p.src === 'forms' ? ' · من الفورمز' : p.src === 'self' ? ' · دفعها بنفسه' : p.gift ? ' · من مالك' : ''), f2(p.amount));
  }
  S.zkPays = function () {
    var l = Z.payments(UI.st), f = UI.D.zkf || '', h = '';
    var none = l.filter(function (p) { return !p.caseId; }).length;
    if (none) h += '<div class="chips"><button class="chip' + (!f ? ' on' : '') + '" data-act="zkFilt" data-v="">الكل</button><button class="chip' + (f ? ' on' : '') + '" data-act="zkFilt" data-v="none">بلا حالة ' + ar(none) + '</button></div>';
    if (f) l = l.filter(function (p) { return !p.caseId; });
    var years = []; l.forEach(function (p) { if (years.indexOf(p.hy) < 0) years.push(p.hy); });
    years.sort(function (a, b) { return b - a; }).forEach(function (y) {
      var g = l.filter(function (p) { return p.hy === y; });
      h += '<div class="sect">' + ar(y) + ' هـ · ' + ar(g.length) + ' · ' + f2(g.reduce(function (t, p) { return t + p.amount; }, 0)) + '</div>' + g.map(payRow).join('');
    });
    return UI.page('الدفعات', h || '<div class="empty">لا دفعات</div>');
  };
  X.zkFilt = function (t) { UI.D.zkf = t.dataset.v; UI.render(); };
  S.zkPayView = function (p) {
    var x = Z.payments(UI.st).filter(function (y) { return y.id === p.id; })[0];
    if (!x) return UI.page('دفعة', '<div class="empty">غير موجودة</div>');
    var R = function (k, v) { return v ? '<div class="row"><span class="l">' + k + '</span><span class="v">' + v + '</span></div>' : ''; };
    var opts = [{ v: '', t: 'بلا حالة' }].concat(all('zkcase').sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(function (c) { return { v: c.id, t: c.name }; }));
    var h = '<div class="zk-top"><b>' + f2(x.amount) + '</b></div>' + R('التاريخ', gdate(x.date) + ' · ' + ar(x.hy) + ' هـ') + UI.rowSel('الحالة', 'zkv_case', opts, x.caseId) + (x.src === 'forms' && Z.owners(UI.st).length > 1 ? UI.rowSel('زكاة مَن', 'zkv_owner', Z.owners(UI.st).map(function (o) { return { v: o, t: o === 'me' ? 'زكاتي' : owner(o) }; }), x.owner) : x.owner !== 'me' ? R('زكاة مَن', esc(owner(x.owner))) : '') + R('المستلم', esc(x.recipient)) + R('الوصف', esc(x.desc)) +
      x.urls.map(function (u, i) { return '<a class="item" href="' + esc(u) + '" target="_blank" rel="noopener"><span>ملف الحالة في درايف' + (x.urls.length > 1 ? ' ' + ar(i + 1) : '') + '</span>' + UI.ic('chev', 18) + '</a>'; }).join('') +
      (x.opId ? item('opDetail', { id: x.opId }, 'تفاصيل العملية', 'المرفقات والتعديل والإلغاء') : '<button class="item" data-act="zkPayDel" data-id="' + x.id + '"><span style="color:#b42318">حذف هذه الدفعة</span></button>');
    return UI.page('دفعة', h);
  };
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'zkv_case' || !UI.cur || UI.cur.name !== 'zkPayView') return;
    var id = UI.cur.p.id, x = Z.payments(UI.st).filter(function (y) { return y.id === id; })[0]; if (!x) return;
    var v = e.target.value, rec = byId(x.id);
    if (!rec) { rec = { id: E.newId('zkp'), kind: 'zkpay', opId: x.opId, recipient: x.recipient }; put(rec); UI.cur.p = { id: rec.id }; }
    rec.caseId = v; save().then(function () { UI.toast('تم'); UI.render(); });
  });
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'zkv_owner' || !UI.cur || UI.cur.name !== 'zkPayView') return;
    var rec = byId(UI.cur.p.id); if (!rec) return;
    rec.owner = e.target.value; save().then(function () { UI.toast('تم'); UI.render(); });
  });
  X.zkPayDel = function (t) {
    if (!confirm('حذف هذه الدفعة من سجل الزكاة؟')) return;
    removeFiles([t.dataset.id]).then(UI.back);
  };

  /* ---------- استيراد ردود الفورمز ---------- */
  /* قارئ xlsx صغير: فك الضغط ثم أول ورقة فيها عمود «المبلغ» */
  function unzip(buf) {
    var v = new DataView(buf), u = new Uint8Array(buf), i = buf.byteLength - 22;
    while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
    if (i < 0) return Promise.reject(new Error('ملف غير صالح'));
    var n = v.getUint16(i + 10, true), at = v.getUint32(i + 16, true), out = {}, jobs = [], dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      var method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), nl = v.getUint16(at + 28, true), el = v.getUint16(at + 30, true), cl = v.getUint16(at + 32, true), lo = v.getUint32(at + 42, true);
      var name = dec.decode(u.subarray(at + 46, at + 46 + nl));
      if (/^xl\/(sharedStrings\.xml|worksheets\/[^\/]+\.xml)$/.test(name)) {
        var start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), data = u.slice(start, start + size);
        (function (name, data, method) {
          if (!method) { out[name] = dec.decode(data); return; }
          if (typeof DecompressionStream === 'undefined') { jobs.push(Promise.reject(new Error('جهازك لا يفتح Excel، احفظه CSV'))); return; }
          jobs.push(new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text().then(function (t) { out[name] = t; }));
        })(name, data, method);
      }
      at += 46 + nl + el + cl;
    }
    return Promise.all(jobs).then(function () { return out; });
  }
  function xlsxSheets(parts) {
    var xml = function (t) { return new DOMParser().parseFromString(t, 'application/xml'); };
    var tags = function (n, name) { return Array.prototype.slice.call(n.getElementsByTagName(name)); };
    var strings = parts['xl/sharedStrings.xml'] ? tags(xml(parts['xl/sharedStrings.xml']), 'si').map(function (si) { return tags(si, 't').map(function (t) { return t.textContent; }).join(''); }) : [];
    return Object.keys(parts).filter(function (k) { return /worksheets\//.test(k); }).sort().map(function (k) {
      return tags(xml(parts[k]), 'row').map(function (row) {
        var out = [];
        tags(row, 'c').forEach(function (c, i) {
          var ref = /^[A-Z]+/.exec(c.getAttribute('r') || ''), col = i;
          if (ref) { col = 0; for (var j = 0; j < ref[0].length; j++) col = col * 26 + ref[0].charCodeAt(j) - 64; col--; }
          var t = c.getAttribute('t'), vn = tags(c, 'v')[0], text = vn ? vn.textContent : '';
          if (t === 's') text = strings[Number(text)] || ''; else if (t === 'inlineStr') text = tags(c, 't').map(function (x) { return x.textContent; }).join('');
          out[col] = text;
        });
        for (var q = 0; q < out.length; q++) if (out[q] == null) out[q] = '';
        return out;
      });
    });
  }
  UI.zkReadFile = function (file) {
    var read = file.arrayBuffer ? file.arrayBuffer() : new Response(file).arrayBuffer();
    return read.then(function (buf) {
      var u = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
      if (u[0] === 0x50 && u[1] === 0x4b) return unzip(buf).then(function (parts) {
        var sheets = xlsxSheets(parts), i, r;
        /* أكثر ورقة صفوفاً: الجدول الأساسي لا ورقة ردود الفورمز */
        var best = null, top = 0;
        for (i = 0; i < sheets.length; i++) {
          r = Z.parseRows(sheets[i]); if (!r) continue;
          if (!r.rows.length) { if (!best) best = r; continue; }
          var score = r.rows.filter(function (x) { return x.name; }).length;
          if (!best || score > top) { best = r; top = score; }
        }
        return best;
      });
      var text = new TextDecoder().decode(buf);
      /* ملف محفوظ بترميز عربي قديم لا UTF-8 */
      if (text.indexOf('\uFFFD') >= 0) { try { text = new TextDecoder('windows-1256').decode(buf); } catch (e) {} }
      return Z.parseRows(Z.csv(text));
    });
  };
  S.zkImport = function () {
    var D = UI.D, P = D.zimp, had = all('zkpay').filter(function (f) { return !f.opId && !f.self; }).length, h = UI.err();
    if (!P) {
      h += '<div class="zk-note">اختر ملف ردود الفورمز. يُقرأ على جوالك فقط، ولا يمس أي رصيد. تشوف الملخص قبل الحفظ.</div>' + (had ? '<div class="zk-note">عندك ' + ar(had) + ' دفعة مستوردة. الاستيراد من جديد يستبدلها.</div>' : '') +
        '<label class="cta zk-file">اختر الملف<input type="file" id="zkfile" accept=".xlsx,.csv,.tsv,.txt" hidden></label>';
      return UI.page('استيراد ردود الفورمز', h);
    }
    var rows = chosen(), total = Z.r2(rows.reduce(function (t, r) { return t + r.amount; }, 0)), years = {};
    rows.forEach(function (r) { var x = years[r.hy] || (years[r.hy] = [0, 0]); x[0]++; x[1] += r.amount; });
    h += '<div class="zk-top"><small>' + ar(rows.length) + ' دفعة</small><b>' + f2(total) + '</b></div>';
    if (P.bad) h += '<div class="zk-note">' + ar(P.bad) + ' صف ما انقرأ (بلا مبلغ أو تاريخ) ولن يُستورد.</div>';
    var mine = Z.payments(UI.st).filter(function (x) { return x.opId; });
    if (mine.length) h += '<div class="zk-note">في التطبيق ' + ar(mine.length) + ' عملية زكاة محسوبة من قبل: ' + mine.slice(0, 5).map(function (x) { return gdate(x.date) + ' (' + f2(x.amount) + ')'; }).join('، ') + (mine.length > 5 ? '…' : '') + '. تأكد ما تتكرر من الملف.</div>';
    var cut = cutDate(), late = P.rows.filter(function (r) { return r.date >= cut; }).length;
    if (late) h += UI.rowTog('لا تستورد من ' + gdate(cut), 'zskip', !!D.zskip, ar(late) + ' صف، وقد تكون مسجلة كعمليات في التطبيق');
    h += '<div class="sect">حسب السنة</div>' + Object.keys(years).sort().reverse().map(function (y) { return '<div class="row"><span class="l">' + ar(y) + ' هـ<small>' + ar(years[y][0]) + ' دفعة</small></span><span class="v">' + f2(years[y][1]) + '</span></div>'; }).join('');
    var names = P.names, opts = names.map(function (n) { return { v: n.key, t: n.name }; });
    h += '<div class="sect">الحالات ' + ar(names.filter(function (n) { return !D['zm_' + n.i]; }).length) + '</div><div class="zk-note">إذا اسمين لنفس الحالة، ادمج واحد في الثاني.</div>';
    h += names.map(function (n) {
      var target = D['zm_' + n.i] || '';
      return UI.rowSel(esc(n.name), 'zm_' + n.i, [{ v: '', t: 'حالة مستقلة' }].concat(opts.filter(function (o) { return o.v !== n.key; }).map(function (o) { return { v: o.v, t: 'ادمج في: ' + o.t }; })), target, ar(n.count) + ' دفعة' + (n.variants > 1 ? ' · ' + ar(n.variants) + ' كتابات متشابهة' : ''));
    }).join('');
    return UI.page('مراجعة الاستيراد', h, '<button class="cta" data-act="zkImportDo">استورد</button><button class="cta sec" data-act="zkImportCancel">إلغاء</button>');
  };
  /* من هذا التاريخ قد تكون الدفعة مسجلة كعملية: الأقدم من بداية النظام وأول عملية زكاة */
  function cutDate() { return Z.payments(UI.st).reduce(function (d, x) { return x.opId && x.date < d ? x.date : d; }, UI.st.settings.systemStart); }
  function chosen() { var D = UI.D, start = cutDate(); return D.zimp.rows.filter(function (r) { return !(D.zskip && r.date >= start); }); }
  document.addEventListener('change', function (e) {
    if (e.target.id !== 'zkfile' || !e.target.files[0]) return;
    UI.zkReadFile(e.target.files[0]).then(function (r) {
      if (!r) return fail(['ما لقيت عمود «المبلغ» في أول الملف. إذا العربي في الملف غير مقروء، احفظه CSV UTF-8 أو Excel.']);
      if (!r.rows.length) return fail([r.bad ? 'لقيت العناوين، وما قدرت أقرأ أي صف. أول صف: ' + r.sample : 'لقيت العناوين، وما فيه صفوف تحتها.']);
      var seen = {}, names = [];
      r.rows.forEach(function (x) {
        var k = Z.normName(x.name); if (!k) return;
        var n = seen[k]; if (!n) { n = seen[k] = { key: k, name: x.name, count: 0, forms: {} }; names.push(n); }
        n.count++; n.forms[x.name] = 1;
      });
      names.sort(function (a, b) { return b.count - a.count; }).forEach(function (n, i) { n.i = i; n.variants = Object.keys(n.forms).length; });
      r.names = names; delete UI.cur.err; UI.D = { zimp: r }; UI.render(); window.scrollTo(0, 0);
    }).catch(function (err) { fail([err && err.message || 'تعذّرت قراءة الملف']); });
  });
  X.zkImportCancel = function () { UI.D = {}; UI.render(); };
  X.zkImportDo = function () {
    var D = UI.D, P = D.zimp, rows = chosen(), target = {}, byKey = {};
    P.names.forEach(function (n) { byKey[n.key] = n; target[n.key] = D['zm_' + n.i] || n.key; });
    /* دمج متسلسل: أ في ب وب في ج. الحلقة تقف عند أول تكرار */
    var root = function (k) { var seen = {}; while (target[k] && target[k] !== k && !seen[k]) { seen[k] = 1; k = target[k]; } return k; };
    var total = Z.r2(rows.reduce(function (t, r) { return t + r.amount; }, 0));
    if (!confirm('استيراد ' + rows.length + ' دفعة بمجموع ' + f2(total) + '؟')) return;
    var cases = {}; all('zkcase').forEach(function (c) { cases[Z.normName(c.name)] = c; });
    var old = all('zkpay').filter(function (f) { return !f.opId && !f.self; }).map(function (f) { return f.id; });
    var stamp = Date.now().toString(36), sig = function (x) { return [x.date, x.amount, x.recipient || '', x.desc || ''].join('|'); }, kept = {};
    all('zkpay').forEach(function (f) { if (!f.opId && !f.self && f.owner) (kept[sig(f)] = kept[sig(f)] || []).push(f.owner); });
    removeFiles(old).then(function () {
      rows.forEach(function (r, i) {
        var k = Z.normName(r.name), c = null;
        if (k) {
          var rk = root(k); c = cases[rk];
          if (!c) { c = cases[rk] = { id: E.newId('zkc'), kind: 'zkcase', name: byKey[rk].name, reports: [], att: [], createdAt: new Date().toISOString() }; put(c); }
        }
        UI.st.files.push({ id: 'zkp_f' + stamp + '_' + i, kind: 'zkpay', date: r.date, hy: r.hy, amount: r.amount, caseId: c ? c.id : '', recipient: r.recipient, desc: r.desc, urls: r.urls, owner: (kept[sig(r)] || []).shift() });
        if (c && r.desc && !c.desc) c.desc = r.desc;
      });
      return save();
    }).then(function () { UI.D = {}; UI.toast('استُوردت ' + ar(rows.length) + ' دفعة'); UI.back(); });
  };

  /* ---------- صفحة الشخص ---------- */
  function ownerCard(pid) {
    var key = pid === selfId() ? 'me' : pid;
    if (Z.owners(UI.st).indexOf(key) < 0) return '';
    var tot = 0, rows = all('zkyear').sort(function (a, b) { return b.y - a.y; }).map(function (rec) {
      var due = 0, has = false;
      ['money', 'gold'].forEach(function (s) {
        var a = rec.appr && rec.appr[s]; if (!a) return;
        (a.rows || []).forEach(function (r) { if (r.owner === key) { has = true; due += s === 'money' ? r.moneyDue : r.goldDue; } });
      });
      tot += due;
      return has ? item('zkYear', { y: rec.y }, 'زكاة ' + ar(rec.y), '', f2(due)) : '';
    }).join('');
    var w = Z.summary(UI.st).byOwner[key] || { paid: 0, left: 0 };
    var pays = Z.payments(UI.st).filter(function (x) { return x.owner === key && x.hy >= Z.FIRST; });
    var sum = { due: tot, paid: w.paid, left: tot - w.paid }, list = key === 'me' ? '' : pays.map(payRow).join('');
    return '<div class="sect">زكاته</div><div class="zk-p zk-still"><span class="zk-ph"><span class="zk-nm">أخرج ' + f2(sum.paid) + ' من ' + f2(sum.due) + '</span>' + badge(sum) + '</span>' + bar(sum) + '</div>' +
      (rows ? '<div class="zk-card">' + rows + '</div>' : '<div class="empty">لا سنوات معتمدة</div>') + (list ? '<div class="zk-card">' + list + '</div>' : '');
  }
  var basePerson = S.person;
  S.person = function (p) {
    var html = basePerson.apply(this, arguments), card = E.byId(UI.st.people, p.id) ? ownerCard(p.id) : '';
    if (!card) return html;
    var mark = '<div class="sect">السلف والديون';
    return html.indexOf(mark) >= 0 ? html.replace(mark, function () { return card + mark; }) : html;
  };

  /* ---------- التذكيرات ---------- */
  var baseRem = UI.reminders;
  UI.reminders = function () {
    var out = baseRem.apply(this, arguments), dis = UI.st.settings.dismissed || {};
    Z.owners(UI.st).forEach(function (id) {
      if (id === 'me') return;
      var o = Z.owed(UI.st, id), k = 'zkl-' + id + '-' + Math.round(o.amount * 100);
      if (o.amount > 0 && !dis[k]) out.push({ key: k, text: 'لك عند ' + UI.personName(id) + ' ' + f2(o.amount) + ' · زكاة دفعتها عنه', go: 'loanRepay', p: { person: id, acc: o.accountId, amt: o.amount } });
    });
    /* موعد الجرد: من 1449، وذهب 1448 */
    if (Z.cfg(UI.st) || all('zkyear').length) {
      var td = UI.today(), y = Z.hijri(td).y;
      [[y, 'money'], [y, 'gold'], [y - 1, 'gold']].forEach(function (q) {
        var yr = q[0], sec = q[1];
        if (yr < Z.LAST_SPLIT || (yr === Z.LAST_SPLIT && sec === 'money')) return;
        var rec = Z.yearRec(UI.st, yr), k = 'zk-' + yr + sec;
        if (dis[k] || (rec && rec.appr && rec.appr[sec]) || Z.dueDate(yr, sec, rec) > td) return;
        if (!Z.split(yr) && sec === 'gold') return;
        out.push({ key: k, text: (sec === 'gold' && Z.split(yr) ? 'زكاة الذهب ' : 'جرد الزكاة ') + ar(yr) + ' حان موعده', go: 'zkYear', p: { y: yr } });
      });
    }
    return out;
  };
})();
