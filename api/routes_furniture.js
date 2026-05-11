const express = require('express');
const router = express.Router();
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { v4: uuidv4 } = require('uuid');
const { loadJson, saveJson, addNotification } = require('../helpers');
const upload = multer({ storage: multer.memoryStorage() });

router.post('/add_furniture', upload.single('image'), async (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false, message: 'Unauthorized' });
  try {
    const fid = uuidv4();
    const result = await cloudinary.uploader.upload_stream(
      { public_id: `previewai/furniture/${fid}`, folder: 'previewai/furniture' },
      (err, r) => r
    );
    const uploadPromise = new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: `previewai/furniture/${fid}` },
        (err, result) => err ? reject(err) : resolve(result)
      );
      stream.end(req.file.buffer);
    });
    const uploaded = await uploadPromise;
    const furniture = {
      id: fid, name: req.body.name, category: req.body.category,
      color: req.body.color, material: req.body.material,
      style: req.body.style, size: req.body.size,
      price: parseFloat(req.body.price || 0), seller: req.session.username,
      image_path: uploaded.secure_url, cloudinary_id: uploaded.public_id, status: 'available'
    };
    const data = loadJson('furniture_data.json', {});
    data[fid] = furniture;
    saveJson('furniture_data.json', data);
    res.json({ success: true, message: "Mebel qo'shildi!" });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

router.get('/get_furniture', (req, res) => {
  const furniture = loadJson('furniture_data.json', {});
  const sellers = {};
  loadJson('sellers.json', []).forEach(s => sellers[s.login] = s);
  const result = [];
  for (const [fid, f] of Object.entries(furniture)) {
    if (f.status === 'available') {
      const copy = { ...f };
      const si = sellers[f.seller] || {};
      copy.shop_name = si.shop_name || "Noma'lum";
      copy.shop_phone = si.shop_phone || '';
      result.push(copy);
    }
  }
  res.json(result);
});

router.delete('/delete_furniture/:fid', async (req, res) => {
  if (!req.session || req.session.user_type !== 'seller') return res.json({ success: false });
  const furniture = loadJson('furniture_data.json', {});
  const fid = req.params.fid;
  if (furniture[fid] && furniture[fid].seller === req.session.username) {
    if (furniture[fid].cloudinary_id) {
      try { await cloudinary.uploader.destroy(furniture[fid].cloudinary_id); } catch {}
    }
    delete furniture[fid];
    saveJson('furniture_data.json', furniture);
    return res.json({ success: true });
  }
  res.json({ success: false });
});

router.post('/recommend_furniture', async (req, res) => {
  try {
    const { aiAsk } = require('../helpers');
    const preferences = req.body.preferences || '';
    const furniture = loadJson('furniture_data.json', {});
    const available = {};
    for (const [k, v] of Object.entries(furniture)) { if (v.status === 'available') available[k] = v; }
    if (!Object.keys(available).length) return res.json({ success: false, message: 'Hozircha mebel mavjud emas.' });
    const list = Object.entries(available).map(([k,v]) =>
      `ID:${k} | Nomi:${v.name} | Kat:${v.category||''} | Rang:${v.color||''} | Material:${v.material||''} | Narx:${v.price||''}`
    ).join('\n');
    const prompt = `Foydalanuvchi xohishlari: ${preferences}\nMavjud mebellar:\n${list}\nFaqat ro'yxatdagi ID-lardan eng mos 3 tasini quyidagi formatda qaytar:\nID1|Nomi1, ID2|Nomi2, ID3|Nomi3\nHech qanday izoh yozmang.`;
    const aiResp = await aiAsk(prompt);
    const sellers = {};
    loadJson('sellers.json', []).forEach(s => sellers[s.login] = s);
    const recs = [];
    if (aiResp) {
      aiResp.split(',').forEach(part => {
        part = part.trim();
        if (part.includes('|')) {
          const fid = part.split('|')[0].trim();
          if (available[fid]) {
            const c = { ...available[fid] };
            c.shop_name = (sellers[c.seller] || {}).shop_name || "Noma'lum";
            recs.push(c);
          }
        }
      });
    }
    if (!recs.length) {
      Object.entries(available).slice(0,3).forEach(([k,v]) => {
        const c = { ...v }; c.shop_name = (sellers[c.seller]||{}).shop_name || "Noma'lum"; recs.push(c);
      });
    }
    res.json({ success: true, recommendations: recs });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

router.post('/upload_room_image', upload.single('image'), async (req, res) => {
  try {
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: `previewai/rooms/room_${uuidv4().replace(/-/g,'')}` },
        (err, result) => err ? reject(err) : resolve(result)
      );
      stream.end(req.file.buffer);
    });
    res.json({ success: true, image_path: uploaded.secure_url });
  } catch (e) { res.json({ success: false, message: e.message }); }
});

router.post('/generate_preview', async (req, res) => {
  try {
    const axios = require('axios');
    const Replicate = require('replicate');
    const { room_image_path, furniture_ids } = req.body;
    if (!room_image_path || !furniture_ids?.length) return res.json({ success: false, message: "Ma'lumot yetishmayapti" });
    const roomResp = await axios.get(room_image_path, { responseType: 'arraybuffer' });
    const roomB64 = 'data:image/jpeg;base64,' + Buffer.from(roomResp.data).toString('base64');
    const furnitureData = loadJson('furniture_data.json', {});
    const furnitureImages = [];
    for (const fid of furniture_ids) {
      if (furnitureData[fid]) {
        try {
          const r = await axios.get(furnitureData[fid].image_path, { responseType: 'arraybuffer' });
          furnitureImages.push('data:image/jpeg;base64,' + Buffer.from(r.data).toString('base64'));
        } catch {}
      }
    }
    if (!furnitureImages.length) return res.json({ success: false, message: 'Mebel rasmi topilmadi' });
    const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });
    const output = await replicate.run('black-forest-labs/flux-1.1-pro-ultra', {
      input: {
        prompt: 'Place the exact furniture pieces from the reference images into this room photo realistically. Keep original room layout, lighting, and architectural elements. Arrange furniture harmoniously. Photorealistic quality.',
        image: roomB64, input_images: furnitureImages,
        seed: Math.floor(Math.random()*1000000), output_format: 'jpg', aspect_ratio: '16:9'
      }
    });
    const imgResp = await axios.get(output, { responseType: 'arraybuffer' });
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { public_id: `previewai/previews/preview_${uuidv4().replace(/-/g,'')}` },
        (err, result) => err ? reject(err) : resolve(result)
      );
      stream.end(Buffer.from(imgResp.data));
    });
    res.json({ success: true, preview_url: uploaded.secure_url });
  } catch (e) { console.error(e); res.json({ success: false, message: e.message }); }
});

module.exports = router;
