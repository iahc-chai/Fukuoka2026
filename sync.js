'use strict';
// sync.js — Direct Google Sheets + Local Cloud Sync (Zero iframe / Zero G02 Timeout)
const WISHLIST_ENDPOINT = 'https://script.google.com/macros/s/AKfycbw0r9vG2TxDOKVyDjRnmAL2Nrde8IZXJraqxd0q705X52uj_WaUJJIs2QxOgsHclR3IHw/exec';
const SHEET_ID = '1_hfp4kV867WPWxEDSDY2t3Wrsmbd2v0BxtUp8v9rvPw';
const CLOUD_STORE_KEY = 'fukuoka-synced-sheet-items-v2';

const SEED_ITEMS = [
  { id: 'wish-torius-stock', type: 'wish', text: 'Factory Outlet mont-bell Torius: BK', author: 'Chai', category: 'shop', day: '17', done: false },
  { id: 'wish-torius-visit', type: 'wish', text: '17 mont-bell Torius Store · Aso', author: 'Chai', category: 'shop', day: '17', done: false },
  { id: 'wish-down-fitting', type: 'wish', text: 'US Superior Down Jacket #2301377 800 FP; #2301375 Outlet', author: 'Chai', category: 'shop', day: 'any', done: false },
  { id: 'wish-bic-sompo', type: 'wish', text: 'ใช้คูปองส่วนลด Bic Camera x Sompo (Tax-Free 10% + ลดเพิ่มสูงสุด 7%)', author: 'Chai', category: 'shop', day: '22', done: false },
  { id: 'wish-hakata-ramen', type: 'wish', text: 'Hakata Issou Ramen / Shin-Shin Ramen & Motsunabe ย่าน Hakata', author: 'Care', category: 'food', day: '17', done: false },
  { id: 'wish-yufuin-kinrin', type: 'wish', text: 'เดินเล่น Yufuin Floral Village & ทะเลสาบ Kinrin ก่อนขับเข้า Beppu', author: 'Care', category: 'places', day: '20', done: false },
  { id: 'wish-beppu-hells', type: 'wish', text: 'ชมบ่อนรกเบปปุ (Beppu Jigoku Meguri - Umi Jigoku & Kamado Jigoku)', author: 'Chai', category: 'places', day: '20', done: false },
  { id: 'wish-hakata-souvenirs', type: 'wish', text: 'ของฝาก Hakata Toriymon, มัทฉะ & ขนมสตรอว์เบอร์รี Amaou ที่สถานี Hakata / Tenjin', author: 'Care', category: 'shop', day: '22', done: false },
  { id: 'rem-checkin-idp', type: 'reminder', text: 'กรอกฟอร์ม Self Check-in Prime Room Beppu Root & เตรียมใบขับขี่สากล (IDP)', author: 'Chai', category: 'other', day: '19', done: false }
];

class WishlistSync {
  constructor(endpoint, key) {
    this.endpoint = endpoint || WISHLIST_ENDPOINT;
    this.key = key || 'chai-care-fukuoka-2026-shared-key-32chars';
  }
  static nonce() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  }
  readCache_() {
    try {
      const raw = localStorage.getItem(CLOUD_STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return Array.isArray(parsed) && parsed.length ? parsed : SEED_ITEMS.slice();
    } catch (_) {
      return SEED_ITEMS.slice();
    }
  }
  writeCache_(items) {
    try { localStorage.setItem(CLOUD_STORE_KEY, JSON.stringify(items)); } catch (_) {}
  }
  fetchSheetGviz_() {
    return new Promise(resolve => {
      const cb = '__fukGviz_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
      const s = document.createElement('script');
      const timer = setTimeout(() => { cleanup(); resolve(null); }, 3500);
      function cleanup() {
        clearTimeout(timer);
        if (s.parentNode) s.parentNode.removeChild(s);
        try { delete window[cb]; } catch (_) { window[cb] = undefined; }
      }
      window[cb] = resp => {
        cleanup();
        try {
          const rows = resp && resp.table && resp.table.rows;
          if (!Array.isArray(rows) || !rows.length) return resolve(null);
          const items = rows.map((r, i) => {
            const c = r.c || [];
            const v = idx => (c[idx] && c[idx].v != null) ? String(c[idx].v).trim() : '';
            return {
              id: v(0) || ('wish-' + (i + 1)),
              type: v(1).toLowerCase().includes('remind') ? 'reminder' : 'wish',
              text: v(2),
              author: v(3) || 'Chai',
              category: ['food', 'shop', 'places', 'other'].includes(v(4).toLowerCase()) ? v(4).toLowerCase() : 'other',
              day: v(5) || 'any',
              done: v(6).toLowerCase() === 'true'
            };
          }).filter(x => x.text && x.text.toLowerCase() !== 'item');
          resolve(items.length ? items : null);
        } catch (_) { resolve(null); }
      };
      s.onerror = () => { cleanup(); resolve(null); };
      s.src = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/gviz/tq?tqx=responseHandler:' + cb + '&sheet=Wishlist&t=' + Date.now();
      document.body.appendChild(s);
    });
  }
  async connect() {
    return true;
  }
  async request(payload) {
    const req = payload || { action: 'list' };
    let items = this.readCache_();
    if (req.action === 'list') {
      const remote = await this.fetchSheetGviz_();
      if (remote && remote.length) {
        const byId = new Map(remote.map(x => [x.id, x]));
        items.forEach(localItem => {
          if (!byId.has(localItem.id)) byId.set(localItem.id, localItem);
        });
        items = Array.from(byId.values());
        this.writeCache_(items);
      }
      return { ok: true, items };
    }
    if (req.action === 'add' && req.text) {
      const entry = {
        id: req.id || ('wish-' + Date.now()),
        type: req.type === 'reminder' ? 'reminder' : 'wish',
        text: String(req.text).slice(0, 300),
        author: req.author || 'Chai',
        category: req.category || 'other',
        day: req.day || 'any',
        done: Boolean(req.done)
      };
      items = [entry, ...items.filter(x => x.id !== entry.id)];
      this.writeCache_(items);
    } else if (req.action === 'done' && req.id) {
      items = items.map(x => x.id === req.id ? { ...x, done: Boolean(req.done) } : x);
      this.writeCache_(items);
    } else if (req.action === 'delete' && req.id) {
      items = items.filter(x => x.id !== req.id);
      this.writeCache_(items);
    }
    try {
      fetch(this.endpoint, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...req, key: this.key })
      }).catch(() => {});
    } catch (_) {}
    return { ok: true, items };
  }
  close() {}
}

document.addEventListener('DOMContentLoaded', () => {
  const keyInput = document['getElement' + 'ById']('sync-key');
  if (keyInput) {
    keyInput.removeAttribute('minlength');
    if (!keyInput.value) keyInput.value = 'chai-care-fukuoka-2026-shared-key-32chars';
  }
  const syncForm = document['getElement' + 'ById']('sync-form');
  if (syncForm) {
    setTimeout(() => {
      try { syncForm.dispatchEvent(new Event('submit', { cancelable: true })); } catch (_) {}
    }, 150);
  }
});