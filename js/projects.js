/* المشاريع (المرحلة F3): شيء تنوي عمله (تأثيث، سفر، ملحق…) بخطة ببنود وتقدير لكل بند.
   - الخطة وحدها لا تمس رصيداً ولا رقم اليوم. المال يتحرك فقط بالشراء الفعلي (بند «شراء كبير»).
   - المشروع يُحفظ في مجموعة files بنوع kind:'project'، فيدخل في النسخ اليدوي ونسخ درايف والاستعادة دون تغيير.
   - الحصالة اختيارية: تُنشأ للمشروع أو تُربط بموجودة فتصير «حصالة مشروع» (سحب جزئي بسقف المتاح). تعديل هدفها بزر صريح لا تلقائياً.
   - إكمال المشروع أو إلغاؤه يغلق حصالته ويعيد المتاح للاحتياط بتأكيد. */
(function () {
  'use strict';
  var UI = window.UI, E = Engine, S = UI.screens, esc = UI.esc, f0 = UI.f0, f2 = UI.f2, ar = UI.ar;
  UI.extra = UI.extra || {};
  var STATES = { planning: 'قيد التخطيط', doing: 'قيد التنفيذ', done: 'مكتمل', cancelled: 'ملغى' };
  var ORDER = ['planning', 'doing', 'done', 'cancelled'];
  var R2 = function (n) { return Math.round(n * 100) / 100; };

  /* ---------- البيانات ---------- */
  function projects() { return (UI.st.files || []).filter(function (f) { return f.kind === 'project'; }); }
  function proj(id) { return projects().filter(function (p) { return p.id === id; })[0]; }
  function lineOf(p, id) { return ((p && p.lines) || []).filter(function (l) { return l.id === id; })[0]; }
  function info(l) {
    var o = l.opId ? E.op(UI.st, l.opId) : null, b = !!(o && !o.voided);
    return { bought: b, actual: b ? o.amount : 0, op: b ? o : null };
  }
  function pickOf(l) { return ((l && l.opts) || []).filter(function (o) { return o.id === l.pick; })[0]; }
  /* المتوقع للبند: سعر الخيار المختار إن وُجد، وإلا التقدير */
  function expOf(l) { var o = pickOf(l); return o && o.price > 0 ? Number(o.price) : (l.est > 0 ? Number(l.est) : 0); }
  function totals(p) {
    var t = { n: 0, est: 0, noEst: 0, bought: 0, actual: 0, boughtEst: 0, diff: 0, leftEst: 0, leftNoEst: 0 };
    (p.lines || []).forEach(function (l) {
      var i = info(l), est = l.est > 0 ? Number(l.est) : 0; t.n++;
      if (est) t.est += est; else t.noEst++;
      if (i.bought) { t.bought++; t.actual += i.actual; if (est) { t.boughtEst += est; t.diff += i.actual - est; } }
      else { var x = expOf(l); t.leftEst += x; if (!x) t.leftNoEst++; }
    });
    ['est', 'actual', 'boughtEst', 'diff', 'leftEst'].forEach(function (k) { t[k] = R2(t[k]); });
    t.projected = R2(t.actual + t.leftEst);
    return t;
  }
  function jarOf(p) { return p && p.jarId ? E.byId(UI.st.jars, p.jarId) : null; }
  function liveJar(p) { var j = jarOf(p); return j && (j.state === 'collecting' || j.state === 'complete') ? j : null; }
  UI.projectOfJar = function (jarId) { return projects().filter(function (p) { return p.jarId === jarId; })[0]; };
  function bar(pct) { return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>'; }
  function fail(e) { UI.cur.err = e; UI.render(); window.scrollTo(0, document.body.scrollHeight); }
  function saveFiles() { return UI.save({ files: 1 }); }
  function openProject(id) { UI.stack = [{ name: 'main', p: {} }, { name: 'projects', p: {} }]; UI.cur = { name: 'project', p: { id: id } }; UI.D = {}; UI.render(); window.scrollTo(0, 0); }
  function pj(o) { return "data-p='" + JSON.stringify(o) + "'"; }
  UI.projectsActive = function () { return projects().filter(function (p) { return p.state === 'planning' || p.state === 'doing'; }).length; };

  /* ---------- مكوّنات التصميم المشتركة (F3c) ---------- */
  function pct(a, b) { return b > 0 ? Math.max(0, Math.min(100, a / b * 100)) : 0; }
  function prog(a, b, cls) { return '<div class="pjbar' + (cls ? ' ' + cls : '') + '"><i style="width:' + pct(a, b) + '%"></i></div>'; }
  function opened(k) { return !!(UI.D && UI.D.pjo && UI.D.pjo[k]); }
  UI.extra.pjMore = function (t) { UI.D = UI.D || {}; UI.D.pjo = UI.D.pjo || {}; UI.D.pjo[t.dataset.k] = !UI.D.pjo[t.dataset.k]; UI.render(); };
  function more(k) { return '<button class="pjmore" data-act="pjMore" data-k="' + k + '" aria-label="المزيد">' + (opened(k) ? '×' : '⋯') + '</button>'; }

  /* ---------- قائمة المشاريع ---------- */
  S.projects = function () {
    var l = projects(), act = l.filter(function (p) { return p.state === 'planning' || p.state === 'doing'; }), rest = l.filter(function (p) { return act.indexOf(p) < 0; });
    function card(p) {
      var t = totals(p), j = liveJar(p), ji = j && E.jarInfo(UI.st, j.id);
      return '<button class="pjc" data-go="project" ' + pj({ id: p.id }) + '><div class="pjc-h"><b>' + esc(p.name) + '</b><span class="pjpill s-' + p.state + '">' + STATES[p.state] + '</span></div>' +
        (t.n ? '<div class="pjc-n">' + f0(t.projected || t.est) + '<small> متوقع</small></div>' + prog(t.actual, t.projected || t.est) +
          '<div class="pjc-s"><span>' + ar(t.bought) + '/' + ar(t.n) + ' بنود</span>' + (ji ? '<span>الحصالة: المتاح ' + f0(ji.balance) + '</span>' : '<span>اشتُري ' + f0(t.actual) + '</span>') + '</div>' : '<div class="pjc-s"><span>لا بنود بعد</span></div>') + '</button>';
    }
    var h = '<div class="sect">نشطة ' + ar(act.length) + '</div>' + (act.map(card).join('') || '<div class="empty">لا مشاريع بعد. اضغط «مشروع جديد» وسجّل ما تنوي عمله.</div>');
    if (rest.length) h += '<div class="sect">مكتملة وملغاة ' + ar(rest.length) + '</div>' + rest.map(card).join('');
    return UI.page('مشاريعي', h, '<button class="cta" data-go="projectNew">مشروع جديد</button>');
  };

  /* ---------- مشروع جديد / تعديل ---------- */
  S.projectNew = function () {
    var D = UI.D; if (D.pfor !== 'new') UI.D = D = { pfor: 'new', pjname: '', pjwhen: '', pjnote: '' };
    return UI.page('مشروع جديد', UI.rowText('الاسم', 'pjname', D.pjname, 'مثال: تأثيث الصالة') + UI.rowText('الموعد المتوقع', 'pjwhen', D.pjwhen, 'اختياري، مثل: رمضان أو صيف 2027') + UI.rowText('ملاحظة', 'pjnote', D.pjnote, 'فكرة أو هدف (اختياري)') +
      '<div class="impact" style="margin:14px 0 0">يبدأ «قيد التخطيط». الخطة لا تمس أي رصيد ولا رقم اليوم، وتضيف البنود بعد إنشائه.</div>', UI.err() + '<button class="cta" data-act="saveProject">إنشاء</button>');
  };
  UI.extra.saveProject = function () {
    var D = UI.D, n = (D.pjname || '').trim(); if (!n) return fail(['اكتب اسم المشروع.']);
    var p = { id: E.newId('pj'), kind: 'project', name: n, state: 'planning', when: (D.pjwhen || '').trim(), note: (D.pjnote || '').trim(), jarId: '', lines: [], createdAt: new Date().toISOString() };
    UI.st.files.push(p); saveFiles().then(function () { UI.toast('أُنشئ المشروع'); openProject(p.id); });
  };
  S.projectEdit = function (p) {
    var pr = proj(p.id); if (!pr) return UI.page('مشروع', '<div class="empty">غير موجود</div>');
    var D = UI.D; if (D.pfor !== 'e' + pr.id) UI.D = D = { pfor: 'e' + pr.id, pjname: pr.name, pjwhen: pr.when || '', pjnote: pr.note || '', pjstate: pr.state };
    return UI.page('تعديل المشروع', UI.rowText('الاسم', 'pjname', D.pjname, '') + UI.rowText('الموعد المتوقع', 'pjwhen', D.pjwhen, 'اختياري') + UI.rowText('ملاحظة', 'pjnote', D.pjnote, 'اختياري') +
      UI.rowSel('الحالة', 'pjstate', ORDER.map(function (k) { return { v: k, t: STATES[k] }; }), D.pjstate),
      UI.err() + '<button class="cta" data-act="saveProjectEdit" data-pid="' + pr.id + '">حفظ</button><button class="cta sec" data-act="delProject" data-pid="' + pr.id + '">حذف المشروع</button>');
  };
  UI.extra.saveProjectEdit = function (t) {
    var pr = proj(t.dataset.pid), D = UI.D, n = (D.pjname || '').trim(); if (!pr) return; if (!n) return fail(['اكتب اسم المشروع.']);
    pr.name = n; pr.when = (D.pjwhen || '').trim(); pr.note = (D.pjnote || '').trim();
    setState(pr, STATES[D.pjstate] ? D.pjstate : pr.state, function () { UI.toast('تم الحفظ'); UI.back(); });
  };
  UI.extra.delProject = function (t) {
    var pr = proj(t.dataset.pid); if (!pr) return;
    if (!confirm('حذف المشروع «' + pr.name + '»؟ تُحذف الخطة ومرفقاتها فقط. ما اشتريته فعلاً يبقى في السجل، والحصالة المربوطة تبقى كما هي.')) return;
    UI.st.files = UI.st.files.filter(function (f) { return f.id !== pr.id; });
    var gone = (pr.att || []).concat([].concat.apply([], (pr.lines || []).map(lineAtts)));
    UI.store.deleteIds('files', [pr.id]).then(function () { UI.att.drop(gone); UI.toast('حُذف المشروع'); UI.toList('projects'); });
  };

  /* ---------- شاشة المشروع ---------- */
  function row(label, val, sub) { return '<div class="item"><span>' + label + (sub ? '<div class="s">' + sub + '</div>' : '') + '</span><span class="amt">' + val + '</span></div>'; }
  UI.extra.opMore = function () { UI.D = UI.D || {}; UI.D.opmore = !UI.D.opmore; UI.render(); };
  UI.extra.pjDet = function () { UI.D = UI.D || {}; UI.D.pjdet = !UI.D.pjdet; UI.render(); };
  S.project = function (p) {
    var pr = proj(p.id); if (!pr) return UI.page('مشروع', '<div class="empty">غير موجود</div>');
    UI.D = UI.D || {}; if (UI.D.projLink) delete UI.D.projLink;
    var t = totals(pr), j = jarOf(pr), live = liveJar(pr), ji = j && E.jarInfo(UI.st, j.id), h = '';
    /* البطاقة الرئيسية */
    h += '<div class="pjh"><div class="pjh-t"><b>' + esc(pr.name) + '</b><span class="pjpill s-' + pr.state + ' on">' + STATES[pr.state] + '</span></div>';
    if (pr.when) h += '<div class="pjh-w">الموعد المتوقع: ' + esc(pr.when) + '</div>';
    if (t.n) {
      var fin = t.projected || t.est;
      h += '<div class="pjh-l">المتوقع النهائي</div><div class="pjh-n">' + f2(fin) + '</div>' + prog(t.actual, fin, 'on') +
        '<div class="pjh-g"><div><b>' + f0(t.actual) + '</b><span>اشتُري</span></div><div><b>' + f0(t.leftEst) + '</b><span>المتبقي' + (t.leftNoEst ? ' *' : '') + '</span></div><div><b>' + ar(t.bought) + '/' + ar(t.n) + '</b><span>البنود</span></div></div>';
      if (t.leftNoEst) h += '<div class="pjh-w" style="margin-top:6px">* ' + ar(t.leftNoEst) + ' بنود بلا تقدير لا تدخل في المتبقي</div>';
    } else h += '<div class="pjh-w" style="margin-top:10px">أضف البنود وتقدير كل بند حين تعرفه.</div>';
    if (live) {
      var diff = R2(t.projected - j.target);
      h += '<div class="pjh-f"><div class="pjh-fr"><span>الحصالة · المتاح</span><b>' + f2(ji.balance) + '</b></div>' + prog(ji.contributed, j.target, 'on') +
        '<div class="pjh-fr s"><span>المجمَّع ' + f0(ji.contributed) + ' من ' + f0(j.target) + '</span><span>' + (ji.remaining > 0 ? (ji.months ? ar(ji.months) + ' أشهر للتجميع' : 'يبقى ' + f0(ji.remaining)) : 'اكتمل التجميع') + '</span></div>' +
        (t.projected > 0 && Math.abs(diff) > 0.004 ? '<button class="pjh-chip" data-act="pjDet">' + (diff > 0 ? 'الخطة تتجاوز ميزانية الحصالة بـ ' + f0(diff) : 'الخطة أقل من ميزانية الحصالة بـ ' + f0(-diff)) + ' ›</button>' : '') + '</div>';
    }
    h += '</div>';
    if (t.n && t.bought === t.n && pr.state !== 'done') h += '<div class="impact">كل البنود اشتُريت.<br><button class="mini" style="margin-top:8px" data-act="projState" data-pid="' + pr.id + '" data-v="done">اجعل المشروع مكتملاً</button></div>';

    /* البنود */
    h += '<div class="sect">البنود ' + ar(t.n) + '</div>';
    h += (pr.lines || []).map(function (l) {
      var i = info(l), x = expOf(l), o = pickOf(l), n = (l.opts || []).length, amt = i.bought ? f2(i.actual) : x ? f2(x) : '—';
      var sub = i.bought ? 'اشتُري ' + UI.dateShort(i.op.date) : o ? 'المختار: ' + esc(o.name) : n ? 'خيارات: ' + ar(n) : x ? 'تقدير' : 'بلا تقدير بعد';
      return '<button class="pjl pjl-b' + (i.bought ? ' ok' : '') + '" data-go="lineView" ' + pj({ pid: pr.id, lid: l.id }) + '><span class="pjl-r"><span class="pjl-d">' + (i.bought ? '✓' : '') + '</span><span class="pjl-m"><b>' + esc(l.name) + '</b><span class="s">' + sub + '</span></span><span class="pjl-a">' + amt + '</span><span class="pjl-c">‹</span></span></button>';
    }).join('') || '<div class="empty">لا بنود بعد</div>';

    /* التفاصيل (مطوية) */
    h += '<button class="pjtog" data-go="projFiles" ' + pj({ id: pr.id }) + '><span>المرفقات ' + ((pr.att || []).length ? ar(pr.att.length) : '') + '</span><span>›</span></button>';
    h += '<button class="pjtog" data-act="pjDet"><span>التفاصيل والأرقام</span><span>' + (UI.D.pjdet ? '﹀' : '›') + '</span></button>';
    if (UI.D.pjdet) {
      h += '<div class="card">';
      if (t.n) {
        h += row('التقدير الكلي', f2(t.est), t.noEst ? ar(t.noEst) + ' بنود بلا تقدير بعد' : '') + row('اشتُري فعلاً', f2(t.actual), ar(t.bought) + ' من ' + ar(t.n) + ' بنود');
        h += row('المتبقي (تقدير)', f2(t.leftEst), t.leftNoEst ? 'غير شامل ' + ar(t.leftNoEst) + ' بنود بلا تقدير' : '');
        if (t.boughtEst > 0) h += row('الفرق عن التقدير فيما اشتُري', (t.diff > 0 ? '+' : t.diff < 0 ? '−' : '') + f2(Math.abs(t.diff)), t.diff > 0 ? 'أكثر من التقدير' : t.diff < 0 ? 'أقل من التقدير' : 'مطابق');
        var pv = t.projected > 0 ? t.actual / t.projected * 100 : 0;
        h += row('إنجاز المبالغ', ar(Math.round(pv)) + '٪', 'المشترى ÷ المتوقع النهائي (المشترى + تقدير المتبقي)');
      }
      if (live) {
        h += row('المجمَّع في الحصالة', f2(ji.contributed), 'من الهدف ' + f2(j.target)) + row('المسحوب', f2(ji.drawn), 'حصة الحصالة في مشتريات المشروع') + row('المتاح', f2(ji.balance));
        var d2 = R2(t.projected - j.target);
        if (t.projected > 0 && Math.abs(d2) > 0.004) {
          var mon = j.installment > 0 && t.projected > ji.contributed ? Math.ceil((t.projected - ji.contributed) / j.installment) : 0;
          h += '<div class="impact warn" style="margin:10px 0 0">' + (d2 > 0 ? 'الخطة (المتوقع النهائي ' + f2(t.projected) + ') أكبر من ميزانية الحصالة ' + f2(j.target) + ' بـ ' + f2(d2) + '. يُغطّى الفرق من الاحتياط عند الشراء، أو ترفع الهدف.' : 'الخطة (المتوقع النهائي ' + f2(t.projected) + ') أقل من ميزانية الحصالة ' + f2(j.target) + ' بـ ' + f2(-d2) + '. يرجع الفائض للاحتياط عند الإغلاق، أو تخفض الهدف.') +
            '<br><button class="mini" style="margin-top:8px" data-act="projJarSync" data-pid="' + pr.id + '">' + (d2 > 0 ? 'ارفع' : 'اخفض') + ' الهدف إلى ' + f2(t.projected) + '</button>' + (mon ? '<div class="s" style="font-size:12.5px;margin-top:6px">بالقسط الحالي يكتمل التجميع بعد ' + ar(mon) + ' أشهر</div>' : '') + '</div>';
        }
        h += '<div style="display:flex;gap:8px;margin-top:10px"><button class="mini sec" data-go="jarEdit" ' + pj({ id: j.id }) + '>تفاصيل الحصالة والقسط</button><button class="mini sec" data-act="projJarUnlink" data-pid="' + pr.id + '">فك الربط</button></div>';
      }
      h += '</div>';
    }
    if (j && !live) h += '<div class="card"><div class="s" style="font-size:14px;color:#5b6475">حصالة المشروع «' + esc(j.name) + '» ' + (j.state === 'executed' ? 'أُغلقت، وعاد المتاح إلى الاحتياط' : 'أُلغيت') + '</div></div>';
    if (!j) {
      var used = projects().map(function (x) { return x.jarId; }), free = E.jars(UI.st).filter(function (i) { return used.indexOf(i.jar.id) < 0; });
      h += '<div class="sect">التمويل</div><div class="card"><div style="font-size:14px;color:#5b6475;line-height:1.6">بلا حصالة: المشتريات تُدفع من الاحتياط. الحصالة اختيارية.</div>';
      h += t.est > 0 ? '<button class="mini" style="margin-top:10px" data-act="projJar" data-pid="' + pr.id + '">أنشئ حصالة بهدف ' + f2(t.est) + '</button>' : '<div class="s" style="font-size:13px;color:#5b6475;margin-top:8px">أضف تقديراً لبند واحد على الأقل لتنشئ حصالة بالهدف.</div>';
      if (free.length) h += UI.rowSel('أو اربط حصالة موجودة', 'pjjar', [{ v: '', t: '— اختر —' }].concat(free.map(function (i) { return { v: i.jar.id, t: i.jar.name + ' · ' + f2(i.balance) + ' من ' + f2(i.jar.target) }; })), UI.D.pjjar || '') + '<button class="mini sec" data-act="projJarLink" data-pid="' + pr.id + '">ربط</button>';
      h += '</div>';
    }
    return UI.page('المشروع', h + UI.err(), '<button class="cta" data-go="projLine" ' + pj({ pid: pr.id }) + '>بند جديد</button><button class="cta sec" data-go="projectEdit" ' + pj({ id: pr.id }) + '>تعديل المشروع أو حالته</button>');
  };

  /* ---------- المرفقات ---------- */
  function optsOf(l) { return (l && l.opts) || []; }
  function lineAtts(l) { return [].concat.apply([], optsOf(l).map(function (o) { return o.att || []; })); }
  function grid(list, q) {
    return list.length ? '<div class="attrow">' + list.map(function (a) { return '<button class="attth" data-go="projFile" ' + pj(Object.assign({ aid: a.id }, q)) + ' data-attthumb="' + a.id + '" aria-label="' + esc(a.name) + '"></button>'; }).join('') + '</div>' : '';
  }
  function addRow(key) { return '<div class="g2b"><button class="btn2" data-act="pfAdd"' + key + '>＋ صور أو PDF</button><button class="btn2" data-act="pfPaste"' + key + '>لصق من الحافظة</button></div>'; }
  /* صاحب القائمة: المشروع، أو خيار محفوظ، أو خيار لم يُحفظ بعد (D.poatt) */
  function holder(d) {
    var pr = proj(d.pid); if (!pr) return null;
    if (!d.lid) return { get: function () { return pr.att || []; }, set: function (v) { pr.att = v; }, saved: true };
    var l = lineOf(pr, d.lid), o = optsOf(l).filter(function (v) { return v.id === d.oid; })[0];
    if (o) return { get: function () { return o.att || []; }, set: function (v) { o.att = v; }, saved: true };
    var D = UI.D; return { get: function () { return D.poatt || []; }, set: function (v) { D.poatt = v; }, saved: false };
  }
  function addAtt(t, how) {
    var h = holder(t.dataset); if (!h) return;
    var one = function (m) { h.set(h.get().concat([m])); return h.saved ? saveFiles() : Promise.resolve(); };
    if (how === 'paste') UI.att.paste(function (m) { one(m).then(function () { UI.render(); }); });
    else UI.att.addMany(one, function () { UI.render(); });
  }
  UI.extra.pfAdd = function (t) { addAtt(t, 'pick'); };
  UI.extra.pfPaste = function (t) { addAtt(t, 'paste'); };
  S.projFiles = function (p) {
    var pr = proj(p.id); if (!pr) return UI.page('المرفقات', '<div class="empty">غير موجود</div>');
    var list = pr.att || [];
    return UI.page('مرفقات المشروع', '<div class="s" style="font-size:14px;color:#5b6475;margin-bottom:6px">' + esc(pr.name) + '</div>' +
      (grid(list, { pid: pr.id }) || '<div class="empty">مخطط، صور المكان من زوايا، عروض أسعار…</div>') + addRow(' data-pid="' + pr.id + '"'));
  };
  S.projFile = function (p) {
    var h = holder(p), a = h && h.get().filter(function (x) { return x.id === p.aid; })[0];
    if (!a) return UI.page('المرفق', '<div class="empty">المرفق غير موجود</div>');
    return UI.page('المرفق', '<img id="attbig" data-id="' + a.id + '"' + (a.fid ? ' data-fid="' + a.fid + '"' : '') + ' data-kind="' + (a.kind || '') + '" style="width:100%;border-radius:14px;margin-top:10px" alt=""><div class="s" style="font-size:13px;color:#5b6475;margin-top:8px">' + esc(a.name) + '</div>',
      '<button class="cta danger" data-act="pfDel" data-aid="' + a.id + '" data-pid="' + p.pid + '" data-lid="' + (p.lid || '') + '" data-oid="' + (p.oid || '') + '">حذف المرفق</button>');
  };
  UI.extra.pfDel = function (t) {
    var h = holder(t.dataset); if (!h || !confirm('حذف هذا المرفق نهائياً؟')) return;
    var gone = h.get().filter(function (x) { return x.id === t.dataset.aid; });
    h.set(h.get().filter(function (x) { return x.id !== t.dataset.aid; }));
    (h.saved ? saveFiles() : Promise.resolve()).then(function () { UI.att.drop(gone); UI.back(); });
  };

  /* ---------- صفحة البند ---------- */
  S.lineView = function (p) {
    var pr = proj(p.pid), l = pr && lineOf(pr, p.lid); if (!l) return UI.page('البند', '<div class="empty">غير موجود</div>');
    if (UI.D) { delete UI.D.plfor; delete UI.D.pofor; }
    var i = info(l), o = pickOf(l), x = expOf(l), est = l.est > 0 ? Number(l.est) : 0, ids = { pid: pr.id, lid: l.id }, key = ' data-pid="' + pr.id + '" data-lid="' + l.id + '"';
    var d = est && (i.bought || o) ? R2((i.bought ? i.actual : x) - est) : 0;
    var h = '<div class="pjh"><div class="pjh-t"><b>' + esc(l.name) + '</b><span class="pjpill on">' + (i.bought ? 'اشتُري' : o ? 'مختار' : 'بانتظار الشراء') + '</span></div><div class="pjh-w">' + esc(pr.name) + '</div>' +
      '<div class="pjh-l">' + (i.bought ? 'دفعت ' + UI.dateShort(i.op.date) : o && o.price > 0 ? 'سعر الخيار المختار' : 'التقدير') + '</div><div class="pjh-n">' + (i.bought ? f2(i.actual) : x ? f2(x) : '—') + '</div>' +
      (est && (i.bought || (o && o.price > 0)) ? '<div class="pjh-w">تقديرك ' + f2(est) + (d ? ' · ' + (d > 0 ? 'أكثر بـ ' : 'أقل بـ ') + f2(Math.abs(d)) : ' · مطابق') + '</div>' : '') + '</div>';
    var cond = String(l.cond || '').split('\n').map(function (c) { return c.trim(); }).filter(Boolean);
    if (cond.length) h += '<div class="sect">الشروط</div><div class="card">' + cond.map(function (c) { return '<div class="pjcond">' + esc(c) + '</div>'; }).join('') + '</div>';
    h += '<div class="sect">الخيارات ' + ((l.opts || []).length ? ar(l.opts.length) : '') + '</div>' + (l.opts || []).map(function (v) {
      var on = v.id === l.pick, sub = [v.shop, v.note, (v.att || []).length > 1 ? 'صور: ' + ar(v.att.length) : ''].filter(Boolean).map(esc).join(' · ');
      return '<div class="pjl' + (on ? ' ok' : '') + '"><div class="pjl-r"><button class="pjl-o" data-go="projOpt" ' + pj({ pid: pr.id, lid: l.id, oid: v.id }) + '>' + ((v.att || []).length ? '<span class="attth pjmini" data-attthumb="' + v.att[0].id + '"></span>' : '') + '<span class="pjl-m"><b>' + esc(v.name) + '</b>' + (sub ? '<span class="s">' + sub + '</span>' : '') + '</span><span class="pjl-a">' + (v.price > 0 ? f2(v.price) : '—') + '</span></button></div>' +
        '<div class="pjl-x"><button class="mini' + (on ? '' : ' sec') + '" data-act="optPick"' + key + ' data-oid="' + v.id + '" aria-pressed="' + on + '">' + (on ? '✓ المختار' : 'اخترته') + '</button>' +
        (/^https?:\/\//i.test(v.link || '') ? '<a class="mini sec pjlink" href="' + esc(v.link) + '" target="_blank" rel="noopener">افتح الرابط</a>' : '') + '</div></div>';
    }).join('') + '<button class="pjadd" data-go="projOpt" ' + pj(ids) + '>＋ خيار</button>';
    if (l.note) h += '<div class="sect">ملاحظة</div><div class="card" style="white-space:pre-wrap;font-size:14px;line-height:1.7">' + esc(l.note) + '</div>';
    if (i.bought) h += '<div class="card"><div style="display:flex;gap:8px"><button class="mini sec" data-go="opDetail" ' + pj({ id: l.opId }) + '>عملية الشراء</button><button class="mini sec" data-act="projUnlink"' + key + '>فك الربط</button></div></div>';
    return UI.page('البند', h + UI.err(), (i.bought ? '' : '<button class="cta" data-act="projBuy"' + key + '>اشتريت</button>') + '<button class="cta sec" data-go="projLine" ' + pj(ids) + '>تعديل البند</button>');
  };
  UI.extra.optPick = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid); if (!l) return;
    l.pick = l.pick === t.dataset.oid ? '' : t.dataset.oid; saveFiles().then(function () { UI.render(); });
  };

  /* ---------- الخيار ---------- */
  S.projOpt = function (p) {
    var pr = proj(p.pid), l = pr && lineOf(pr, p.lid); if (!l) return UI.page('خيار', '<div class="empty">غير موجود</div>');
    var o = (l.opts || []).filter(function (v) { return v.id === p.oid; })[0], D = UI.D, k = l.id + ':' + (p.oid || 'new');
    if (D.pofor !== k) UI.D = D = { pofor: k, poatt: [], poname: o ? o.name : '', poprice: o && o.price ? String(o.price) : '', poshop: o ? o.shop || '' : '', polink: o ? o.link || '' : '', ponote: o ? o.note || '' : '' };
    var key = ' data-pid="' + pr.id + '" data-lid="' + l.id + '" data-oid="' + (o ? o.id : '') + '"';
    return UI.page(o ? 'تعديل خيار' : 'خيار جديد', '<div class="s" style="font-size:14px;color:#5b6475;margin-bottom:6px">' + esc(l.name) + '</div>' +
      UI.rowText('الاسم أو الموديل', 'poname', D.poname, 'مثال: LG …') + UI.numRow('السعر', 'poprice', D.poprice, 'اختياري') + UI.rowText('المحل', 'poshop', D.poshop, 'اختياري') +
      UI.rowText('الرابط', 'polink', D.polink, 'الصقه هنا (اختياري)') + UI.rowText('ملاحظة', 'ponote', D.ponote, 'اختياري') +
      '<div class="sect">الصور</div>' + grid(o ? o.att || [] : D.poatt, { pid: pr.id, lid: l.id, oid: o ? o.id : '' }) + addRow(key),
      UI.err() + '<button class="cta" data-act="saveOpt"' + key + '>حفظ</button>' + (o ? '<button class="cta sec" data-act="delOpt"' + key + '>حذف الخيار</button>' : ''));
  };
  UI.extra.saveOpt = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid), D = UI.D; if (!l) return;
    var n = (D.poname || '').trim(), raw = String(D.poprice || '').trim(), price = 0;
    if (!n) return fail(['اكتب اسم الخيار أو الموديل.']);
    if (raw !== '') { price = UI.pf(raw); if (!(price > 0)) return fail(['السعر رقم أكبر من صفر، أو اتركه فارغاً.']); }
    var o = (l.opts || []).filter(function (v) { return v.id === t.dataset.oid; })[0];
    if (!o) { o = { id: E.newId('po'), att: D.poatt || [] }; D.poatt = []; l.opts = (l.opts || []).concat([o]); }
    o.name = n; o.price = R2(price); o.shop = (D.poshop || '').trim(); o.link = (D.polink || '').trim(); o.note = (D.ponote || '').trim();
    saveFiles().then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };
  UI.extra.delOpt = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid); if (!l) return;
    var gone = [].concat.apply([], l.opts.filter(function (v) { return v.id === t.dataset.oid; }).map(function (v) { return v.att || []; }));
    if (!confirm('حذف الخيار' + (gone.length ? ' ومرفقاته' : '') + '؟')) return;
    l.opts = (l.opts || []).filter(function (v) { return v.id !== t.dataset.oid; }); if (l.pick === t.dataset.oid) l.pick = '';
    saveFiles().then(function () { UI.att.drop(gone); UI.back(); });
  };

  /* ---------- البنود ---------- */
  S.projLine = function (p) {
    var pr = proj(p.pid); if (!pr) return UI.page('بند', '<div class="empty">غير موجود</div>');
    var l = p.lid ? lineOf(pr, p.lid) : null, D = UI.D, key = pr.id + ':' + (p.lid || 'new');
    if (D.plfor !== key) UI.D = D = { plfor: key, plname: l ? l.name : '', plest: l && l.est ? String(l.est) : '', plnote: l ? l.note || '' : '', plcond: l ? l.cond || '' : '' };
    return UI.page(l ? 'تعديل بند' : 'بند جديد', '<div class="s" style="font-size:14px;color:#5b6475;margin-bottom:6px">' + esc(pr.name) + '</div>' +
      UI.rowText('اسم البند', 'plname', D.plname, 'مثال: كنب') + UI.numRow('التقدير', 'plest', D.plest, 'اتركه فارغاً إن لم تعرفه بعد') + '<label class="pjta" for="plcond">الشروط<small>سطر لكل شرط</small></label><textarea id="plcond" class="inl pjta" rows="4" placeholder="العرض 90 كحد أقصى">' + esc(D.plcond) + '</textarea>' +
      UI.rowText('ملاحظة', 'plnote', D.plnote, 'اختياري'),
      UI.err() + '<button class="cta" data-act="saveLine" data-pid="' + pr.id + '" data-lid="' + (l ? l.id : '') + '">حفظ</button>' + (l ? '<button class="cta sec" data-act="delLine" data-pid="' + pr.id + '" data-lid="' + l.id + '">حذف البند</button>' : ''));
  };
  UI.extra.saveLine = function (t) {
    var pr = proj(t.dataset.pid), D = UI.D, n = (D.plname || '').trim(), raw = String(D.plest == null ? '' : D.plest).trim(), est = 0;
    if (!pr) return; if (!n) return fail(['اكتب اسم البند.']);
    if (raw !== '') { est = UI.pf(raw); if (!(est > 0)) return fail(['التقدير رقم أكبر من صفر، أو اتركه فارغاً.']); }
    var l = t.dataset.lid ? lineOf(pr, t.dataset.lid) : null;
    if (!l) { l = { id: E.newId('pl'), name: n, est: 0, note: '', opId: '' }; pr.lines = pr.lines || []; pr.lines.push(l); }
    l.name = n; l.est = R2(est); l.note = (D.plnote || '').trim(); l.cond = (D.plcond || '').trim();
    saveFiles().then(function () { UI.toast('تم الحفظ'); UI.back(); });
  };
  UI.extra.delLine = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid); if (!l) return;
    if (!confirm('حذف البند «' + l.name + '»؟' + (info(l).bought ? ' عملية الشراء تبقى في السجل.' : '') + (lineAtts(l).length ? ' وتُحذف صور خياراته.' : ''))) return;
    pr.lines = pr.lines.filter(function (x) { return x.id !== l.id; });
    saveFiles().then(function () { UI.att.drop(lineAtts(l)); openProject(pr.id); UI.toast('حُذف البند'); });
  };
  UI.extra.projUnlink = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid); if (!l) return;
    if (!confirm('فك ربط البند بعملية الشراء؟ العملية تبقى في السجل، ويعود البند «غير مشترى».')) return;
    l.opId = ''; saveFiles().then(function () { UI.render(); });
  };

  /* ---------- الشراء الفعلي: شاشة الإدخال المعتادة بالبند «شراء كبير» ---------- */
  UI.extra.projBuy = function (t) {
    var pr = proj(t.dataset.pid), l = pr && lineOf(pr, t.dataset.lid); if (!l) return;
    var s = UI.st, la = (s.settings.lastAcc || {}).offBudget || s.settings.mainAccount.reserve;
    UI.D = { itemId: 'big', amountStr: '', date: UI.today(), accountId: la, note: pr.name + ' · ' + l.name + (pickOf(l) ? ' · ' + pickOf(l).name : ''), projLine: { pid: pr.id, lid: l.id } };
    UI.go('amount');
  };
  var amount0 = S.amount;
  S.amount = function () {
    var h = amount0.apply(this, arguments), pl = UI.D && UI.D.projLine; if (!pl) return h;
    var pr = proj(pl.pid), l = pr && lineOf(pr, pl.lid); if (!l) return h;
    return h.replace('</h1></div>', '</h1></div><div style="text-align:center;color:rgba(255,255,255,.92);font-size:14px;margin:6px 16px 0">مشروع «' + esc(pr.name) + '» · البند «' + esc(l.name) + '»' + (expOf(l) ? ' · ' + (pickOf(l) && pickOf(l).price > 0 ? 'سعر المختار ' : 'التقدير ') + f2(expOf(l)) : '') + '</div>');
  };
  /* يُستدعى من حفظ المصروف: يربط البند بالعملية المحفوظة */
  UI.projAfterSave = function (opId) {
    var pl = UI.D && UI.D.projLine; if (!pl) return false;
    var pr = proj(pl.pid), l = pr && lineOf(pr, pl.lid); if (!l) return false;
    l.opId = opId; if (pr.state === 'planning') pr.state = 'doing'; return true;
  };

  /* ---------- الحصالة ---------- */
  UI.extra.projJar = function (t) {
    var pr = proj(t.dataset.pid); if (!pr) return; var tot = totals(pr).est; if (!(tot > 0)) return;
    UI.D = { jn: 1, jmode: 'months', jmonths: '12', jname: pr.name, jtarget: String(tot), projLink: pr.id };
    UI.go('jarNew');
  };
  /* يُستدعى بعد إنشاء حصالة من شاشة المشروع: يربطها ويعود إليه */
  UI.projJarDone = function (jar) {
    var pid = UI.D && UI.D.projLink, pr = pid && proj(pid); if (!pr) return false;
    pr.jarId = jar.id; jar.kind = 'project';
    UI.save({ files: 1, jars: 1 }).then(function () { UI.toast('أُنشئت الحصالة وربطت بالمشروع'); openProject(pr.id); });
    return true;
  };
  UI.extra.projJarLink = function (t) {
    var pr = proj(t.dataset.pid), id = UI.D.pjjar; if (!pr) return; if (!id) return UI.toast('اختر الحصالة أولاً');
    var jj = E.byId(UI.st.jars, id); if (jj) jj.kind = 'project';
    pr.jarId = id; delete UI.D.pjjar; UI.save({ files: 1, jars: 1 }).then(function () { UI.toast('رُبطت الحصالة'); UI.render(); });
  };
  UI.extra.projJarUnlink = function (t) {
    var pr = proj(t.dataset.pid); if (!pr) return;
    if (!confirm('فك ربط الحصالة بالمشروع؟ الحصالة نفسها تبقى كما هي.')) return;
    pr.jarId = ''; saveFiles().then(function () { UI.render(); });
  };
  UI.extra.projJarSync = function (t) {
    var pr = proj(t.dataset.pid), j = liveJar(pr); if (!pr || !j) return;
    var tot = totals(pr).projected; if (!(tot > 0)) return fail(['لا تقدير لتطابقه.']);
    var i = E.jarInfo(UI.st, j.id);
    var msg = 'تغيير هدف الحصالة «' + j.name + '» من ' + f2(j.target) + ' إلى ' + f2(tot) + '؟';
    if (j.installment > 0) { var left = tot - i.contributed; msg += left > 0 ? '\nبالقسط الحالي ' + f2(j.installment) + ' يكتمل التجميع بعد ' + ar(Math.ceil(left / j.installment)) + ' أشهر.' : '\nالمجمَّع يكفي، فتتوقف الأقساط.'; }
    if (!confirm(msg)) return;
    j.target = tot; if (j.state === 'complete' && E.jarInfo(UI.st, j.id).remaining > 0) j.state = 'collecting';
    UI.save({ jars: 1 }).then(function () { UI.toast('عُدّل الهدف'); UI.render(); });
  };

  /* ---------- حالة المشروع وإغلاق الحصالة ---------- */
  function setState(pr, ns, after) {
    if (ns === pr.state) return saveFiles().then(after);
    var j = liveJar(pr);
    if ((ns === 'done' || ns === 'cancelled') && j) {
      var t = totals(pr), avail = E.jarInfo(UI.st, j.id).balance;
      var msg = (ns === 'done' ? 'إكمال' : 'إلغاء') + ' المشروع «' + pr.name + '» يغلق حصالته «' + j.name + '». ' + (avail > 0 ? 'يرجع المتاح ' + f2(avail) + ' إلى الاحتياط بتحويل معلّق.' : 'لا متاح لإرجاعه.') + (ns === 'done' && t.bought < t.n ? '\nتنبيه: ' + ar(t.n - t.bought) + ' بنود لم تُشتر بعد.' : '') + '\nمتابعة؟';
      if (!confirm(msg)) return;
      if (ns === 'done') E.jarFinish(UI.st, j.id); else E.jarCancel(UI.st, j.id);
      pr.state = ns; return UI.save({ files: 1, jars: 1, transfers: 1 }).then(after);
    }
    pr.state = ns; return saveFiles().then(after);
  }
  UI.extra.projState = function (t) { var pr = proj(t.dataset.pid); if (!pr || !STATES[t.dataset.v]) return; setState(pr, t.dataset.v, function () { UI.render(); }); };

  /* ---------- شراء بند: حصة الحصالة ---------- */
  UI.projPrepare = function (input) {
    var pl = UI.D && UI.D.projLine; if (!pl) return true;
    var pr = proj(pl.pid), j = liveJar(pr); if (!j) return true;
    var ji = E.jarInfo(UI.st, j.id), amt = UI.pf(UI.D.amountStr) || 0, raw = (UI.D.pjuse == null ? '' : String(UI.D.pjuse)).trim();
    var use = raw === '' ? Math.min(ji.balance, amt) : UI.pf(raw);
    if (isNaN(use) || use < 0) { fail(['حصة الحصالة غير صالحة.']); return false; }
    input.pjarId = j.id; if (raw !== '') input.jarUse = use;
    if (use <= ji.balance + 0.004 && use <= amt + 0.004) {
      var short = R2(amt - use);
      if (short > 0.004) {
        var ra = E.riyal(E.potAvailable(UI.st, 'reserve'));
        if (short > ra + 0.004) { fail(['الاحتياط لا يغطي الفرق ' + f2(short) + ' (المتاح فيه ' + f2(ra) + '). قلّل المبلغ أو ارفع حصة الحصالة.']); return false; }
      }
      if (short > 0.004 && !confirm('سيُدفع ' + f2(use) + ' من الحصالة (المتاح ' + f2(ji.balance) + ') و ' + f2(short) + ' من الاحتياط. متابعة؟')) return false;
    }
    return true;
  };
  /* الحفظ السريع يتخطى شاشة التفاصيل: في شراء المشروع بحصالة نمرّ على شاشة «حصة الحصالة» */
  UI.projNeedsEntry = function () { var pl = UI.D && UI.D.projLine, pr = pl && proj(pl.pid); return !!(pr && liveJar(pr)); };
  var entryBig0 = S.entryLines;
  S.entryLines = function () {
    var h = entryBig0.apply(this, arguments), pl = UI.D && UI.D.projLine; if (!pl) return h;
    var pr = proj(pl.pid), j = liveJar(pr); if (!j) return h;
    var ji = E.jarInfo(UI.st, j.id);
    var blk = UI.rowText('حصة الحصالة', 'pjuse', UI.D.pjuse, 'الافتراضي: تلقائي') + '<div style="font-size:13px;color:rgba(255,255,255,.85);margin:4px 0">المتاح في الحصالة ' + f2(ji.balance) + ' · ما زاد عن حصتها يُدفع من الاحتياط · اكتب 0 ليُدفع كله من الاحتياط</div>';
    return h.replace('<!--extras-->', blk + '<!--extras-->');
  };

  /* بطاقة الحصالة في «حصالاتي» */
  /* بطاقة الحصالة الموحّدة (عادية أو مشروع) */
  UI.jarCardUI = function (i) {
    var j = i.jar, isP = j.kind === 'project', pr = isP ? UI.projectOfJar(j.id) : null, k = 'j' + j.id;
    var tag = isP ? 'حصالة مشروع' : i.complete ? 'مكتملة' : 'تجميع', cls = isP ? 'p' : i.complete ? 'c' : 'n';
    var cur = isP ? i.contributed : i.balance, big = isP ? i.balance : i.balance;
    var sub = isP ? 'المجمَّع ' + f0(i.contributed) + ' من ' + f0(j.target) : f0(i.balance) + ' من ' + f0(j.target);
    var right = isP ? (i.drawn > 0 ? 'مسحوب ' + f0(i.drawn) : i.complete ? 'اكتمل التجميع' : 'قسط ' + f0(i.installment)) : i.complete ? 'الأقساط متوقفة' : 'قسط ' + f0(i.installment) + ' · ' + ar(i.months) + ' أشهر';
    var main = isP ? (pr ? '<button class="mini" data-go="project" ' + pj({ id: pr.id }) + '>المشروع</button>' : '') : i.complete ? '<button class="mini" data-act="jarBuy" data-id="' + j.id + '">اشترِ</button>' : '<button class="mini" data-go="jarDeposit" data-p=\'{"id":"' + j.id + '"}\'>إيداع إضافي</button>';
    var sec = (isP ? '<button class="mini sec" data-go="jarDeposit" data-p=\'{"id":"' + j.id + '"}\'>إيداع إضافي</button>' : '') + '<button class="mini sec" data-go="jarEdit" ' + pj({ id: j.id }) + '>تفاصيل وتعديل</button><button class="mini sec" data-act="jarCancel" data-id="' + j.id + '">إلغاء الحصالة</button>';
    return '<div class="jc ' + cls + '"><div class="jc-h"><b>' + esc(j.name) + '</b><span class="jc-t">' + tag + '</span></div>' +
      '<div class="jc-n">' + f0(big) + '<small>' + (isP ? ' متاح' : ' رصيد') + '</small></div>' + prog(cur, j.target) +
      '<div class="jc-s"><span>' + sub + '</span><span>' + right + '</span></div>' +
      '<div class="jc-a">' + main + more(k) + '</div>' + (opened(k) ? '<div class="pjl-x">' + sec + '</div>' : '') + '</div>';
  };
  UI.projJarCard = UI.jarCardUI;
})();
