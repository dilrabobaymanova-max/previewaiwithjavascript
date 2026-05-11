const express = require('express');
const router = express.Router();
const { loadJson, saveJson, addNotification } = require('../helpers');

router.get('/seller/stats', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const seller = req.session.username;
  const orders = loadJson('orders.json', {});
  const my = Object.fromEntries(Object.entries(orders).filter(([,v]) => v.seller_login === seller));
  const tr = Object.values(my).filter(v => v.status === 'sold').reduce((s,v) => s + v.price, 0);
  const cm = new Date().toISOString().slice(0,7);
  const mo = Object.fromEntries(Object.entries(my).filter(([,v]) => (v.date||'').startsWith(cm)));
  const sellers = loadJson('sellers.json', []);
  const sn = (sellers.find(s => s.login === seller) || {}).shop_name || "Do'kon";
  res.json({ success: true, shop_name: sn, total_orders: Object.keys(my).length, total_sold: Object.values(my).filter(v => v.status === 'sold').length, total_revenue: tr, commission_due: tr * 0.05, month_sold: Object.values(mo).filter(v => v.status === 'sold').length, month_commission: Object.values(mo).filter(v => v.status === 'sold').reduce((s,v) => s + v.price, 0) * 0.05 });
});

router.get('/seller/orders', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const my = Object.entries(orders).filter(([,v]) => v.seller_login === req.session.username).map(([k,v]) => ({ order_id: k, ...v }));
  my.sort((a,b) => (b.date||'').localeCompare(a.date||''));
  res.json({ success: true, orders: my });
});

router.post('/seller/update_order_status', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const { order_id, status } = req.body;
  if (orders[order_id] && orders[order_id].seller_login === req.session.username) {
    orders[order_id].status = status; saveJson('orders.json', orders);
    const buyer = orders[order_id].buyer_username, fname = orders[order_id].furniture_name;
    if (status === 'contacted') addNotification(buyer, `Sotuvchi siz bilan bog'landi: ${fname}. Tez orada kelishib oling!`, 'info');
    else if (status === 'sold') addNotification(buyer, `Xaridingiz tasdiqlandi! '${fname}' - Chekni yuklang va 1% cashback oling!`, 'success');
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.post('/seller/delete_order', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  if (orders[req.body.order_id] && orders[req.body.order_id].seller_login === req.session.username) {
    delete orders[req.body.order_id]; saveJson('orders.json', orders);
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.post('/seller/verify_code', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const code = (req.body.code || '').trim().toUpperCase();
  const orders = loadJson('orders.json', {});
  for (const [oid, o] of Object.entries(orders)) {
    if (o.unique_code === code) return res.json({ success: true, order: { order_id: oid, ...o } });
  }
  res.json({ success: false, message: 'Kod topilmadi' });
});

module.exports = router;
