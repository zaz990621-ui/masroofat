/* D1: مرفقات العمليات (صورة أو PDF). الصورة تُضغط عند الالتقاط ولا يُحفظ الأصل.
   الملفات في مخزن IndexedDB مستقل «blobs»، وفي العملية بيانات وصفية صغيرة فقط: op.att = [{id, kind, name, size, at}].
   لا تدخل الملفات في نسخة JSON اليدوية؛ تُرفع إلى درايف (D3) فتحمل بياناتها الوصفية fid وupAt وdsize، وبعد 30 يوماً من تحقق الرفع يُحذف الأصل المحلي (dropped) ويبقى المصغّر. */
(function () {
  'use strict';
  var UI = window.UI, S = UI.screens, esc = UI.esc, ar = UI.ar;
  var MAXSIDE = 2000, QUALITY = 0.8, THUMB = 200, PDF_MAX = 15 * 1024 * 1024;

  function mb(n) { return (n / 1048576).toFixed(n < 1048576 ? 2 : 1); }
  function newId() { return 'at_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function opOf(id) { return UI.st.ops.filter(function (o) { return o.id === id; })[0]; }
  function msg(t) { UI.toast(t); }

  /* ---------- المعالجة ---------- */
  function toBuf(blob) {
    if (blob.arrayBuffer) return blob.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = rej; r.readAsArrayBuffer(blob); });
  }
  function canvasBlob(cv, q) { return new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('toBlob')); }, 'image/jpeg', q); }); }
  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); });
    }
    return Promise.reject(new Error('no bitmap'));
  }
  function loadImg(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('img')); };
      im.src = u;
    });
  }
  function draw(src, w, h, max) {
    var k = Math.min(1, max / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cw, ch); cx.drawImage(src, 0, 0, cw, ch);
    return cv;
  }
  function processImage(file) {
    return loadBitmap(file).catch(function () { return loadImg(file); }).then(function (src) {
      var w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
      var big = draw(src, w, h, MAXSIDE), th = draw(src, w, h, THUMB);
      if (src.close) src.close();
      return canvasBlob(big, QUALITY).then(toBuf).then(function (buf) {
        return { type: 'image/jpeg', buf: buf, size: buf.byteLength, thumb: th.toDataURL('image/jpeg', 0.6), kind: 'image' };
      });
    });
  }
  function processFile(file) {
    var isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
      if (file.size > PDF_MAX) return Promise.reject(new Error('ملف PDF أكبر من 15 ميغابايت'));
      return toBuf(file).then(function (buf) { return { type: 'application/pdf', buf: buf, size: buf.byteLength, thumb: '', kind: 'pdf' }; });
    }
    if (/^image\//.test(file.type) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(file.name || '')) return processImage(file);
    return Promise.reject(new Error('الملف ليس صورة ولا PDF'));
  }
  /* يعالج الملف، يحفظه في المخزن، ويعيد البيانات الوصفية */
  function ingest(file) {
    return processFile(file).then(function (r) {
      var id = newId();
      return UI.store.putBlob({ id: id, type: r.type, buf: r.buf, thumb: r.thumb, size: r.size, at: new Date().toISOString() }).then(function () {
        return { id: id, kind: r.kind, name: (file.name || (r.kind === 'pdf' ? 'ملف.pdf' : 'صورة.jpg')).slice(0, 60), size: r.size, at: new Date().toISOString() };
      });
    });
  }
  function pickFiles(cb) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.style.display = 'none';
    inp.onchange = function () { var f = inp.files && inp.files[0]; document.body.removeChild(inp); if (f) cb(f); };
    document.body.appendChild(inp); inp.click();
  }
  function add(cb) {
    pickFiles(function (f) {
      msg('جارٍ تجهيز المرفق…');
      ingest(f).then(cb).catch(function (e) { msg('تعذّر الإرفاق: ' + (e && e.message || 'خطأ')); });
    });
  }
  /* لصق من الحافظة (iOS يطلب تأكيد «لصق» في كل مرة) */
  function paste(cb) {
    if (!navigator.clipboard || !navigator.clipboard.read) { msg('اللصق غير متاح في هذا الجوال، استعمل «إضافة صورة أو ملف»'); return; }
    navigator.clipboard.read().then(function (items) {
      var pick = null;
      items.forEach(function (it) { if (pick) return; it.types.forEach(function (t) { if (!pick && (/^image\//.test(t) || t === 'application/pdf')) pick = { it: it, t: t }; }); });
      if (!pick) { msg('لا توجد صورة في الحافظة. انسخ لقطة الشاشة أولاً'); return; }
      return pick.it.getType(pick.t).then(function (blob) {
        msg('جارٍ تجهيز المرفق…');
        var f = new File([blob], pick.t === 'application/pdf' ? 'pasted.pdf' : 'pasted.' + pick.t.split('/')[1], { type: pick.t });
        return ingest(f).then(cb);
      });
    }).catch(function (e) { msg(e && e.name === 'NotAllowedError' ? 'لم يُسمح باللصق. اضغط «لصق» عند ظهورها' : 'تعذّر اللصق: ' + (e && e.message || 'خطأ')); });
  }

  /* ---------- اختيار عدة ملفات (المشاريع): تُعالج واحداً بعد واحد، وcb لكل ملف ناجح ---------- */
  function addMany(cb, done) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.multiple = true; inp.style.display = 'none';
    inp.onchange = function () {
      var list = Array.prototype.slice.call(inp.files || []), ok = 0, bad = 0; document.body.removeChild(inp); if (!list.length) return;
      msg(list.length > 1 ? 'جارٍ تجهيز ' + ar(list.length) + ' مرفقات…' : 'جارٍ تجهيز المرفق…');
      list.reduce(function (pr, f) { return pr.then(function () { return ingest(f).then(function (m) { ok++; return cb(m); }).catch(function () { bad++; }); }); }, Promise.resolve())
        .then(function () { msg(bad ? 'أُضيف ' + ar(ok) + '، وتعذّر ' + ar(bad) : 'أُضيف ' + (ok > 1 ? ar(ok) + ' مرفقات' : 'المرفق')); if (done) done(); });
    };
    document.body.appendChild(inp); inp.click();
  }
  /* مرفقات المشاريع: للمشروع ولكل خيار */
  function fileAtts() {
    var l = [];
    ((UI.st && UI.st.files) || []).forEach(function (f) {
      if (f.kind !== 'project' && f.kind !== 'zkcase') return;
      var m = String(f.createdAt || '').slice(0, 7) || 'undated';
      if (f.kind === 'zkcase') (f.reports || []).forEach(function (r) { (r.att || []).forEach(function (a) { l.push({ a: a, m: m }); }); });
      (f.att || []).forEach(function (a) { l.push({ a: a, m: m }); });
      (f.lines || []).forEach(function (ln) { (ln.opts || []).forEach(function (o) { (o.att || []).forEach(function (a) { l.push({ a: a, m: m }); }); }); });
    });
    ((UI.st && UI.st.people) || []).forEach(function (p) { (p.att || []).forEach(function (a) { l.push({ a: a, m: 'parties' }); }); });
    return l;
  }
  /* حذف نهائي: من الجوال، ومن درايف إلى سلة المهملات إن كانت الموافقة سارية */
  function drop(list) {
    (list || []).forEach(function (a) { if (a.fid && UI.drive) UI.drive.trash(a.fid); UI.store.delBlob(a.id); delete cache[a.id]; });
  }
  UI.att = { addMany: addMany, paste: paste, drop: drop, fileAtts: fileAtts };

  /* ---------- عرض المصغّرات (بعد الرسم) ---------- */
  var cache = {};
  function hydrate() {
    var els = document.querySelectorAll('[data-attthumb]');
    Array.prototype.forEach.call(els, function (el) {
      if (el.dataset.done) return; el.dataset.done = '1';
      var id = el.dataset.attthumb;
      var set = function (rec) {
        if (!rec) { el.textContent = '؟'; el.title = 'الملف غير متوفر على هذا الجهاز'; return; }
        if (rec.thumb) { el.style.backgroundImage = 'url(' + rec.thumb + ')'; el.textContent = ''; } else el.textContent = 'PDF';
      };
      if (id in cache) return set(cache[id]);
      UI.store.getBlob(id).then(function (rec) { cache[id] = rec ? { thumb: rec.thumb } : null; set(cache[id]); }, function () { set(null); });
    });
    var big = document.getElementById('attbig');
    if (big && !big.dataset.done) {
      big.dataset.done = '1';
      var fid = big.dataset.fid, kind = big.dataset.kind;
      var remote = function (rec) {
        var th = rec && rec.thumb ? '<img src="' + rec.thumb + '" style="width:60%;border-radius:14px;margin-top:10px;opacity:.8" alt="">' : '<div style="font-size:56px;margin-top:20px">📄</div>';
        big.outerHTML = '<div id="attremote" style="text-align:center">' + th + '<div class="s" style="font-size:13px;color:#5b6475;margin:10px 0">الأصل محفوظ في درايف (حُذف من الجوال لتوفير المساحة)</div><button class="mini" data-act="attFetch" data-fid="' + fid + '" data-kind="' + kind + '">افتح الأصل من درايف</button></div>';
      };
      UI.store.getBlob(big.dataset.id).then(function (rec) {
        if ((!rec || !rec.buf) && fid) return remote(rec);
        if (!rec) { big.outerHTML = '<div class="empty">الملف غير متوفر على هذا الجهاز (ربما استُعيدت النسخة من ملف لا يحمل المرفقات).</div>'; return; }
        var u = URL.createObjectURL(new Blob([rec.buf], { type: rec.type }));
        if (rec.type === 'application/pdf') { big.outerHTML = '<div style="text-align:center;margin:30px 0"><div style="font-size:56px">📄</div><a class="mini" href="' + u + '" target="_blank" rel="noopener" style="display:inline-block;line-height:36px;text-decoration:none">فتح ملف PDF</a></div>'; }
        else big.src = u;
      }, function () { big.outerHTML = '<div class="empty">تعذّر قراءة الملف.</div>'; });
    }
  }
  /* جلب الأصل من درايف وعرضه دون حفظه على الجوال */
  UI.extra.attFetch = function (t) {
    var fid = t.dataset.fid, kind = t.dataset.kind, box = document.getElementById('attremote');
    if (!UI.drive) return msg('ربط درايف غير متاح');
    UI.drive.ask(function () {
      msg('جارٍ جلب الأصل من درايف…');
      UI.drive.fetchFile(fid).then(function (buf) {
        var type = kind === 'pdf' ? 'application/pdf' : 'image/jpeg', u = URL.createObjectURL(new Blob([buf], { type: type }));
        if (!box) return;
        if (kind === 'pdf') box.innerHTML = '<div style="margin:30px 0"><div style="font-size:56px">📄</div><a class="mini" href="' + u + '" target="_blank" rel="noopener" style="display:inline-block;line-height:36px;text-decoration:none">فتح الملف</a></div>';
        else box.innerHTML = '<img src="' + u + '" style="width:100%;border-radius:14px;margin-top:10px" alt="">';
      }).catch(function (e) { msg(e && e.message ? e.message : 'تعذّر الجلب'); });
    });
  };

  var host = document.getElementById('app');
  if (host && window.MutationObserver) new MutationObserver(function () { hydrate(); }).observe(host, { childList: true, subtree: false });

  function thumbs(list, act) {
    return '<div class="attrow">' + list.map(function (a) {
      return '<button class="attth" data-attthumb="' + a.id + '" data-act="' + act + '" data-id="' + a.id + '" aria-label="' + esc(a.name) + '"></button>';
    }).join('') + '</div>';
  }

  /* ---------- شاشة الإدخال (قبل الحفظ) ---------- */
  UI.attEntryRow = function () {
    var D = UI.D, list = D.attPending || [];
    return list.length ? thumbs(list, 'attViewPending') + '<button class="attmore" data-act="attAddEntry">＋ مرفق آخر</button>' : '';
  };
  UI.extra.attAddEntry = function () {
    add(function (m) { UI.D.attPending = (UI.D.attPending || []).concat([m]); UI.render(); });
  };
  UI.extra.attPasteEntry = function () {
    paste(function (m) { UI.D.attPending = (UI.D.attPending || []).concat([m]); UI.render(); });
  };
  UI.extra.attViewPending = function (t) { UI.go('attView', { pending: 1, aid: t.dataset.id }); };
  /* يُستدعى من حفظ المصروف: يربط ما أُرفق قبل الحفظ بالعملية */
  UI.attAfter = function (op) {
    var list = UI.D && UI.D.attPending; if (!list || !list.length || !op) return;
    op.att = (op.att || []).concat(list); UI.D.attPending = [];
  };

  /* ---------- تفاصيل العملية ---------- */
  UI.attSection = function (o) {
    var list = o.att || [];
    return '<div class="sect">المرفقات' + (list.length ? ' ' + ar(list.length) : '') + '</div>' + (list.length ? thumbs(list, 'attViewOp').replace(/data-id=/g, 'data-oid="' + o.id + '" data-id=') : '') +
      '<div class="g2b"><button class="btn2" data-act="attAddOp" data-oid="' + o.id + '">＋ ' + (list.length ? 'مرفق آخر' : 'صورة أو ملف') + '</button><button class="btn2" data-act="attPasteOp" data-oid="' + o.id + '">لصق من الحافظة</button></div>';
  };
  UI.extra.attAddOp = function (t) {
    var o = opOf(t.dataset.oid); if (!o) return;
    add(function (m) { o.att = (o.att || []).concat([m]); UI.save({ ops: [o] }).then(function () { msg('أُضيف المرفق'); UI.render(); }); });
  };
  UI.extra.attPasteOp = function (t) {
    var o = opOf(t.dataset.oid); if (!o) return;
    paste(function (m) { o.att = (o.att || []).concat([m]); UI.save({ ops: [o] }).then(function () { msg('أُضيف المرفق'); UI.render(); }); });
  };
  /* مرفق سطر (قبل الحفظ): D['la_'+i] */
  UI.attLine = function (i, isPaste) {
    var go = function (m) { var D = UI.D; D['la_' + i] = (D['la_' + i] || []).concat([m]); UI.render(); };
    if (isPaste) paste(go); else add(go);
  };
  UI.extra.attViewLine = function (t) { UI.go('attView', { oid: t.dataset.oid, line: Number(t.dataset.line), aid: t.dataset.id }); };
  UI.extra.attViewOp = function (t) { UI.go('attView', { oid: t.dataset.oid, aid: t.dataset.id }); };

  /* ---------- العارض ---------- */
  S.attView = function (p) {
    var list = p.line != null ? (p.oid ? ((((opOf(p.oid) || {}).details || [])[p.line] || {}).att || []) : (UI.D['la_' + p.line] || [])) : p.pending ? (UI.D.attPending || []) : ((opOf(p.oid) || {}).att || []), a = list.filter(function (x) { return x.id === p.aid; })[0];
    if (!a) return UI.page('المرفق', '<div class="empty">المرفق غير موجود</div>');
    var h = '<img id="attbig" data-id="' + a.id + '"' + (a.fid ? ' data-fid="' + a.fid + '"' : '') + ' data-kind="' + (a.kind || '') + '" style="width:100%;border-radius:14px;margin-top:10px" alt="">' +
      '<div class="s" style="font-size:13px;color:#5b6475;margin-top:8px">' + esc(a.name) + ' · ' + mb(a.size) + ' ميغابايت</div>';
    return UI.page('المرفق', h, '<button class="cta danger" data-act="attDel" data-oid="' + (p.oid || '') + '" data-id="' + a.id + '" data-pending="' + (p.pending ? 1 : '') + '"' + (p.line != null ? ' data-line="' + p.line + '"' : '') + '>حذف المرفق</button>');
  };
  UI.extra.attDel = function (t) {
    if (!confirm('حذف هذا المرفق نهائياً من الجوال؟')) return;
    var id = t.dataset.id, fidDel = (function () { var o0 = opOf(t.dataset.oid); if (!o0) return ''; var all = (o0.att || []).concat([].concat.apply([], (o0.details || []).map(function (d) { return d.att || []; }))); var m = all.filter(function (x) { return x.id === id; })[0]; return m && m.fid || ''; })();
    if (fidDel && UI.drive) UI.drive.trash(fidDel);
    if (t.dataset.line && t.dataset.oid) { var oo = opOf(t.dataset.oid), dd = oo && (oo.details || [])[Number(t.dataset.line)]; if (!dd) return; dd.att = (dd.att || []).filter(function (x) { return x.id !== id; }); UI.store.delBlob(id); delete cache[id]; return UI.save({ ops: [oo] }).then(function () { msg('حُذف المرفق'); UI.back(); }); }
    if (t.dataset.line) { var ln = 'la_' + t.dataset.line; UI.D[ln] = (UI.D[ln] || []).filter(function (x) { return x.id !== id; }); UI.store.delBlob(id); delete cache[id]; return UI.back(); }
    if (t.dataset.pending) { UI.D.attPending = (UI.D.attPending || []).filter(function (x) { return x.id !== id; }); UI.store.delBlob(id); delete cache[id]; return UI.back(); }
    var o = opOf(t.dataset.oid); if (!o) return;
    o.att = (o.att || []).filter(function (x) { return x.id !== id; });
    UI.store.delBlob(id); delete cache[id];
    UI.save({ ops: [o] }).then(function () { msg('حُذف المرفق'); UI.back(); });
  };

  /* ---------- ملخص في شاشة النسخة ---------- */
  UI.attBackupNote = function () {
    var n = 0, sz = 0; UI.st.ops.forEach(function (o) { (o.att || []).forEach(function (a) { n++; sz += a.size || 0; }); (o.details || []).forEach(function (d) { (d.att || []).forEach(function (a) { n++; sz += a.size || 0; }); }); });
    fileAtts().forEach(function (x) { n++; sz += x.a.size || 0; });
    var dc = UI.drive ? UI.drive.counts() : { up: 0, dropped: 0, pending: 0 };
    return '<div class="card"><b>المرفقات: ' + ar(n) + (n ? ' · ' + mb(sz) + ' ميغابايت' : '') + '</b><div class="s" style="font-size:13px;color:#5b6475;margin-top:6px;line-height:1.7">لا تدخل صور العمليات والمشاريع وملفات PDF في ملف النسخة اليدوي، بل تُرفع تلقائياً إلى درايف (مجلد attachments) مع نسخة درايف التلقائية: مرفوع ' + ar(dc.up) + ' · بانتظار الرفع ' + ar(dc.pending) + '. بعد 30 يوماً من رفع المرفق والتأكد من حجمه يُحذف الأصل من الجوال ويبقى المصغّر، ويُفتح الأصل من درايف بالضغط عليه.</div></div>';
  };

  /* ---------- تنظيف الملفات اليتيمة (عملية محذوفة أو إدخال لم يُحفظ) ---------- */
  function cleanup() {
    if (!UI.store || !UI.store.blobKeys) return;
    UI.store.blobKeys().then(function (keys) {
      var used = {}; UI.st.ops.forEach(function (o) { (o.att || []).forEach(function (a) { used[a.id] = 1; }); (o.details || []).forEach(function (d) { (d.att || []).forEach(function (a) { used[a.id] = 1; }); }); });
      fileAtts().forEach(function (x) { used[x.a.id] = 1; });
      var pend = {}; ((UI.D && UI.D.attPending) || []).concat((UI.D && UI.D.poatt) || []).concat((UI.D && UI.D.zatt) || []).forEach(function (a) { pend[a.id] = 1; }); if (UI.D) Object.keys(UI.D).forEach(function (k) { if (/^la_\d+$/.test(k)) (UI.D[k] || []).forEach(function (a) { pend[a.id] = 1; }); });
      var day = 86400000, now = Date.now();
      keys.forEach(function (k) {
        if (used[k] || pend[k]) return;
        var t = parseInt(String(k).slice(3, 11), 36);   /* الوقت مضمّن في المعرّف */
        if (isNaN(t) || now - t < day) return;
        UI.store.delBlob(k);
      });
    }).catch(function () {});
  }
  setTimeout(cleanup, 15000);
  UI.attCleanup = cleanup;
})();
