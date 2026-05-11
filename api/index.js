require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const express = require('express');
const cookieSession = require('cookie-session');
const cors = require('cors');
const path = require('path');
const cloudinary = require('cloudinary').v2;
const { initSuperadmin } = require('./helpers');

const app = express();

// Cloudinary config
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'dmncogeyg',
  api_key: process.env.CLOUDINARY_API_KEY || '618817753823674',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'y_0LFg_mOXk6sc9wOIYAO98F-Hs',
  secure: true
});

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieSession({ name: 'session', keys: ['previewai_secret_key_2026'], maxAge: 24 * 60 * 60 * 1000 }));

// Static files
app.use('/static', express.static(path.join(__dirname, '..', 'static')));

// Init superadmin
initSuperadmin();

// Pages
app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'views', 'index.html')));
app.get('/admin_dashboard', (req, res) => {
  if (!req.session || req.session.user_type !== 'superadmin') return res.sendFile(path.join(__dirname, '..', 'views', 'index.html'));
  res.sendFile(path.join(__dirname, '..', 'views', 'admin.html'));
});
app.get('/seller_dashboard', (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.sendFile(path.join(__dirname, '..', 'views', 'index.html'));
  res.sendFile(path.join(__dirname, '..', 'views', 'seller.html'));
});
app.get('/user_dashboard', (req, res) => {
  if (!req.session || req.session.user_type !== 'user') return res.sendFile(path.join(__dirname, '..', 'views', 'index.html'));
  res.sendFile(path.join(__dirname, '..', 'views', 'user.html'));
});

// Routes
app.use('/', require('./routes_auth'));
app.use('/', require('./routes_admin'));
app.use('/', require('./routes_seller'));
app.use('/', require('./routes_furniture'));
app.use('/', require('./routes_customer'));

// Faqat lokal dev uchun listen
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;
