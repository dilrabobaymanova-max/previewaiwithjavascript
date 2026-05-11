const express = require('express');
const router = express.Router();
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { v4: uuidv4 } = require('uuid');
const { loadJson, saveJson, generateUniqueCode, addNotification } = require('../helpers');
const upload = multer({ storage: multer.memoryStorage() });

router.post('/customer/place_order', (req, res) => {
  if (!req.session || req.session.user_type !== 'user') return res.json({ success: false, message: 'Unauthorized' });
  const { items, full_name, phone } = req.body;
  if (!items || !items.length || !full_name || !phone) return res.json({ success: false, message: "Barcha maydonlarni to'ldiring" });
  const fd = loadJson('furniture_data.json', {});
  const orders = loadJson('orders.json', {});
  const sellers = {}; loadJson('sellers.json', []).forEach(s => sellers[s.login] = s);
  const placed = [];
  for (const itemId of items) {
    if (fd[itemId] && fd[itemId].status === 'available') {
      const f = fd[itemId];
      const oid = uuidv4(), uc = generateUniqueCode(), cb = f.price * 0.01;
      const si = sellers[f.seller] || {};
      const order = {
        order_id: oid, unique_code: uc, furniture_id: itemId, furniture_name: f.name,
        price: f.price, buyer_username: req.session.username, buyer_name: full_name.trim(),
        buyer_phone: phone.trim(), seller_login: f.seller, shop_name: si.shop_name || "Do'kon",
        cashback_amount: cb, status: 'pending',
        date: new Date().toISOString().replace('T',' ').slice(0,19),
        receipt_path: '', receipt_approved: false, buyer_contact_info: '', cashback_paid: false
      };
      orders[oid] = order; placed.push(order);
      addNotification(f.seller, `🛍️ Yangi buyurtma! ${f.name} - Mijoz: ${full_name.trim()} (${phone.trim()})`, 'new_order');
      addNotification('shaxzod', `🛍️ Yangi buyurtma #${uc}: ${f.name} (${si.shop_name||''}) - ${full_name.trim()}`, 'new_order');
    }
  }
  if (placed.length) { saveJson('furniture_data.json', fd); saveJson('orders.json', orders); return res.json({ success: true, orders: placed }); }
  res.json({ success: false, message: 'Tanlangan mebellar allaqachon sotilgan' });
});

router.get('/customer/my_orders', (req, res) => {
  if (!req.session || !req.session.username) return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const my = Object.entries(orders).filter(([,v]) => v.buyer_username === req.session.username).map(([k,v]) => ({ order_id: k, ...v }));
  my.sort((a,b) => (b.date||'').localeCompare(a.date||''));
  res.json({ success: true, orders: my });
});

router.post('/customer/upload_receipt', upload.single('receipt'), async (req, res) => {
  if (!req.session || req.session.user_type !== 'user') return res.json({ success: false });
  const orderId = req.body.order_id;
  if (!orderId || !req.file) return res.json({ success: false, message: "Ma'lumot yetishmayapti" });
  const orders = loadJson('orders.json', {});
  if (orders[orderId] && orders[orderId].buyer_username === req.session.username) {
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: `previewai/receipts/receipt_${uuidv4().replace(/-/g,'')}` },
        (err, result) => err ? reject(err) : resolve(result)
      );
      stream.end(req.file.buffer);
    });
    orders[orderId].receipt_path = uploaded.secure_url;
    saveJson('orders.json', orders);
    addNotification('shaxzod', `📄 Chek yuklandi: ${orders[orderId].furniture_name} - ${orders[orderId].buyer_name}`, 'receipt');
    return res.json({ success: true, message: 'Chek yuklandi! Tez orada tekshiriladi.' });
  }
  res.json({ success: false, message: "Buyurtma topilmadi" });
});

router.post('/customer/submit_contact', (req, res) => {
  if (!req.session || req.session.user_type !== 'user') return res.json({ success: false });
  const orders = loadJson('orders.json', {});
  const { order_id, contact_info } = req.body;
  if (orders[order_id] && orders[order_id].buyer_username === req.session.username) {
    orders[order_id].buyer_contact_info = contact_info;
    saveJson('orders.json', orders);
    addNotification('shaxzod', `💳 Cashback uchun aloqa: ${contact_info} (${orders[order_id].unique_code}) - ${orders[order_id].buyer_name}`, 'cashback');
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.get('/notifications', (req, res) => {
  if (!req.session || !req.session.username) return res.json({ success: false });
  const notifs = loadJson('notifications.json', { notifications: [] });
  const userNotifs = notifs.notifications.filter(n => n.username === req.session.username);
  res.json({ success: true, notifications: userNotifs });
});

router.post('/notifications/mark_read', (req, res) => {
  const notifs = loadJson('notifications.json', { notifications: [] });
  notifs.notifications.forEach(n => { if (n.id === req.body.id) n.read = true; });
  saveJson('notifications.json', notifs);
  res.json({ success: true });
});

router.post('/contact_request', (req, res) => {
  const { shop_name, owner_name, phone } = req.body;
  if (!shop_name?.trim() || !owner_name?.trim() || !phone?.trim()) return res.json({ success: false, message: "Barcha maydonlarni to'ldiring" });
  addNotification('shaxzod', `🤝 Yangi hamkorlik so'rovi!\nDo'kon nomi: ${shop_name.trim()}\nRahbar (FISH): ${owner_name.trim()}\nTelefon: ${phone.trim()}`, 'partnership');
  res.json({ success: true, message: "So'rovingiz yuborildi! Tez orada siz bilan bog'lanamiz." });
});

module.exports = router;
