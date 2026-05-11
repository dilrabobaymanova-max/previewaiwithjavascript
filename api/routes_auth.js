const express = require('express');
const router = express.Router();
const { loadJson, saveJson } = require('../helpers');

router.get('/check_session', (req, res) => {
  if (req.session && req.session.username) return res.json({ username: req.session.username, user_type: req.session.user_type });
  res.status(401).json({ error: 'No session' });
});

router.post('/register', (req, res) => {
  const { username, password, full_name, phone, address } = req.body;
  if (!username || !password) return res.json({ success: false, message: 'Username va parol kiritilmadi' });
  const users = loadJson('users.json', {});
  if (users[username.trim()]) return res.json({ success: false, message: 'Bu username band' });
  users[username.trim()] = { password: password.trim(), user_type: 'user', full_name: full_name||'', phone: phone||'', address: address||'' };
  saveJson('users.json', users);
  res.json({ success: true, message: "Ro'yxatdan o'tdingiz" });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const users = loadJson('users.json', {});
  if (users[username] && users[username].password === password) {
    req.session.username = username;
    req.session.user_type = users[username].user_type;
    const map = { superadmin: '/admin_dashboard', seller: '/seller_dashboard', user: '/user_dashboard' };
    return res.json({ success: true, user_type: req.session.user_type, redirect: map[req.session.user_type] || '/' });
  }
  res.json({ success: false, message: "Noto'g'ri login yoki parol" });
});

router.post('/logout', (req, res) => { req.session = null; res.json({ success: true }); });

module.exports = router;
