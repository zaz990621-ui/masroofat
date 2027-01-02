/* سجل الجهات (الميثاق 8 و10): طرف واحد ببطاقة ومعرّف ثابت، للمتاجر والمقاولين والأشخاص.
   - السجل هو st.people نفسه، والعملية تحمل partyId، وsupplier يبقى اسماً منسوخاً منه للبحث والتقارير.
   - لا ترحيل: الأسماء القديمة تظهر في القائمة كما هي، وتصير سجلاً عند أول فتح أو حفظ. */
(function () {
  'use strict';
  var UI = window.UI, E = window.Engine, S = UI.screens, esc = UI.esc, ar = UI.ar;
  UI.extra = UI.extra || {};
  var TYPES = { family: 'عائلة', friend: 'صديق أو معارف', shop: 'متجر', contractor: 'مقاول أو ورشة', service: 'خدمات أو حكومية', entity: 'جهة أخرى' };
  UI.PARTY_TYPES = TYPES;
  var person = function (id) { return id && E.byId(UI.st.people, id); };
  var clean = function (n) { return (n || '').trim(); };
  var byName = function (n) { n = clean(n); return n ? UI.st.people.filter(function (p) { return p.name === n; })[0] : null; };
  UI.partyByName = byName;
  var spend = function (o) { return o.kind === 'expense' || o.kind === 'refund'; };
  var stamp = function (o) { o.updatedAt = new Date().toISOString(); o.uploadedAt = ''; };

  function ensure(name, type) {
    var p = byName(name);
    if (!p) { p = { id: E.newId('pe'), name: clean(name), isFamily: false, ptype: type || 'shop' }; UI.st.people.push(p); }
    return p;
  }
  UI.partyEnsure = ensure;

  /* الربط في مكان واحد: كل عملية تُحفظ بجهة تأخذ معرّف سجلها */
  var baseSave = UI.save;
  UI.save = function (opts) {
    opts = opts || {};
    (opts.ops || []).forEach(function (o) {
      if (!o || o.voided || !spend(o)) return;
      var n = clean(o.supplier);
      var it = E.item(UI.st, o.itemId);
      if (n && it && it.name === 'العطاء' && !byName(n)) delete o.partyId;   /* مستلم العطاء لا يصير سجلاً من نفسه */
      else if (n) {
        var before = UI.st.people.length, p = ensure(n);
        o.partyId = p.id; if (UI.st.people.length > before) opts.people = 1;
      } else if (o.onCredit && o.personId) o.partyId = o.personId;
      else delete o.partyId;
    });
    return baseSave.call(UI, opts);
  };

  /* أسماء في العمليات ليس لها سجل بعد */
  UI.looseNames = function () {
    var have = {}, m = {};
    UI.st.people.forEach(function (p) { have[p.name] = 1; });
    UI.st.ops.forEach(function (o) { var n = clean(o.supplier); if (n && !o.voided && spend(o) && !have[n]) m[n] = (m[n] || 0) + 1; });
    return Object.keys(m).sort().map(function (n) { return { name: n, n: m[n] }; });
  };
  UI.extra.openParty = function (t) {
    var p = ensure(t.dataset.n);
    UI.save({ people: 1 }).then(function () { UI.go('person', { id: p.id }); });
  };

  /* تغيير الاسم يسري على كل عمليات الجهة */
  UI.partyRename = function (p, n) {
    var old = p.name, l = UI.st.ops.filter(function (o) { return o.partyId === p.id ? !!clean(o.supplier) : clean(o.supplier) === old; });
    l.forEach(function (o) { o.supplier = n; stamp(o); });
    p.prevNames = (p.prevNames || []).concat([old]); p.name = n;
    return UI.save({ ops: l, people: 1 });
  };

  UI.partyOps = function (p) {
    return UI.st.ops.filter(function (o) { return !o.voided && spend(o) && (o.partyId === p.id || clean(o.supplier) === p.name); })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  };

  /* ---------- عرض البيانات ---------- */
  var copyBtn = function (v) { return '<button class="mini sec" data-act="ptCopy" data-v="' + esc(v) + '">نسخ</button>'; };
  UI.extra.ptCopy = function (t) {
    var v = t.dataset.v, done = function () { UI.toast('نُسخ'); }, fail = function () { prompt('انسخ', v); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, fail); else fail();
  };
  var A = 'display:inline-block;text-decoration:none;line-height:1.4';
  var ltr = function (v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; };
  UI.partyInfo = function (p) {
    var r = function (l, v) { return '<div class="row"><span class="l">' + l + '</span><span class="v">' + v + '</span></div>'; }, h = '';
    if (p.phone) {
      var d = UI.nd ? UI.nd(p.phone).replace(/[^0-9]/g, '') : p.phone.replace(/[^0-9]/g, ''), wa = d.replace(/^00/, '').replace(/^0(?=5)/, '966');
      h += r('الجوال', ltr(p.phone) + ' <a class="mini sec" style="' + A + '" href="tel:' + d + '">اتصال</a> <a class="mini sec" style="' + A + '" href="https://wa.me/' + wa + '" target="_blank" rel="noopener">واتساب</a>');
    }
    if (p.acct) h += r('الحساب', ltr(p.acct) + ' ' + copyBtn(p.acct));
    if (p.address) h += r('العنوان', /^https?:\/\//.test(p.address) ? '<a href="' + esc(p.address) + '" target="_blank" rel="noopener">فتح الموقع</a>' : esc(p.address));
    if (p.taxNo) h += r('الرقم الضريبي', ltr(p.taxNo));
    if (p.note) h += r('ملاحظة', esc(p.note));
    return h;
  };
  UI.partyAtts = function (p) {
    var l = p.att || [];
    return '<div class="sect">المرفقات' + (l.length ? ' ' + ar(l.length) : '') + '</div>' +
      (l.length ? '<div class="attrow">' + l.map(function (a) { return '<button class="attth" data-go="partyFile" data-p=\'{"id":"' + p.id + '","aid":"' + a.id + '"}\' data-attthumb="' + a.id + '" aria-label="' + esc(a.name) + '"></button>'; }).join('') + '</div>' : '') +
      '<div class="g2b"><button class="btn2" data-act="ptAttAdd" data-id="' + p.id + '">＋ صور أو PDF</button><button class="btn2" data-act="ptAttPaste" data-id="' + p.id + '">لصق من الحافظة</button></div>';
  };
  function attach(id, how) {
    var p = person(id); if (!p) return;
    var one = function (m) { p.att = (p.att || []).concat([m]); return UI.save({ people: 1 }); };
    if (how === 'paste') UI.att.paste(function (m) { one(m).then(UI.render); }); else UI.att.addMany(one, UI.render);
  }
  UI.extra.ptAttAdd = function (t) { attach(t.dataset.id, 'pick'); };
  UI.extra.ptAttPaste = function (t) { attach(t.dataset.id, 'paste'); };
  S.partyFile = function (q) {
    var p = person(q.id), a = p && (p.att || []).filter(function (x) { return x.id === q.aid; })[0];
    if (!a) return UI.page('المرفق', '<div class="empty">المرفق غير موجود</div>');
    return UI.page('المرفق', '<img id="attbig" data-id="' + a.id + '"' + (a.fid ? ' data-fid="' + a.fid + '"' : '') + ' data-kind="' + (a.kind || '') + '" style="width:100%;border-radius:14px;margin-top:10px" alt=""><div class="s" style="font-size:13px;color:#5b6475;margin-top:8px">' + esc(a.name || '') + '</div>',
      '<button class="cta danger" data-act="ptAttDel" data-id="' + p.id + '" data-aid="' + a.id + '">حذف المرفق</button>');
  };
  UI.extra.ptAttDel = function (t) {
    var p = person(t.dataset.id); if (!p || !confirm('حذف هذا المرفق نهائياً؟')) return;
    var gone = (p.att || []).filter(function (x) { return x.id === t.dataset.aid; });
    p.att = (p.att || []).filter(function (x) { return x.id !== t.dataset.aid; });
    UI.save({ people: 1 }).then(function () { UI.att.drop(gone); UI.back(); });
  };

  /* ---------- تعديل البيانات ---------- */
  var F = [['phone', 'الجوال', '05…', 'tel'], ['acct', 'الحساب أو الآيبان', 'SA…', ''], ['address', 'العنوان أو رابط الموقع', 'اختياري', ''], ['taxNo', 'الرقم الضريبي', 'اختياري', ''], ['note', 'ملاحظة', 'اختياري', '']];
  S.partyEdit = function (q) {
    var p = person(q.id); if (!p) return UI.page('بيانات الجهة', '<div class="empty">غير موجود</div>');
    var D = UI.D;
    if (D.pp_id !== p.id) { D.pp_id = p.id; D.pp_type = UI.personType(p); D.pp_name = p.name; F.forEach(function (f) { D['pp_' + f[0]] = p[f[0]] || ''; }); }
    var h = UI.err() + '<div class="chips">' + Object.keys(TYPES).map(function (k) { return '<button class="chip' + (D.pp_type === k ? ' on' : '') + '" data-act="ptType" data-v="' + k + '">' + TYPES[k] + '</button>'; }).join('') + '</div>';
    h += UI.rowText('الاسم', 'pp_name', D.pp_name, '');
    h += F.map(function (f) { return UI.rowText(f[1], 'pp_' + f[0], D['pp_' + f[0]], f[2], '', f[3]); }).join('');
    return UI.page(esc(p.name), h, '<button class="cta" data-act="ptSave" data-id="' + p.id + '">حفظ</button>');
  };
  UI.extra.ptType = function (t) { UI.D.pp_type = t.dataset.v; UI.render(); };
  UI.extra.ptSave = function (t) {
    var p = person(t.dataset.id), D = UI.D; if (!p) return;
    var n = clean(D.pp_name);
    if (!n) { UI.cur.err = ['اكتب الاسم.']; return UI.render(); }
    if (UI.st.people.some(function (x) { return x.id !== p.id && x.name === n; })) { UI.cur.err = ['الاسم موجود لجهة أخرى. استعمل «دمج».']; return UI.render(); }
    UI.cur.err = null;
    p.ptype = D.pp_type; p.isFamily = p.ptype === 'family';
    F.forEach(function (f) { var v = clean(D['pp_' + f[0]]); if (v) p[f[0]] = v; else delete p[f[0]]; });
    var old = p.name, job = n !== old ? UI.partyRename(p, n) : UI.save({ people: 1 });
    job.then(function () {
      if (clean(D.supplier) === old) D.supplier = n;   /* رجوع إلى إدخال مفتوح */
      delete D.pp_id; UI.toast('تم الحفظ'); UI.back();
    });
  };
  /* من شاشة الإدخال: بيانات الجهة المكتوبة دون ضياع الإدخال */
  UI.extra.ptFromEntry = function (t) {
    var p = ensure(t.dataset.n);
    UI.save({ people: 1 }).then(function () { delete UI.D.pp_id; UI.go('partyEdit', { id: p.id }); });
  };
  UI.extra.ptOpenEdit = function (t) { delete UI.D.pp_id; UI.go('partyEdit', { id: t.dataset.id }); };

  /* ---------- الحذف: فقط لسجل لا يرتبط به شيء ---------- */
  UI.partyBlocks = function (p) {
    var s = UI.st, q = '"' + p.id + '"', has = function (x) { return JSON.stringify(x === undefined ? null : x).indexOf(q) >= 0; }, why = [];
    var n = s.ops.filter(function (o) {
      if (o.voided) { if (!spend(o)) return has(o); var c = Object.assign({}, o); delete c.partyId; return has(c); }
      return has(o) || (spend(o) && clean(o.supplier) === p.name);
    }).length;
    if (n) why.push('عمليات: ' + ar(n));
    if ((p.att || []).length) why.push('مرفقات: ' + ar(p.att.length));
    if (has(s.files)) why.push('أغراض أو خدمات أو ملفات');
    if (has(s.items)) why.push('استحقاقات أو إعدادات بند');
    if (has([s.transfers, s.accounts, s.jars, s.closes, s.archive, s.settings])) why.push('حسابات أو سجلات أو إعدادات أخرى');
    return why;
  };
  UI.extra.ptDel = function (t) {
    var s = UI.st, p = person(t.dataset.id); if (!p) return;
    var why = UI.partyBlocks(p);
    if (why.length) return alert('لا تُحذف «' + p.name + '» لارتباطها بـ:\n' + why.join('\n') + '\nإن كانت مكررة فاستعمل «دمج».');
    if (!confirm('حذف «' + p.name + '» نهائياً؟')) return;
    var ops = s.ops.filter(function (o) { return o.voided && o.partyId === p.id; });
    ops.forEach(function (o) { delete o.partyId; stamp(o); });
    s.people = s.people.filter(function (x) { return x.id !== p.id; });
    UI.store.deleteIds('people', [p.id]).then(function () { return UI.save({ ops: ops, people: 1 }); }).then(function () {
      UI.stack = [{ name: 'main', p: {} }]; UI.cur = { name: 'people', p: {} }; UI.toast('حُذفت'); UI.render();
    });
  };
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'mq') return;
    var q = clean(e.target.value).toLowerCase();
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="ptMerge"]'), function (b) { b.style.display = !q || b.dataset.n.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
  });

  /* ---------- الدمج: ينقل كل المراجع إلى الجهة الباقية ---------- */
  function zakatRef(id) {
    var c = (UI.st.files || []).some(function (f) { return String(f.kind || '').indexOf('zk') === 0 && JSON.stringify(f).indexOf('"' + id + '"') >= 0; });
    return c || JSON.stringify(UI.st.settings.zakat || {}).indexOf('"' + id + '"') >= 0;
  }
  UI.canMerge = function (p) { return UI.personType(p) !== 'family' && !zakatRef(p.id); };
  S.partyMerge = function (q) {
    var p = person(q.id); if (!p) return UI.page('دمج', '<div class="empty">غير موجود</div>');
    var l = UI.st.people.filter(function (x) { return x.id !== p.id; }).map(function (x) { return x.name; }).concat(UI.looseNames().map(function (x) { return x.name; })).sort();
    var h = '<div style="font-size:13px;color:#5b6475;margin:4px 0 8px">اختر الجهة التي تبقى. تنتقل إليها عمليات «' + esc(p.name) + '» وبياناته الناقصة عندها، ويُحذف سجله.</div>' +
      '<input class="field" id="mq" placeholder="ابحث بالاسم" style="margin:6px 0">' +
      (l.map(function (n) { return '<button class="item" data-act="ptMerge" data-id="' + p.id + '" data-n="' + esc(n) + '"><span>' + esc(n) + '</span></button>'; }).join('') || '<div class="empty">لا توجد جهة أخرى</div>');
    return UI.page('دمج «' + esc(p.name) + '»', h);
  };
  UI.extra.ptMerge = function (t) {
    var s = UI.st, from = person(t.dataset.id), to = byName(t.dataset.n) || null; if (!from || !UI.canMerge(from)) return;
    var name = t.dataset.n, n = UI.partyOps(from).length;
    if (!confirm('دمج «' + from.name + '» في «' + name + '»؟ ' + ar(n) + ' عملية شراء تنتقل. لا يوجد تراجع، وخذ نسخة احتياطية قبله.')) return;
    if (!to) to = ensure(name, UI.personType(from));
    var q = '"' + from.id + '"', r = '"' + to.id + '"';
    var swap = function (x) {
      var j = JSON.stringify(x); if (j.indexOf(q) < 0) return false;
      var y = JSON.parse(j.split(q).join(r)); Object.keys(x).forEach(function (k) { delete x[k]; }); Object.assign(x, y); return true;
    };
    var ops = s.ops.filter(function (o) {
      var ch = false;
      if (clean(o.supplier) === from.name) { o.supplier = to.name; o.partyId = to.id; ch = true; }
      else if (clean(o.supplier) === to.name && o.partyId !== to.id) { o.partyId = to.id; ch = true; }
      if (swap(o)) ch = true;
      if (ch) stamp(o);
      return ch;
    });
    s.files.forEach(swap); s.items.forEach(swap); swap(s.settings);
    ['phone', 'acct', 'address', 'taxNo', 'note'].forEach(function (k) { if (!to[k] && from[k]) to[k] = from[k]; });
    if (from.att) to.att = (to.att || []).concat(from.att);
    s.people = s.people.filter(function (x) { return x.id !== from.id; });
    UI.store.deleteIds('people', [from.id]).then(function () { return UI.save({ ops: ops, people: 1, files: 1, items: 1, settings: 1 }); }).then(function () {
      UI.stack = [{ name: 'main', p: {} }, { name: 'people', p: {} }]; UI.cur = { name: 'person', p: { id: to.id } }; UI.toast('تم الدمج'); UI.render();
    });
  };

  /* ---------- شاشة الإدخال: المقترحات وبيانات المختار ---------- */
  UI.supSugHtml = function (it, q) {
    var raw = clean(q), low = raw.toLowerCase(), used = UI.suppliers(it), h = '';
    var seen = {}; used.forEach(function (r) { seen[r.name] = r; });
    var exact = byName(raw), l;
    if (!low) l = used.filter(function (r) { return r.ic > 0; }).sort(function (a, b) { var x = a.lastItemOp.date, y = b.lastItemOp.date; return x < y ? 1 : x > y ? -1 : b.ic - a.ic; });
    else {
      UI.st.people.forEach(function (p) { if (!seen[p.name] && !p.isFamily) used.push(seen[p.name] = { name: p.name, c: 0, ic: 0 }); });
      l = used.filter(function (r) { var n = r.name.toLowerCase(); return n !== low && n.indexOf(low) >= 0; })
        .sort(function (a, b) { return (b.ic > 0) - (a.ic > 0) || (b.name.toLowerCase().indexOf(low) === 0) - (a.name.toLowerCase().indexOf(low) === 0) || b.ic - a.ic || b.c - a.c; });
    }
    l = l.slice(0, 6);
    if (l.length && !(exact && !low)) h += '<div class="chips sug">' + l.map(function (r) { return '<button class="chip" data-act="pickSupplier" data-name="' + esc(r.name) + '">' + esc(r.name) + '</button>'; }).join('') + '</div>';
    if (raw) {
      if (exact && exact.acct) h += '<div class="row"><span class="l">الحساب</span><span class="v">' + ltr(exact.acct) + ' ' + copyBtn(exact.acct) + '</span></div>';
      h += '<div class="chips"><button class="chip" data-act="ptFromEntry" data-n="' + esc(raw) + '">' + (exact ? 'بيانات الجهة' : '＋ جهة جديدة ببياناتها') + '</button></div>';
    }
    return h;
  };

  /* الاسم في تفاصيل العملية يفتح البطاقة */
  UI.partyLink = function (o) {
    var p = person(o.partyId) || byName(o.supplier) || (!o.supplier && person(o.personId));
    var n = o.supplier || (p && p.name) || '';
    if (!n) return '';
    var go = p ? '<button class="mini sec" data-go="person" data-p=\'{"id":"' + p.id + '"}\'>البطاقة</button>' : '<button class="mini sec" data-act="openParty" data-n="' + esc(n) + '">البطاقة</button>';
    return esc(n) + ' ' + go;
  };
})();
