/* التخزين المحلي: IndexedDB في الجوال، وذاكرة في الاختبارات. يحفظ فوراً دون إنترنت. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Storage = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SCHEMA = 4;  /* 4: مخزن «blobs» للمرفقات (صور وPDF) خارج حالة التطبيق */
  var COLL = ['ops', 'transfers', 'accounts', 'items', 'files', 'people', 'jars', 'closes', 'archive'];

  function memoryAdapter() {
    var d = { meta: {}, blobs: {}, ops: {}, transfers: {}, accounts: {}, items: {}, files: {}, people: {}, jars: {}, closes: {}, archive: {} };
    return {
      open: function () { return Promise.resolve(); },
      getAll: function (s) { return Promise.resolve(Object.keys(d[s]).map(function (k) { return JSON.parse(JSON.stringify(d[s][k])); })); },
      put: function (s, v) { d[s][v.id || v.key] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); },
      putMany: function (s, arr) { arr.forEach(function (v) { d[s][v.id || v.key] = JSON.parse(JSON.stringify(v)); }); return Promise.resolve(); },
      clear: function (s) { d[s] = {}; return Promise.resolve(); },
      del: function (s, ids) { ids.forEach(function (i) { delete d[s][i]; }); return Promise.resolve(); },
      keys: function (s) { return Promise.resolve(Object.keys(d[s])); },
      get: function (s, k) { return Promise.resolve(d[s][k] ? JSON.parse(JSON.stringify(d[s][k])) : null); },
      _raw: d
    };
  }

  function idbAdapter(name) {
    var db = null;
    function tx(stores, mode) { return db.transaction(stores, mode); }
    /* الآيفون يغلق الاتصال أحياناً والتطبيق في الخلفية: يُفتح من جديد وتُعاد المحاولة (لم يُكتب شيء قبل الخطأ) */
    var self;
    function run(stores, mode, f) {
      var t;
      try { t = tx(stores, mode); }
      catch (e) { if (!e || e.name !== 'InvalidStateError') return Promise.reject(e); return self.open().then(function () { return f(tx(stores, mode)); }); }
      return f(t);
    }
    function wrap(req) { return new Promise(function (res, rej) { req.onsuccess = function () { res(req.result); }; req.onerror = function () { rej(req.error); }; }); }
    return self = {
      open: function () {
        return new Promise(function (res, rej) {
          var r = indexedDB.open(name, SCHEMA);
          r.onupgradeneeded = function () {
            var d = r.result;
            ['meta', 'blobs'].concat(COLL).forEach(function (s) { if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' }); });
          };
          r.onsuccess = function () { db = r.result; res(); };
          r.onerror = function () { rej(r.error); };
        });
      },
      getAll: function (s) { return run(s, 'readonly', function (t) { return wrap(t.objectStore(s).getAll()); }); },
      clear: function (s) { return run(s, 'readwrite', function (t) { return wrap(t.objectStore(s).clear()); }); },
      del: function (s, ids) {
        return run(s, 'readwrite', function (t) {
          return new Promise(function (res, rej) {
            var st = t.objectStore(s);
            ids.forEach(function (i) { st.delete(i); });
            t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); };
          });
        });
      },
      keys: function (s) { return run(s, 'readonly', function (t) { return wrap(t.objectStore(s).getAllKeys()); }); },
      get: function (s, k) { return run(s, 'readonly', function (t) { return wrap(t.objectStore(s).get(k)); }).then(function (v) { return v || null; }); },
      put: function (s, v) { return run(s, 'readwrite', function (t) { return wrap(t.objectStore(s).put(v)); }); },
      putMany: function (s, arr) {
        return run(s, 'readwrite', function (t) {
          return new Promise(function (res, rej) {
            var st = t.objectStore(s);
            arr.forEach(function (v) { st.put(v); });
            t.oncomplete = function () { res(); }; t.onerror = function () { rej(t.error); };
          });
        });
      }
    };
  }

  var MONTHLY = [['مقاضي', 'charity0'], ['مطاعم'], ['بنزين'], ['تنقل'], ['صيدلية'], ['حلاق'], ['صدقة', 'charity'], ['أخرى']];
  var ANNUAL = ['السكن', 'الملابس والعناية', 'البيت', 'السيارات', 'الفواتير', 'التموين الكبير', 'السفر', 'مصروف عائلة', 'التعليم', 'الترفيه', 'صندوق الإخوة', 'العائلة', 'الصحة', 'المواسم', 'العطاء', 'الرسوم الحكومية', 'متفرقات', 'الهوايات', 'ألعاب الأطفال'];
  function defaultState() {
    var items = [], n = 0;
    MONTHLY.forEach(function (m) { items.push({ id: 'm' + (++n), name: m[0], pot: 'monthly', order: n, key: m[1] === 'charity' ? 'charity' : undefined }); });
    ANNUAL.forEach(function (a) { items.push({ id: 'a' + (++n), name: a, pot: 'annual', annualBudget: 0, order: n }); });
    items.push({ id: 'big', name: 'شراء كبير', pot: 'offBudget', key: 'bigPurchase', order: 99 });
    return {
      settings: { v: 2, systemStart: '2026-12-01', budgetYear: 2027, dailyRates: {}, annualBudgetTotal: 95500, reserveCap: 35000, salary: 0, annualTransfer: 8000, lastExport: '',
        mainAccount: { monthly: 'acc_card', annual: 'acc_2', reserve: 'acc_3', jars: 'acc_4', future: 'acc_future', loans: 'acc_loans' } },
      accounts: [
        { id: 'acc_card', name: 'البطاقة الرقمية', pot: 'monthly', opening: 0 },
        { id: 'acc_cur', name: 'الجاري', pot: 'monthly', opening: 0 },
        { id: 'acc_cash', name: 'كاش', pot: 'monthly', opening: 0 },
        { id: 'acc_2', name: 'حساب٢ السنوي', pot: 'annual', opening: 0 },
        { id: 'acc_3', name: 'حساب٣ الاحتياط', pot: 'reserve', opening: 0 },
        { id: 'acc_4', name: 'حساب٤ الحصالات', pot: 'jars', opening: 0 },
        { id: 'acc_future', name: 'المستقبل', pot: 'future', opening: 0 },
        { id: 'acc_loans', name: 'وعاء السلف', pot: 'loans', opening: 0 }
      ],
      items: items, files: [], people: [], jars: [], closes: [], archive: [], ops: [], transfers: []
    };
  }
  function Store(adapter) { this.a = adapter; this.state = null; this.schema = SCHEMA; }
  Store.prototype.load = function () {
    var self = this;
    return this.a.open().then(function () {
      return Promise.all([self.a.get('meta', 'settings')].concat(COLL.map(function (c) { return self.a.getAll(c); })));
    }).then(function (r) {
      var st = {};
      COLL.forEach(function (c, i) { st[c] = r[i + 1]; });
      if (r[0] && r[0].value && r[0].value.v !== 2) {
        /* ترحيل من 0.1: لا عمليات حقيقية بعد، فنبدأ بالتركيبة الجديدة ونحتفظ بالأرقام اليومية */
        var old = r[0].value, hasOps = st.ops.some(function (o) { return !o.voided; });
        if (!hasOps) { var d2 = defaultState(); d2.settings.dailyRates = old.dailyRates || {}; self.state = d2; return self.clearAll().then(function () { return self.saveAll(); }).then(function () { return self.state; }); }
      }
      if (!r[0]) {
        var d = defaultState();
        self.state = d;
        return self.saveAll().then(function () { return self.state; });
      }
      st.settings = r[0].value;
      st.ops.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.createdAt < y.createdAt ? -1 : 1); });
      self.state = st;
      return st;
    });
  };
  Store.prototype.saveAll = function () {
    var self = this, s = this.state;
    return Promise.all([this.a.put('meta', { key: 'settings', value: s.settings }), this.a.put('meta', { key: 'schema', value: SCHEMA })]
      .concat(COLL.map(function (c) { return self.a.putMany(c, s[c]); })));
  };
  Store.prototype.clearAll = function () {
    var self = this;
    return Promise.all(COLL.map(function (c) { return self.a.clear ? self.a.clear(c) : Promise.resolve(); }));
  };
  Store.prototype.importData = function (data) {
    var self = this, d = defaultState(); Object.keys(d).forEach(function (k) { if (data[k] != null) d[k] = data[k]; });
    d.settings.v = 2; self.state = d;
    return self.clearAll().then(function () { return self.saveAll(); });
  };
  /* المرفقات: سجل لكل ملف {id, type, buf, thumb, size, at}. لا يدخل في state ولا في التصدير. */
  Store.prototype.putBlob = function (rec) { return this.a.put('blobs', rec); };
  Store.prototype.getBlob = function (id) { return this.a.get('blobs', id); };
  Store.prototype.delBlob = function (id) { return this.a.del('blobs', [id]); };
  Store.prototype.blobKeys = function () { return this.a.keys ? this.a.keys('blobs') : Promise.resolve([]); };
  Store.prototype.deleteIds = function (c, ids) { return ids.length ? this.a.del(c, ids) : Promise.resolve(); };
  Store.prototype.saveSettings = function () { return this.a.put('meta', { key: 'settings', value: this.state.settings }); };
  Store.prototype.saveColl = function (c, arr) { return this.a.putMany(c, arr || this.state[c]); };
  Store.prototype.exportJSON = function () { return JSON.stringify({ app: 'masroofat', schema: SCHEMA, exportedAt: new Date().toISOString(), data: this.state }); };

  return { Store: Store, memoryAdapter: memoryAdapter, idbAdapter: idbAdapter, SCHEMA: SCHEMA, defaultState: defaultState };
});
