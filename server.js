require('dotenv').config();

const express = require('express');
const fs = require('fs');
const path = require('path');
const { handleUpdate, bot } = require('./bot');

const app = express();
const PORT = process.env.PORT || 3000;
const DB = path.join(__dirname, 'data', 'movies.json');
const WEBHOOK_PATH = '/telegram-webhook';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/movies', (req, res) => {
  const data = JSON.parse(fs.readFileSync(DB, 'utf8'));
  res.json(data.movies);
});

app.get('/api/genres', (req, res) => {
  const data = JSON.parse(fs.readFileSync(DB, 'utf8'));
  res.json(data.genres);
});

app.post(WEBHOOK_PATH, (req, res) => {
  res.sendStatus(200);
  handleUpdate(req.body);
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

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
