
require('dotenv').config();

const express = require('express');
const path = require('path');
const { pool, initDb } = require('./db');
const { handleUpdate, bot } = require('./bot');
const {
  startUpload,
  signPart,
  finishUpload,
  cancelUpload,
  getVideoUrl
} = require('./b2');

const app = express();
const PORT = process.env.PORT || 3000;
const WEBHOOK_PATH = '/telegram-webhook';
const ADMIN_ID = String(process.env.ADMIN_ID);

const crypto = require('crypto');

function isAdminInitData(initData) {
  try {
    if (!initData || !process.env.BOT_TOKEN) return false;

    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    const authDate = Number(params.get('auth_date'));

    if (!hash || !authDate) return false;
    if (Date.now() / 1000 - authDate > 3600) return false;

    params.delete('hash');

    const dataCheckString = [...params.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');

    const secret = crypto
      .createHmac('sha256', 'WebAppData')
      .update(process.env.BOT_TOKEN)
      .digest();

    const calculatedHash = crypto
      .createHmac('sha256', secret)
      .update(dataCheckString)
      .digest('hex');

    if (calculatedHash.length !== hash.length) return false;

    if (!crypto.timingSafeEqual(
      Buffer.from(calculatedHash, 'hex'),
      Buffer.from(hash, 'hex')
    )) return false;

    const user = JSON.parse(params.get('user') || '{}');
    return String(user.id) === String(process.env.ADMIN_ID);
  } catch {
    return false;
  }
}
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
const activeUploads = new Map();
app.get('/api/admin-check', (req, res) => {
  res.json({
    admin: isAdminInitData(req.headers['x-telegram-init-data'])
  });
});

app.post('/api/upload/start', async (req, res) => {
  try {
    if (!isAdminInitData(req.headers['x-telegram-init-data'])) {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const { filename, contentType, size } = req.body;

    if (!filename || !contentType || !size || size > 2 * 1024 * 1024 * 1024) {
      return res.status(400).json({ error: 'Fayl ma’lumotlari noto‘g‘ri' });
    }

    const ext = require('path').extname(filename);
    const Key = require('crypto').randomUUID() + ext;

    const result = await startUpload(Key, contentType);

    activeUploads.set(result.UploadId, Key);

    res.json({
      key: Key,
      uploadId: result.UploadId,
      partSize: 16 * 1024 * 1024
    });
  } catch (error) {
    console.error('Upload start:', error);
    res.status(500).json({ error: 'Yuklashni boshlashda xatolik' });
  }
});
app.post('/api/upload/sign', async (req, res) => {
  try {
    if (!isAdminInitData(req.headers['x-telegram-init-data'])) {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const { key, uploadId, partNumber } = req.body;

    if (activeUploads.get(uploadId) !== key ||
        !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 200) {
      return res.status(400).json({ error: 'Ma’lumot noto‘g‘ri' });
    }

    const url = await signPart(key, uploadId, partNumber);
    res.json({ url });
  } catch (error) {
    console.error('Upload sign:', error);
    res.status(500).json({ error: 'URL yaratishda xatolik' });
  }
});
app.post('/api/upload/complete', async (req, res) => {
  try {
    if (!isAdminInitData(req.headers['x-telegram-init-data'])) {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const { key, uploadId, parts, title, genre, code, access } = req.body;

    if (
      activeUploads.get(uploadId) !== key ||
      !Array.isArray(parts) || parts.length === 0 ||
      !title || !genre || !code ||
      !['Bepul', 'Premium'].includes(access)
    ) {
      return res.status(400).json({ error: 'Ma’lumotlar noto‘g‘ri' });
    }

    const sortedParts = parts
      .sort((a, b) => a.PartNumber - b.PartNumber);

    await finishUpload(key, uploadId, sortedParts);

    await pool.query(
      `INSERT INTO movies (id, title, genre, code, video, access)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [Date.now(), title, genre, code, key, access]
    );

    activeUploads.delete(uploadId);

    res.json({ success: true });
  } catch (error) {
    console.error('Upload complete:', error);
    res.status(500).json({ error: 'Saqlashda xatolik' });
  }
});
app.post('/api/upload/cancel', async (req, res) => {
  try {
    if (!isAdminInitData(req.headers['x-telegram-init-data'])) {
      return res.status(403).json({ error: 'Ruxsat yo‘q' });
    }

    const { key, uploadId } = req.body;

    if (activeUploads.get(uploadId) !== key) {
      return res.status(400).json({ error: 'Upload topilmadi' });
    }

    await cancelUpload(key, uploadId);
    activeUploads.delete(uploadId);

    res.json({ success: true });
  } catch (error) {
    console.error('Upload cancel:', error);
    res.status(500).json({ error: 'Bekor qilishda xatolik' });
  }
});
app.get('/api/movies', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM movies ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Kinolarni yuklashda xatolik' });
  }
});

app.get('/api/genres', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT name FROM genres ORDER BY name'
    );
    res.json(result.rows.map(row => row.name));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Janrlarni yuklashda xatolik' });
  }
});

// Backblaze'dan videoni uzatish
app.get('/api/video/:code', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT video FROM movies WHERE code = $1',
      [req.params.code]
    );

    if (!result.rows.length || !result.rows[0].video) {
      return res.status(404).send('Video topilmadi');
    }

    const videoUrl = await getVideoUrl(result.rows[0].video);

    res.redirect(302, videoUrl);
  } catch (error) {
    console.error('Video xatosi:', error.message);
    res.status(500).send('Videoni ochishda xatolik');
  }
});
app.post(WEBHOOK_PATH, (req, res) => {
  res.sendStatus(200);
  handleUpdate(req.body);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

async function start() {
  try {
    await initDb();

    app.listen(PORT, '0.0.0.0', async () => {
      console.log(`KINOZI server ${PORT} portda ishlayapti`);

      const url = process.env.RENDER_EXTERNAL_URL;

      if (url) {
        try {
          await bot.setWebHook(url + WEBHOOK_PATH);
          console.log('Telegram webhook ulandi!');
        } catch (error) {
          console.error('Webhook xatosi:', error.message);
        }
      } else {
        console.log('RENDER_EXTERNAL_URL topilmadi.');
      }
    });
  } catch (error) {
    console.error('Server ishga tushmadi:', error.message);
    process.exit(1);
  }
}

start();
