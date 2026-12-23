/* الأرقام السرية (المرحلة G، الميثاق 16)
   - لكل موقع: اسم ورمز واسم مستخدم وبريد اختياريان. الرمز ليس كلمة السر الحقيقية (قرار عزيز 23 ديسمبر: عمود «pass» في ملفه رموز فقط).
   - تُحفظ في مجموعة files بنوع kind:'site' (تدخل في النسخ والاستعادة دون تغيير في التخزين).
   - الاستيراد من CSV على الجوال فقط. عمود كلمة السر يُسقط فور قراءة الملف قبل أي معالجة أو عرض أو حفظ. */
(function () {
  'use strict';
  var UI = window.UI, S = UI.screens, esc = UI.esc;
  UI.extra = UI.extra || {};
  var NAMEH = /^(entity|name|title|site|website|url|account|الاسم|اسم|الموقع|الجهة|العنوان)/i;
  var CODEH = /^(pass|code|number|no\.?|ref|رمز|الرمز|الرقم السري|رقم|كود)/i;
  var USERH = /^(user|username|login|مستخدم|اسم المستخدم|المستخدم)/i;
  var EMAILH = /^(email|e-mail|mail|البريد)/i;
  var IDH = /^(id|uid|معرف|المعرف)$/i;
  var DATEH = /^(date|date added|added|تاريخ)/i;
  var SYMH = /^(sym|flag|علامة)/i;
  var IMP = null;

  UI.sites = function () { return (UI.st.files || []).filter(function (f) { return f.kind === 'site'; }); };
  function newId() { return 'st' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---- قراءة CSV: يدعم الفاصلة والفاصلة المنقوطة والتبويب والاقتباس والأسطر داخل الخلية ---- */
  function parseCsv(txt) {
    if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
    var first = txt.split(/\r?\n/)[0] || '', delim = ',';
    [';', '\t'].forEach(function (d) { if (first.split(d).length > first.split(delim).length) delim = d; });
    var rows = [], row = [], cur = '', q = false, i, c;
    for (i = 0; i < txt.length; i++) {
      c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(function (x) { return x !== ''; })) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some(function (x) { return x !== ''; })) rows.push(row);
    return rows;
  }
  function decode(buf) {
    var u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
    if (u[0] === 0xFE && u[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    return new TextDecoder('utf-8').decode(buf);
  }
  /* يبني الاستيراد دون أي عمود كلمة سر: تُحذف قيمها من الذاكرة هنا */
  UI.sitesLoadCsv = function (txt) {
    var rows = parseCsv(txt); if (rows.length < 2) return null;
    var heads = rows[0].map(function (h, i) { return (h || '').trim() || ('عمود ' + (i + 1)); }), n = heads.length;
    var data = rows.slice(1).map(function (r) { var o = []; for (var i = 0; i < n; i++) o.push((r[i] || '').trim()); return o; });
    var find = function (re) { for (var k = 0; k < n; k++) if (re.test(heads[k])) return k; return -1; };
    return { heads: heads, data: data, mName: find(NAMEH), mCode: find(CODEH), mUser: find(USERH), mEmail: find(EMAILH), mId: find(IDH), mDate: find(DATEH), mSym: find(SYMH) };
  };

  /* ---- الشاشات ---- */
  function listHtml(q) {
    q = (q || '').trim().toLowerCase();
    var l = UI.sites().filter(function (s) { return !q || (s.name + ' ' + s.code + ' ' + (s.user || '') + ' ' + (s.email || '')).toLowerCase().indexOf(q) >= 0; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return l.map(function (s) { return '<button class="item" data-go="siteEdit" data-p=\'{"id":"' + s.id + '"}\'><span>' + esc(s.name) + (s.user ? '<div class="s">' + esc(s.user) + '</div>' : (s.email ? '<div class="s">' + esc(s.email) + '</div>' : '')) + '</span><span class="amt" style="direction:ltr;font-weight:600">' + esc(s.code) + '</span></button>'; }).join('') || '<div class="empty">' + (UI.sites().length ? 'لا نتائج' : 'لا مواقع بعد. أضف موقعاً أو استورد ملفاً.') + '</div>';
  }
  S.sites = function () {
    var D = UI.D, h = '<div class="row"><input class="inl" id="siteq" placeholder="بحث بالاسم أو الرمز" value="' + esc(D.siteq || '') + '" style="width:100%;text-align:right" autocomplete="off"></div>';
    h += '<div id="sitelist">' + listHtml(D.siteq) + '</div>';
    h += '<div style="font-size:12px;color:#8b94a5;margin:10px 0">الرمز هو ما تعرفه أنت وليس كلمة السر الحقيقية. القائمة تدخل النسخ الاحتياطية دون تشفير، فلا تكتب هنا كلمات سر حقيقية.</div>';
    return UI.page('المواقع والأرقام السرية', h, '<button class="cta" data-act="siteNew">موقع جديد</button><button class="cta sec" data-act="siteImport">استيراد من ملف CSV</button>');
  };
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'siteq') { UI.D.siteq = e.target.value; var b = document.getElementById('sitelist'); if (b) b.innerHTML = listHtml(e.target.value); }
  });
  UI.extra.siteNew = function () { UI.D = { sid: '', sname: '', scode: '', suser: '', semail: '' }; UI.go('siteEdit', {}); };
  S.siteEdit = function (p) {
    var D = UI.D, s = p && p.id ? UI.sites().filter(function (x) { return x.id === p.id; })[0] : null;
    if (s && D.sid !== s.id) UI.D = D = { sid: s.id, sname: s.name, scode: s.code, suser: s.user || '', semail: s.email || '' };
    var h = UI.err() + UI.rowText('الاسم', 'sname', D.sname || '', 'مثال: الراجحي') + UI.rowText('الرمز', 'scode', D.scode || '', 'الرمز الذي تعرفه أنت') + UI.rowText('اسم المستخدم (اختياري)', 'suser', D.suser || '', '') + UI.rowText('البريد (اختياري)', 'semail', D.semail || '', '');
    if (s) h += '<button class="item" data-act="siteDel" data-id="' + s.id + '"><span style="color:#a12626">حذف الموقع</span></button>';
    return UI.page(s ? 'تعديل موقع' : 'موقع جديد', h, '<button class="cta" data-act="siteSave">حفظ</button>');
  };
  UI.extra.siteSave = function () {
    var D = UI.D, n = (D.sname || '').trim(), c = (D.scode || '').trim();
    if (!n || !c) { UI.cur.err = ['الاسم والرمز مطلوبان']; return UI.render(); }
    UI.st.files = UI.st.files || [];
    var s = D.sid ? UI.sites().filter(function (x) { return x.id === D.sid; })[0] : null;
    if (!s) { s = { id: newId(), kind: 'site' }; UI.st.files.push(s); }
    s.name = n; s.code = c; s.user = (D.suser || '').trim(); s.email = (D.semail || '').trim();
    UI.save({ files: 1 }).then(function () { UI.D = {}; UI.toast('حُفظ'); UI.back(); });
  };
  UI.extra.siteDel = function (t) {
    if (!confirm('حذف هذا الموقع؟')) return;
    var id = t.dataset.id; UI.st.files = UI.st.files.filter(function (f) { return f.id !== id; });
    if (UI.store && UI.store.deleteIds) UI.store.deleteIds('files', [id]);
    UI.save({ files: 1 }).then(function () { UI.D = {}; UI.back(); });
  };

  /* ---- الاستيراد ---- */
  UI.extra.siteImport = function () {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,.txt,text/csv,text/plain';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        IMP = UI.sitesLoadCsv(decode(r.result));
        if (!IMP) { UI.toast('الملف فارغ أو غير مقروء'); return; }
        UI.go('siteImport', {});
      };
      r.readAsArrayBuffer(f);
    };
    inp.click();
  };
  S.siteImport = function () {
    if (!IMP) return UI.page('استيراد', '<div class="empty">لا ملف</div>');
    var opts = [{ v: '-1', t: 'بدون' }].concat(IMP.heads.map(function (h, i) { return { v: String(i), t: h }; }));
    var D = UI.D; if (D.mn === undefined) { D.mn = String(IMP.mName); D.mc = String(IMP.mCode); D.mu = String(IMP.mUser); D.me = String(IMP.mEmail); }
    var sample = IMP.data.slice(0, 3).map(function (r) { return rowOut(r, D); }).map(function (o) { return '<div class="item"><span>' + esc(o.name || '—') + (o.user ? '<div class="s">' + esc(o.user) + '</div>' : '') + '</span><span class="amt" style="direction:ltr">' + esc(o.code || '—') + '</span></div>'; }).join('');
    var h = UI.rowSel('عمود الاسم', 'mn', opts, D.mn) + UI.rowSel('عمود الرمز', 'mc', opts, D.mc) + UI.rowSel('عمود اسم المستخدم', 'mu', opts, D.mu) + UI.rowSel('عمود البريد', 'me', opts, D.me) +
      '<div class="sect">معاينة أول 3 صفوف</div>' + sample + '<div style="font-size:13px;color:#5b6475;margin:10px 0">' + UI.ar(IMP.data.length) + ' صفاً في الملف. المكرر يُتخطى (بحسب المعرّف الأصلي إن وُجد). ويُحفظ أيضاً تاريخ الإضافة والعلامة كما في الملف.</div>';
    return UI.page('استيراد المواقع', h, '<button class="cta" data-act="siteImportGo">استيراد</button>');
  };
  function rowOut(r, D) { var g = function (k) { var i = Number(k); return i >= 0 ? (r[i] || '') : ''; }; return { name: g(D.mn), code: g(D.mc), user: g(D.mu), email: g(D.me), src: IMP.mId >= 0 ? (r[IMP.mId] || '') : '', added: IMP.mDate >= 0 ? (r[IMP.mDate] || '') : '', sym: IMP.mSym >= 0 ? (r[IMP.mSym] || '') : '' }; }
  UI.extra.siteImportGo = function () {
    var D = UI.D, have = {}, add = 0, skip = 0;
    UI.sites().forEach(function (s) { have[s.src ? 'src|' + s.src : s.name + '|' + s.code] = 1; });
    UI.st.files = UI.st.files || [];
    IMP.data.forEach(function (r) {
      var o = rowOut(r, D); if (!o.name || !o.code) { skip++; return; }
      var k = o.src ? 'src|' + o.src : o.name + '|' + o.code; if (have[k]) { skip++; return; } have[k] = 1;
      UI.st.files.push({ id: newId(), kind: 'site', name: o.name, code: o.code, user: o.user, email: o.email, src: o.src, added: o.added, sym: o.sym }); add++;
    });
    IMP = null;
    UI.save({ files: 1 }).then(function () { UI.D = {}; UI.toast('أُضيف ' + add + ' وتُخطّي ' + skip); UI.back(); });
  };
})();
