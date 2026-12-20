
require('dotenv').config();

const express = require('express');
const path = require('path');
const { pool, initDb } = require('./db');
const { handleUpdate, bot } = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;
const WEBHOOK_PATH = '/telegram-webhook';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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

// Telegram'dagi videoni Mini App'ga uzatish
app.get('/api/video/:code', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT video FROM movies WHERE code = $1',
      [req.params.code]
    );

    if (!result.rows.length || !result.rows[0].video) {
      return res.status(404).send('Video topilmadi');
    }

    const file = await bot.getFile(result.rows[0].video);

    const videoUrl =
      `https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${file.file_path}`;

    const response = await fetch(videoUrl);

    if (!response.ok) {
      return res.status(502).send('Videoni olishda xatolik');
    }

    const videoBuffer = Buffer.from(await response.arrayBuffer());

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', videoBuffer.length);
    res.setHeader('Cache-Control', 'private, max-age=3600');

    res.send(videoBuffer);
  } catch (error) {
    console.error('Video xatosi:', error.message);
    if (!res.headersSent) {
      res.status(500).send('Videoni yuklashda xatolik');
    }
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
