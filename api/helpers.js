const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TMP_DIR = process.env.VERCEL ? '/tmp' : DATA_DIR;

function ensureTmp() {
  if (process.env.VERCEL) {
    ['users.json','furniture_data.json','orders.json','notifications.json','sellers.json'].forEach(f => {
      const tmp = path.join(TMP_DIR, f);
      if (!fs.existsSync(tmp)) {
        const src = path.join(DATA_DIR, f);
        if (fs.existsSync(src)) fs.copyFileSync(src, tmp);
      }
    });
  }
}

function loadJson(filename, def) {
  ensureTmp();
  const p = path.join(TMP_DIR, filename);
  try { return JSON.parse(fs.readFileSync(p, 'utf-8')); } catch { return def !== undefined ? def : {}; }
}

function saveJson(filename, data) {
  ensureTmp();
  fs.writeFileSync(path.join(TMP_DIR, filename), JSON.stringify(data, null, 2), 'utf-8');
}

function generateUniqueCode() { return `PV-${uuidv4().replace(/-/g,'').slice(0,8).toUpperCase()}`; }

function addNotification(username, message, type = 'info') {
  const notifs = loadJson('notifications.json', { notifications: [] });
  notifs.notifications.unshift({
    id: uuidv4(), username, message, type,
    date: new Date().toISOString().replace('T',' ').slice(0,19),
    read: false
  });
  saveJson('notifications.json', notifs);
}

async function aiAsk(text) {
  try {
    const OpenAI = require('openai');
    const client = new OpenAI({ baseURL: 'https://router.huggingface.co/v1', apiKey: process.env.HF_TOKEN });
    const r = await client.chat.completions.create({
      model: 'mistralai/Mistral-7B-Instruct-v0.2',
      messages: [{ role: 'user', content: text }], temperature: 0.7, max_tokens: 500
    });
    return r.choices[0].message.content;
  } catch (e) { console.error('AI xatolik:', e); return ''; }
}

function initSuperadmin() {
  const users = loadJson('users.json', {});
  if (!users['shaxzod']) {
    users['shaxzod'] = { password: 'shaxzod2805', user_type: 'superadmin', address: 'Asosiy ofis' };
    saveJson('users.json', users);
  }
}

module.exports = { loadJson, saveJson, generateUniqueCode, addNotification, aiAsk, initSuperadmin };
