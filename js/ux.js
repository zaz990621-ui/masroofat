/* القائمة المسطحة بألوان الأقسام، وصورة الفاتورة المثبتة في ص٢، وقراءة الفاتورة (الميثاق 3.12) */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc;
  var X = UI.extra = UI.extra || {};

  /* ---------- الأيقونات ---------- */
  var I = {
    bell: 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4', swap: 'M7 7h13l-4-4M17 17H4l4 4', box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', cal: 'M5 6h14v14H5zM5 10h14M9 3v5M15 3v5M9 15l2 2 4-4',
    bank: 'M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 20h18', hog: 'M3 17c0-2 .4-3.3 1.2-4.4L2.8 10.4l2.9.1.2-3.4 2.8 1.8L10.6 5.6l1.8 3 3.2-1.8.4 3.4c2 .7 3.6 2.3 5.2 4.8-.6 1.4-2 2-4.2 2zM7 17v2.5M14 17v2.5M17 13.6v.1',
    fx: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', cash: 'M3 7h18v10H3zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z', users: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-4 3-6 6-6s6 2 6 6M16 4.5a3.5 3.5 0 010 6.500M17 14c2.500.6 4 2.800 4 6',
    car: 'M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v3M17 16v3M7.5 14v.1M16.5 14v.1', phone: 'M7 3h10v18H7zM11 18h2', loop: 'M5 12a7 7 0 0112-5l2 2M19 4v5h-5M19 12a7 7 0 01-12 5l-2-2M5 20v-5h5', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
    plane: 'M3 11l18-7-7 18-3-7z', tool: 'M14 6a4 4 0 00-5 5l-6 6 3 3 6-6a4 4 0 005-5l-3 3-3-3z', list: 'M8 6h12M8 12h12M8 18h12M4 6v.1M4 12v.1M4 18v.1', chart: 'M4 20h16M7 20v-7M12 20V5M17 20v-11', filter: 'M3 5h18l-7 8v6l-4-2v-4z',
    shop: 'M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5', arc: 'M3 5h18v4H3zM5 9v11h14V9M10 13h4', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100'
  };
  var ic = function (n) { return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + I[n] + '"/></svg>'; };
  var COL = { act: '#a86a0a', money: '#185fa5', own: '#0f6e56', plan: '#534ab7', log: '#55606e' };

  S.menu = function () {
    var s = UI.st, nd = E.debts(s).filter(function (d) { return d.outstanding > 0; }).length;
    var G = [
      ['يحتاج إجراء', 'act', [['bell', 'بانتظار إجراء', 'pending', UI.badgeCount()], ['swap', 'التحويلات', 'transfers', E.pendingTransfers(s).length], ['box', 'طلبياتي', 'orders', UI.orderOpenCount ? UI.orderOpenCount() : 0], ['cal', 'إقفال الشهر', 'closeMonth']]],
      ['أموالي', 'money', [['bank', 'حساباتي', 'accountsView'], ['hog', 'حصالاتي', 'jars']].concat(s.settings.fx ? [['fx', 'محافظ العملات', 'fxHome']] : []).concat([['cash', 'الديون والسلف', 'debts', nd], ['users', 'الأشخاص والجهات', 'people']])],
      ['أشيائي', 'own', [['car', 'السيارات', 'cars', UI.carDue ? UI.carDue() : 0], ['phone', 'الأغراض', 'entities', 0, { open: 'things' }], ['loop', 'الخدمات', 'entities', 0, { open: 'services' }], ['lock', 'المواقع والرموز', 'sites']]],
      ['خططي', 'plan', [['plane', 'رحلاتي', 'trips'], ['tool', 'مشاريعي', 'projects']]],
      ['السجل والتقارير', 'log', [['list', 'السجل', 'history'], ['chart', 'المؤشرات', 'indicators'], ['filter', 'التقارير', 'reports'], ['shop', 'الموردون', 'vendors'], ['arc', 'الأرشيف', 'archive'], ['gear', 'الإعدادات', 'settings']]]
    ];
    return UI.page('القائمة', G.map(function (g) {
      return '<div class="mgrp" style="--g:' + COL[g[1]] + '"><h2>' + g[0] + '</h2><div class="mgrid">' + g[2].map(function (t) {
        return '<button class="mtile" data-go="' + t[2] + '"' + (t[4] ? ' data-p=\'' + JSON.stringify(t[4]) + '\'' : '') + '>' + ic(t[0]) + '<span>' + t[1] + '</span>' + (t[3] ? '<em>' + UI.ar(t[3]) + '</em>' : '') + '</button>';
      }).join('') + '</div></div>';
    }).join(''));
  };

  /* لون القسم تحت عنوان صفحته */
  var GRP = { pending: 'act', transfers: 'act', orders: 'act', closeMonth: 'act', accountsView: 'money', jars: 'money', fxHome: 'money', debts: 'money', people: 'money', person: 'money',
    cars: 'own', car: 'own', entities: 'own', entity: 'own', sites: 'own', partNew: 'own', partView: 'own', partExtra: 'own', visitNew: 'own', visitView: 'own', faultView: 'own',
    trips: 'plan', projects: 'plan', indicators: 'log', reports: 'log', vendors: 'log', archive: 'log', settings: 'log' };
  var basePage = UI.page;
  UI.page = function () {
    var h = basePage.apply(this, arguments), g = GRP[UI.cur && UI.cur.name];
    return g ? h.replace('<div class="top">', '<div class="top grp" style="--g:' + COL[g] + '">') : h;
  };

  /* ---------- صورة الفاتورة المثبتة ---------- */
  var urls = {};
  var inv = function () { return (UI.D.attPending || []).filter(function (a) { return a.kind === 'image'; })[0]; };
  var baseLines = S.entryLines;
  S.entryLines = function () {
    var h = baseLines.apply(this, arguments), a = inv(), D = UI.D, box;
    if (!a) box = '<div class="g2b"><button class="btn2" data-act="attAddEntry">＋ صورة الفاتورة</button><button class="btn2" data-act="attPasteEntry">لصق الفاتورة</button></div>';
    else box = '<div class="invbox' + (D.invHide ? ' off' : '') + '"><div class="invbar"><button data-act="ocrRead">اقرأ الفاتورة</button><button data-act="invZoom">' + (D.invZoom ? 'تصغير' : 'تكبير') + '</button><button data-act="invToggle">' + (D.invHide ? 'إظهار الصورة' : 'إخفاء') + '</button></div>' +
      (D.invHide ? '' : '<div class="invscroll" id="invscroll"><img id="invimg" data-inv="' + a.id + '"' + (urls[a.id] ? ' src="' + urls[a.id] + '"' : '') + ' style="width:' + (D.invZoom ? '230%' : '100%') + '" alt="صورة الفاتورة"></div>') + '</div>';
    return h.replace('<div class="ln">', box + '<div class="ln">');
  };
  X.invZoom = function () { UI.D.invZoom = !UI.D.invZoom; UI.D.invHide = false; UI.render(); };
  X.invToggle = function () { UI.D.invHide = !UI.D.invHide; UI.render(); };
  function fill() {
    var img = document.getElementById('invimg'); if (!img) return;
    var box = img.parentNode, D = UI.D, id = img.dataset.inv;
    var restore = function () { box.scrollTop = D.invY || 0; box.scrollLeft = D.invX || 0; box.onscroll = function () { D.invY = box.scrollTop; D.invX = box.scrollLeft; }; };
    img.onload = restore;
    if (urls[id]) return;
    UI.store.getBlob(id).then(function (r) { if (r && r.buf) { urls[id] = URL.createObjectURL(new Blob([r.buf], { type: r.type })); img.src = urls[id]; } });
  }
  var host = document.getElementById('app');
  if (host && window.MutationObserver) new MutationObserver(fill).observe(host, { childList: true });

  /* ---------- قراءة الفاتورة ---------- */
  var SKIP = /(مجموع|اجمالي|إجمالي|الاجمالي|ضريب|القيمة المضافة|المبلغ|نقد|مدى|الباقي|المتبقي|المدفوع|خصم|فاتورة|التاريخ|هاتف|جوال|السجل|الرقم|شكر|كاشير|فرع|total|vat|tax|cash|mada|visa|change|invoice|date|tel\b|no\.|receipt|amount)/i;
  var norm = function (raw) { return raw.replace(/[\u0660-\u0669]/g, function (c) { return c.charCodeAt(0) - 0x660; }).replace(/\u066B/g, '.').replace(/(\d),(\d{2})(?!\d)/g, '$1.$2').replace(/[\u200e\u200f\ufeff]/g, '').trim(); };
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  /* فاتورة فيها سطر «سعر × كمية» تحت اسم كل صنف (الريال قد يُقرأ 5R) */
  var QL = /[x×]\s*(\d+(?:\.\d+)?)\s*(?:[S5]R|ر\.?س|ريال)\s*(\d+(?:\.\d+)?)/i;
  var LONE = /^(?:SR|SAR|ر\.?س)\s*(\d+\.\d{2})$|^(\d+\.\d{2})\s*(?:SR|SAR|ر\.?س|ريال)$/i;
  function parseQtyLines(lines) {
    var items = [], buf = [], lone = [], money = [];
    for (var i = 0; i < lines.length; i++) {
      var t = lines[i], m = t.match(QL), l = t.match(LONE);
      (t.match(/\d+\.\d{2}/g) || []).forEach(function (v) { money.push(+v); });
      if (m) {
        if (buf.length) items.push({ desc: buf.join(' ').replace(/\s+/g, ' ').slice(0, 60), qty: +m[2] || 1, price: +m[1], on: +m[1] > 0 });
        buf = []; continue;
      }
      if (l) { if (!items.length && !buf.length) lone.push(+(l[1] || l[2])); buf = []; continue; }
      if (/[S5]R(?![A-Za-z])|خصم|^[\d\s\-–—]+$/.test(t) || SKIP.test(t)) { buf = []; continue; }
      if ((t.match(/[A-Za-z\u0621-\u064A]/g) || []).length >= 2) buf.push(t);
    }
    /* عمود إجماليات الأسطر أدق من سطر الكمية: يُعتمد إذا كان مجموعه رقماً وارداً في الفاتورة */
    var n = items.length, tot = lone.slice(0, n), sum = r2(tot.reduce(function (a, v) { return a + v; }, 0));
    if (n && tot.length === n && money.filter(function (v) { return Math.abs(v - sum) < 0.005; }).length > (n === 1 ? 1 : 0)) {
      items.forEach(function (x, k) { x.price = r2(tot[k] / x.qty); x.on = x.price > 0; });
      items.total = sum;
    }
    return items;
  }
  /* فاتورة جدول: القراءة تفك الأعمدة، فلا سعر موثوق. تُقرأ الأسماء فقط */
  var NUMROW = /^[\d\s.%٪Oo]+$/;
  function parseTable(lines) {
    var codes = lines.filter(function (t) { return /^\d{8,14}$/.test(t); }).length;
    var names = lines.filter(function (t) { return (t.match(/[\u0621-\u064A]/g) || []).length >= 2 && /\s/.test(t) && !SKIP.test(t) && !/جمالي|صافي|total|vat|amount|discount|ريال/i.test(t); });
    if (codes) names = names.slice(0, codes);
    var out = names.map(function (t) { return { desc: t.slice(0, 60), qty: 1, price: 0, on: true }; });
    out.table = true; return out;
  }
  UI.ocrParse = function (text) {
    var lines = String(text || '').split(/\r?\n/).map(norm).filter(Boolean);
    if (lines.some(function (t) { return QL.test(t); })) { var q = parseQtyLines(lines); if (q.length) return q; }
    if (lines.filter(function (t) { return NUMROW.test(t); }).length >= 10) { var tb = parseTable(lines); if (tb.length) return tb; }
    var out = [];
    lines.forEach(function (t) {
      if (!t || SKIP.test(t)) return;
      /* المقاس (2 لتر، 500 جم) جزء من الاسم لا سعر */
      var SZ = /(\d+(?:\.\d+)?)\s*[A-Za-z\u0627]?\s*(لتر|مل|كيلو|كجم|كغ|جم|جرام|حبة|حبه|kg|gm|g|ml|l)(?=\s|$)/gi, sizes = [];
      var bare = t.replace(SZ, function (m) { sizes.push(m); return ' ~' + 'ج'.repeat(sizes.length) + '~ '; });
      var nums = (bare.replace(/\d+(\.\d+)?\s*%|%\s*\d+(\.\d+)?/g, ' ').match(/\d+(\.\d+)?/g) || []).map(Number);
      var name = bare.replace(/(?:^|\s)[x×*@]?\d+(\.\d+)?(?=\s|$)/g, ' ').replace(/(ر\.س|ريال|SAR|SR)(?=\s|$)/gi, ' ').replace(/[|_*=#:\-–—]+/g, ' ').replace(/~(ج+)~/g, function (m, k) { return sizes[k.length - 1]; }).replace(/\s+/g, ' ').trim();
      if ((name.match(/[A-Za-z\u0621-\u064A]/g) || []).length < 2) return;
      var price = 0, qty = 1, n = nums.filter(function (v) { return v > 0 && v < 100000; });
      if (n.length) price = n[n.length - 1];
      /* كمية × سعر = إجمالي */
      for (var i = 0; i < n.length; i++) for (var j = 0; j < n.length; j++) {
        var tot = n[n.length - 1];
        if (n.length >= 3 && i !== j && i < n.length - 1 && j < n.length - 1 && n[i] === Math.round(n[i]) && n[i] > 1 && n[i] < 100 && Math.abs(n[i] * n[j] - tot) < 0.02) { qty = n[i]; price = n[j]; }
      }
      out.push({ desc: name.slice(0, 60), qty: qty, price: price, on: price > 0 });
    });
    return out;
  };
  /* وسم الصنف من بنده: وصف سابق مطابق أو قريب، ثم اسم الوسم داخل الوصف */
  var words = function (v) { return String(v || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().split(/[^0-9a-z\u0621-\u064A]+/).filter(Boolean).map(function (w) { return w.length > 4 && w.indexOf('ال') === 0 ? w.slice(2) : w; }); };
  UI.autoTag = function (it, desc) {
    var d = words(desc); if (!it || !d.length) return '';
    var live = (it.tags || []).filter(function (t) { return !t.archived; }), best = null, score = 0;
    UI.lineDescs(it).forEach(function (r) {
      var p = words(r.d), t = live.filter(function (x) { return x.id === r.tag; })[0]; if (!t || !p.length) return;
      var same = p.filter(function (w) { return d.indexOf(w) >= 0; }).length / Math.max(p.length, d.length);
      if (same >= 0.6 && same > score) { score = same; best = t; }
    });
    if (best) return best.name;
    var line = ' ' + d.join(' ') + ' ';
    var hit = live.filter(function (t) { var w = words(t.name); return w.length && line.indexOf(' ' + w.join(' ') + ' ') >= 0; });
    hit.sort(function (a, b) { return line.indexOf(' ' + words(a.name).join(' ') + ' ') - line.indexOf(' ' + words(b.name).join(' ') + ' ') || b.name.length - a.name.length; });
    return hit.length ? hit[0].name : '';
  };
  X.ocrRead = function () {
    var a = inv(); if (!a) return;
    if (!UI.drive || !UI.drive.ocr) return UI.toast('ربط درايف غير متاح');
    if (!navigator.onLine) return UI.toast('القراءة تحتاج إنترنت');
    UI.drive.ask(function () {
      UI.toast('جارٍ قراءة الفاتورة…');
      UI.store.getBlob(a.id).then(function (r) { return UI.drive.ocr(r.buf, r.type); }).then(function (text) {
        var rows = UI.ocrParse(text);
        if (!UI.cur || UI.cur.name !== 'entryLines') return;
        UI.D.ocrRows = rows; UI.D.ocrTotal = rows.total || 0; UI.D.ocrTable = !!rows.table; UI.D.ocrText = text;
        rows.forEach(function (x, i) { UI.D['od' + i] = x.desc; UI.D['oq' + i] = String(x.qty); UI.D['op' + i] = x.price ? String(x.price) : ''; UI.D['ot' + i] = UI.autoTag(E.item(UI.st, UI.D.itemId), x.desc); });
        UI.go('ocrReview', {});
      }).catch(function (e) { UI.toast(e && e.message === 'NOTOKEN' ? 'انتهت الموافقة، اضغط مرة ثانية' : 'تعذّرت القراءة: ' + (e && e.message || 'خطأ')); });
    });
  };
  function sumText() {
    var D = UI.D, s = 0;
    (D.ocrRows || []).forEach(function (x, i) { if (x.on) s += (parseFloat(D['oq' + i]) || 1) * (parseFloat(D['op' + i]) || 0); });
    s = Math.round(s * 100) / 100;
    var t = D.ocrTotal;
    return 'مجموع المحدد: ' + s.toFixed(2) + (t ? (Math.abs(s - t) < 0.005 ? ' · يطابق إجمالي الفاتورة ✓' : ' · إجمالي الفاتورة ' + t.toFixed(2)) : '');
  }
  document.addEventListener('input', function (e) {
    var el = document.getElementById('ocrsum');
    if (!el || !/^o[qp]\d+$/.test(e.target.id)) return;
    UI.D[e.target.id] = e.target.value; el.textContent = sumText();
  });
  S.ocrReview = function () {
    var D = UI.D, rows = D.ocrRows || [];
    var h = rows.map(function (x, i) {
      return '<div class="card ocr' + (x.on ? '' : ' no') + '"><button class="ock" data-act="ocrTog" data-i="' + i + '" aria-pressed="' + x.on + '" aria-label="اختيار السطر">' + (x.on ? '✓' : '') + '</button><div><input class="inl" id="od' + i + '" value="' + esc(D['od' + i]) + '"><div class="g3"><input class="inl" id="oq' + i + '" inputmode="decimal" value="' + esc(D['oq' + i]) + '" aria-label="الكمية"><input class="inl" id="op' + i + '" inputmode="decimal" value="' + esc(D['op' + i]) + '" placeholder="سعر" aria-label="السعر"><input class="inl" id="ot' + i + '" list="ocrtags" value="' + esc(D['ot' + i] || '') + '" placeholder="وسم" aria-label="الوسم" autocomplete="off"></div></div></div>';
    }).join('') || '<div class="empty">ما قدرت أطلع أصناف من الصورة.</div>';
    var it = E.item(UI.st, D.itemId);
    h += '<datalist id="ocrtags">' + ((it && it.tags) || []).filter(function (t) { return !t.archived; }).map(function (t) { return '<option value="' + esc(t.name) + '">'; }).join('') + '</datalist>';
    if (rows.length) h += '<div class="ocrsum" id="ocrsum">' + sumText() + '</div>';
    if (D.ocrTable) h = '<div class="ocrnote">فاتورة على شكل جدول: قرأت الأسماء فقط، والأسعار ما تنقرأ بثقة. أضفها ثم عبّ الأسعار من الصورة المثبتة.</div>' + h;
    h += '<button class="item" data-act="ocrRaw"><span style="color:#1557b0">' + (D.ocrShow ? 'إخفاء' : 'عرض') + ' النص المقروء</span></button>' + (D.ocrShow ? '<pre class="ocrtext">' + esc(D.ocrText) + '</pre>' : '');
    return UI.page('أصناف الفاتورة', h, rows.length ? '<button class="cta" data-act="ocrUse">أضف المحدد للأصناف</button>' : '');
  };
  X.ocrTog = function (t) { var r = UI.D.ocrRows[t.dataset.i]; r.on = !r.on; UI.render(); };
  X.ocrRaw = function () { UI.D.ocrShow = !UI.D.ocrShow; UI.render(); };
  X.ocrUse = function () {
    var D = UI.D, n = D.nlines || 1;
    while (n > 0 && !(D['ld_' + (n - 1)] || '').trim() && !(UI.pf(D['lp_' + (n - 1)]) > 0) && !(D['la_' + (n - 1)] || []).length) n--;
    (D.ocrRows || []).forEach(function (x, i) {
      if (!x.on || !(D['od' + i] || '').trim()) return;
      D['ld_' + n] = D['od' + i].trim(); var q = UI.pf(D['oq' + i]); D['lq_' + n] = q > 1 ? String(q) : ''; D['lp_' + n] = D['op' + i] || ''; D['ltx_' + n] = (D['ot' + i] || '').trim(); n++;
    });
    D.nlines = Math.max(1, n); UI.back();
  };
})();
