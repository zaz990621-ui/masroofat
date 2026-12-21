/* تجربة ربط درايف (المرحلة C0). مؤقتة: لا تلمس أي بيانات مالية ولا ترفعها.
   تختبر: تسجيل الدخول، مجلد «مصروفات»، رفع ملف صغير، تحديثه في مكانه، تنزيله، وعمر الموافقة.
   الصلاحية: drive.file فقط، أي الملفات التي ينشئها التطبيق. */
(function () {
  'use strict';
  var UI = window.UI, S = UI.screens, esc = UI.esc;
  UI.extra = UI.extra || {};

  var CLIENT_ID = '935000125311-ugjsscredaueh5nrfktqgk4d10i2n2dc.apps.googleusercontent.com';
  var SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var FOLDER = 'مصروفات';
  var K = { tok: 'dt_tok', log: 'dt_log', file: 'dt_file', folder: 'dt_folder' };
  var tc = null, busy = false, req = { t0: 0, silent: false };

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function tok() { try { return JSON.parse(ls(K.tok) || 'null'); } catch (e) { return null; } }
  function clock(t) { return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  function log(m) {
    var l; try { l = JSON.parse(ls(K.log) || '[]'); } catch (e) { l = []; }
    l.unshift(clock(Date.now()) + '  ' + m); ls(K.log, JSON.stringify(l.slice(0, 40)));
  }
  function done(m) { if (m) log(m); busy = false; UI.render(); }

  /* ---------- مكتبة جوجل (تُحمَّل عند أول ضغطة فقط) ---------- */
  function loadGis() {
    return new Promise(function (res, rej) {
      if (window.google && google.accounts && google.accounts.oauth2) return res();
      var s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('تعذّر تحميل مكتبة جوجل: تأكد من الاتصال')); };
      document.head.appendChild(s);
    });
  }
  function client() {
    if (tc) return tc;
    tc = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPE,
      callback: function (r) {
        if (req.silent) log('استغرق التجديد ' + (Date.now() - req.t0) + ' مللي ثانية');
        if (r && r.access_token) { ls(K.tok, JSON.stringify({ t: r.access_token, at: Date.now(), exp: Date.now() + Number(r.expires_in || 3600) * 1000 })); done('تم الحصول على موافقة، مدتها ' + Math.round(Number(r.expires_in || 3600) / 60) + ' دقيقة'); }
        else done('فشل تسجيل الدخول: ' + ((r && (r.error_description || r.error)) || 'غير معروف'));
      },
      error_callback: function (e) { done('تعذّر فتح نافذة جوجل أو أُغلقت: ' + (e && e.type ? e.type : 'غير معروف')); }
    });
    return tc;
  }
  function ready() { return !!(window.google && google.accounts && google.accounts.oauth2); }
  function signIn(silent) {
    if (busy) return;
    if (!ready()) { loadGis().then(function () { client(); log('المكتبة جاهزة الآن، اضغط الزر مرة ثانية'); UI.render(); }).catch(function (e) { log(e.message); UI.render(); }); return; }
    busy = true; client();
    log((silent ? 'طلب تجديد بلا سؤال' : 'طلب تسجيل دخول') + '…');
    req = { t0: Date.now(), silent: !!silent };
    tc.requestAccessToken({ prompt: silent ? '' : 'select_account' });
  }

  /* ---------- نداءات درايف ---------- */
  function api(url, opt) {
    var t = tok(); if (!t || t.exp < Date.now()) return Promise.reject(new Error('الموافقة منتهية أو غير موجودة: سجّل الدخول'));
    opt = opt || {}; opt.headers = Object.assign({ Authorization: 'Bearer ' + t.t }, opt.headers || {});
    return fetch(url, opt).then(function (r) {
      if (r.status === 401) { ls(K.tok, null); throw new Error('رفضت جوجل الرمز (401): سجّل الدخول من جديد'); }
      if (!r.ok) return r.text().then(function (x) { throw new Error('خطأ ' + r.status + ': ' + x.slice(0, 160)); });
      return opt.raw ? r.text() : r.json();
    });
  }
  var D = 'https://www.googleapis.com/drive/v3/files', U = 'https://www.googleapis.com/upload/drive/v3/files';
  var FIELDS = 'id,name,size,md5Checksum,version,modifiedTime';

  function ensureFolder() {
    var cached = ls(K.folder); if (cached) return Promise.resolve(cached);
    var q = "name='" + FOLDER + "' and mimeType='application/vnd.google-apps.folder' and trashed=false";
    return api(D + '?q=' + encodeURIComponent(q) + '&fields=files(id,name)').then(function (r) {
      if (r.files && r.files.length) { log('المجلد موجود، عددهم ' + r.files.length); return r.files[0].id; }
      return api(D + '?fields=id,name', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER, mimeType: 'application/vnd.google-apps.folder' }) }).then(function (f) { log('أُنشئ المجلد «' + FOLDER + '»'); return f.id; });
    }).then(function (id) { ls(K.folder, id); return id; });
  }
  function count(folderId) {
    return api(D + '?q=' + encodeURIComponent("'" + folderId + "' in parents and trashed=false") + '&fields=files(id,name)').then(function (r) { return r.files.length; });
  }
  function act(fn) { if (busy) return; busy = true; try { fn().catch(function (e) { done('خطأ: ' + e.message); }); } catch (e) { done('خطأ: ' + e.message); } }

  UI.extra.dtSignIn = function () { signIn(false); };
  UI.extra.dtSilent = function () { signIn(true); };
  UI.extra.dtForget = function () { ls(K.tok, null); log('مُسح الرمز المحفوظ من الجوال (لم تُلغَ الموافقة عند جوجل)'); UI.render(); };
  UI.extra.dtFolder = function () { act(function () { return ensureFolder().then(function (id) { return count(id).then(function (n) { done('المجلد جاهز (' + id.slice(0, 6) + '…)، فيه ' + n + ' ملف'); }); }); }); };
  UI.extra.dtUpload = function () {
    act(function () {
      return ensureFolder().then(function (fid) {
        var b = 'b' + Date.now(), meta = { name: 'تجربة-' + Date.now() + '.txt', parents: [fid], appProperties: { opId: 'test' } };
        var body = '--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nملف تجربة من تطبيق مصروفات\n' + new Date().toISOString() + '\r\n--' + b + '--';
        return api(U + '?uploadType=multipart&fields=' + FIELDS, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: body });
      }).then(function (f) { ls(K.file, f.id); done('رُفع «' + f.name + '» بحجم ' + f.size + ' بايت، النسخة ' + f.version); });
    });
  };
  UI.extra.dtUpdate = function () {
    act(function () {
      var id = ls(K.file); if (!id) return Promise.reject(new Error('ارفع ملف التجربة أولاً'));
      return api(U + '/' + id + '?uploadType=media&fields=' + FIELDS, { method: 'PATCH', headers: { 'Content-Type': 'text/plain; charset=UTF-8' }, body: 'نص محدَّث في المكان نفسه\n' + new Date().toISOString() }).then(function (f) {
        return ensureFolder().then(count).then(function (n) { done('حُدِّث الملف نفسه (المعرّف ' + (f.id === id ? 'لم يتغير' : 'تغيّر!') + ')، النسخة ' + f.version + '، عدد الملفات في المجلد ' + n); });
      });
    });
  };
  UI.extra.dtRead = function () {
    act(function () {
      var id = ls(K.file); if (!id) return Promise.reject(new Error('ارفع ملف التجربة أولاً'));
      return api(D + '/' + id + '?alt=media', { raw: true }).then(function (t) { done('تم التنزيل: «' + t.replace(/\s+/g, ' ').slice(0, 70) + '»'); });
    });
  };

  /* ---------- الشاشة ---------- */
  S.driveTest = function () {
    if (!ready()) loadGis().then(function () { client(); }).catch(function () {});
    var t = tok(), now = Date.now(), st;
    if (!t) st = 'غير مسجَّل الدخول';
    else if (t.exp <= now) st = 'انتهت الموافقة منذ ' + Math.round((now - t.exp) / 60000) + ' دقيقة';
    else st = 'سارية، تبقّى ' + Math.round((t.exp - now) / 60000) + ' دقيقة (حُصل عليها ' + clock(t.at) + ')';
    var l; try { l = JSON.parse(ls(K.log) || '[]'); } catch (e) { l = []; }
    var h = '<div class="card" style="font-size:13px;color:#5b6475">تجربة مؤقتة لربط درايف. لا تلمس بياناتك المالية ولا ترفعها، وصلاحيتها الملفات التي ينشئها التطبيق فقط. جرّب بالترتيب، ثم أغلق التطبيق وافتحه وعُد إلى هنا.</div>';
    h += '<div class="card"><b>' + esc(st) + '</b>' + (busy ? '<div style="color:#b26a00;font-size:13px;margin-top:4px">جارٍ التنفيذ…</div>' : '') + '</div>';
    h += '<button class="cta" data-act="dtSignIn">١ تسجيل الدخول</button>';
    h += '<button class="cta sec" data-act="dtFolder">٢ إنشاء/فحص مجلد «' + FOLDER + '»</button>';
    h += '<button class="cta sec" data-act="dtUpload">٣ رفع ملف تجربة</button>';
    h += '<button class="cta sec" data-act="dtUpdate">٤ تحديث الملف في مكانه</button>';
    h += '<button class="cta sec" data-act="dtRead">٥ تنزيل وعرض الملف</button>';
    h += '<div class="sect">اختبار عمر الموافقة</div>';
    h += '<button class="cta sec" data-act="dtSilent">تجديد بلا سؤال (بعد انتهاء الموافقة)</button>';
    h += '<button class="cta sec" data-act="dtForget">مسح الرمز المحفوظ على الجوال</button>';
    h += '<div class="sect">السجل</div>' + (l.length ? l.map(function (x) { return '<div class="item" style="font-size:13px;direction:rtl"><span>' + esc(x) + '</span></div>'; }).join('') : '<div class="empty">لا شيء بعد</div>');
    return UI.page('تجربة ربط درايف', h);
  };

  /* صف في الإعدادات قبل قسم «عن التطبيق» */
  var base = S.settings;
  S.settings = function () {
    var h = base.apply(this, arguments), mark = '<div class="sect">عن التطبيق</div>';
    var row = '<div class="sect">تجارب</div><button class="item" data-go="driveTest"><span>تجربة ربط درايف<div class="s">مؤقتة (المرحلة C0)</div></span>' + UI.ic('chev', 18) + '</button>';
    return typeof h === 'string' && h.indexOf(mark) > -1 ? h.replace(mark, row + mark) : h;
  };
})();
