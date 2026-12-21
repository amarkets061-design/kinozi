
const TelegramBot = require('node-telegram-bot-api');
const { pool } = require('./db');

const bot = new TelegramBot(process.env.BOT_TOKEN);
const ADMIN_ID = String(process.env.ADMIN_ID);

const sessions = {};

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id, '🎬 KINOZI ga xush kelibs!', {
    reply_markup: {
      inline_keyboard: [[
        {
          text: '🎥 Kinolarni ko‘rish',
          web_app: { url: 'https://kinozi.onrender.com' }
        }
      ]]
    }
  });
});

bot.onText(/\/admin/, (msg) => {
  if (String(msg.from.id) !== ADMIN_ID) return;

  bot.sendMessage(msg.chat.id, '⚙️ KINOZI ADMIN PANEL', {
    reply_markup: {
      keyboard: [
        [{
          text: '➕ Kino qo‘shish',
          web_app: {
            url: 'https://kinozi.onrender.com/admin-upload.html'
          }
        }],
        ['📚 Kinolar ro‘yxati', '➖ Kino o‘chirish'],
        ['📊 Statistika']
      ],
      resize_keyboard: true
    }
  });
});

bot.on('message', async (msg) => {
  if (!msg.from || String(msg.from.id) !== ADMIN_ID) return;

  const id = msg.chat.id;
  const text = msg.text || '';

  try {
    if (text === '📚 Kinolar ro‘yxati') {
      const result = await pool.query(
        'SELECT code, title, genre, access FROM movies ORDER BY created_at DESC'
      );

      if (!result.rows.length) {
        return bot.sendMessage(id, 'Hozircha kinolar yo‘q.');
      }

      const list = result.rows.map(m =>
        `${m.code} — ${m.title} (${m.genre}) • ${m.access}`
      ).join('\n');

      return bot.sendMessage(id, '📚 KINOLAR RO‘YXATI\n\n' + list);
    }

    if (text === '➖ Kino o‘chirish') {
      sessions[id] = { step: 'delete' };
      return bot.sendMessage(id, 'O‘chirmoqchi bo‘lgan kino kodini yozing.');
    }

    if (sessions[id]?.step === 'delete' && text) {
      const result = await pool.query(
        'DELETE FROM movies WHERE code = $1 RETURNING code',
        [text.trim()]
      );

      delete sessions[id];

      return bot.sendMessage(
        id,
        result.rowCount ? '🗑 Kino o‘chirildi.' : '❌ Bunday kino kodi topilmadi.'
      );
    }

    if (text === '📊 Statistika') {
      const result = await pool.query(
        'SELECT COUNT(*) FROM movies'
      );

      return bot.sendMessage(
        id,
        `📊 KINOZI STATISTIKA\n\n🎬 Jami kinolar: ${result.rows[0].count}`
      );
    }

  } catch (error) {
    console.error('Admin xatosi:', error);
    return bot.sendMessage(id, '❌ Xatolik yuz berdi. Qayta urinib ko‘ring.');
  }
});

async function handleUpdate(update) {
  try {
    await bot.processUpdate(update);
  } catch (error) {
    console.error('Telegram update xatosi:', error.message);
  }
}

module.exports = { handleUpdate, bot };

console.log('KINOZI bot webhook rejimida tayyor!');

