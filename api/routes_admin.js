const express = require('express');
const router = express.Router();
const { loadJson, saveJson, addNotification } = require('../helpers');

router.post('/admin/add_seller', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false, message: "Huquq yo'q" });
  const { login, password, shop_name, shop_phone, contact_phone, address } = req.body;
  if (!login || !login.trim()) return res.json({ success: false, message: 'Login kiritilmadi' });
  const users = loadJson('users.json', {});
  if (users[login.trim()]) return res.json({ success: false, message: 'Bunday login mavjud' });
  let sellers = loadJson('sellers.json', []);
  if (!Array.isArray(sellers)) sellers = [];
  users[login.trim()] = { password, user_type: 'seller', address: address || '' };
  sellers.push({ login: login.trim(), shop_name, shop_phone: shop_phone||'', contact_phone: contact_phone||'' });
  saveJson('users.json', users); saveJson('sellers.json', sellers);
  res.json({ success: true, message: "Sotuvchi qo'shildi" });
});

router.get('/admin/get_sellers', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const sellers = loadJson('sellers.json', []);
  const fd = loadJson('furniture_data.json', {});
  const od = loadJson('orders.json', {});
  const result = sellers.map(s => {
    const fc = Object.values(fd).filter(f => f.seller === s.login).length;
    const so = Object.values(od).filter(o => o.seller_login === s.login);
    return { ...s, furniture_count: fc, order_count: so.length, sold_count: so.filter(o => o.status === 'sold').length };
  });
  res.json({ success: true, sellers: result });
});

router.delete('/admin/delete_seller/:login', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const users = loadJson('users.json', {});
  if (users[req.params.login] && users[req.params.login].user_type === 'seller') { delete users[req.params.login]; saveJson('users.json', users); }
  let sellers = loadJson('sellers.json', []);
  sellers = sellers.filter(s => s.login !== req.params.login);
  saveJson('sellers.json', sellers);
  res.json({ success: true });
});

router.get('/admin/all_orders', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const sellers = {}; loadJson('sellers.json', []).forEach(s => sellers[s.login] = s.shop_name);
  const result = Object.entries(orders).map(([oid, o]) => ({ ...o, order_id: oid, shop_name: sellers[o.seller_login] || "Noma'lum" }));
  result.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  res.json({ success: true, orders: result });
});

router.post('/admin/approve_receipt', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const oid = req.body.order_id;
  if (orders[oid] && orders[oid].receipt_path) {
    orders[oid].receipt_approved = true; saveJson('orders.json', orders);
    addNotification(orders[oid].buyer_username, `${orders[oid].furniture_name} uchun chekingiz tasdiqlandi! Cashback olish uchun telefon yoki Telegram raqamingizni yuboring.`, 'success');
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.post('/admin/mark_cashback_paid', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const oid = req.body.order_id;
  if (orders[oid]) {
    orders[oid].cashback_paid = true; saveJson('orders.json', orders);
    addNotification(orders[oid].buyer_username, `Cashback (${Math.floor(orders[oid].cashback_amount||0).toLocaleString()} so'm) hisobingizga o'tkazildi!`, 'success');
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.get('/admin/monthly_stats', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const cm = new Date().toISOString().slice(0,7);
  const mo = Object.fromEntries(Object.entries(orders).filter(([,v]) => (v.date||'').startsWith(cm)));
  const tr = Object.values(orders).filter(v => v.status === 'sold').reduce((s,v) => s + v.price, 0);
  const tc = tr * 0.05;
  const tcb = Object.values(orders).filter(v => v.cashback_paid).reduce((s,v) => s + (v.cashback_amount||0), 0);
  const mr = Object.values(mo).filter(v => v.status === 'sold').reduce((s,v) => s + v.price, 0);
  const mc = mr * 0.05;
  const mcb = Object.values(mo).filter(v => v.cashback_paid).reduce((s,v) => s + (v.cashback_amount||0), 0);
  res.json({ success: true, total_sold: Object.values(orders).filter(v => v.status === 'sold').length, total_revenue: tr, total_commission: tc, total_profit: tc - tcb, month_sold: Object.values(mo).filter(v => v.status === 'sold').length, month_revenue: mr, month_commission: mc, month_cashback: mcb, month_profit: mc - mcb });
});

module.exports = router;
