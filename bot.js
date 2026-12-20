const TelegramBot = require('node-telegram-bot-api');
const { pool } = require('./db');

const bot = new TelegramBot(process.env.BOT_TOKEN);
const ADMIN_ID = String(process.env.ADMIN_ID);

const sessions = {};

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id, '🎬 KINOZI ga xush kelibsiz!', {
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
        ['➕ Kino qo‘shish'],
        ['📚 Kinolar ro‘yxati', '➖ Kino o‘chirish'],
        ['📊 Statistika']
      ],
      resize_keyboard: true
    }
  });
});

bot.on('callback_query', async (query) => {
  const id = query.message.chat.id;
  const session = sessions[id];

  if (!session || session.step !== 'access') {
    return bot.answerCallbackQuery(query.id);
  }

  if (String(query.from.id) !== ADMIN_ID) {
    return bot.answerCallbackQuery(query.id);
  }

  const access = query.data === 'access_premium' ? 'Premium' : 'Bepul';

  try {
    await pool.query(
      `INSERT INTO movies (id, title, genre, code, video, access)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [Date.now(), session.title, session.genre, session.code, session.video, access]
    );

    delete sessions[id];

    await bot.answerCallbackQuery(query.id, { text: 'Saqlandi!' });
    await bot.sendMessage(id, `✅ Kino Neon bazasiga saqlandi!\n🔐 Turi: ${access}`);
  } catch (error) {
    console.error(error);
    await bot.answerCallbackQuery(query.id, { text: 'Xatolik!' });
    await bot.sendMessage(id, '❌ Saqlashda xatolik. Kino kodi takrorlanmaganini tekshiring.');
  }
});

bot.on('message', async (msg) => {
  if (!msg.from || String(msg.from.id) !== ADMIN_ID) return;

  const id = msg.chat.id;
  const text = msg.text || '';

  if (text === '➕ Kino qo‘shish') {
    sessions[id] = { step: 'video' };
    return bot.sendMessage(id, '🎬 Ruxsatli video faylni yuboring.');
  }

  if (sessions[id]?.step === 'video' && msg.video) {
    sessions[id].video = msg.video.file_id;
    sessions[id].step = 'title';
    return bot.sendMessage(id, 'Kino nomini yozing.');
  }

  if (sessions[id]?.step === 'title' && text) {
    sessions[id].title = text;
    sessions[id].step = 'genre';
    return bot.sendMessage(id, 'Kino janrini yozing.');
  }

  if (sessions[id]?.step === 'genre' && text) {
    sessions[id].genre = text;
    sessions[id].step = 'code';
    return bot.sendMessage(id, 'Kino kodini yozing. Masalan: K001');
  }

  if (sessions[id]?.step === 'code' && text) {
    sessions[id].code = text;
    sessions[id].step = 'access';

    return bot.sendMessage(id, 'Kino turini tanlang:', {
      reply_markup: {
        inline_keyboard: [[
          { text: '🆓 Bepul', callback_data: 'access_free' },
          { text: '⭐ Premium', callback_data: 'access_premium' }
        ]]
      }
    });
  }

  if (text === '📚 Kinolar ro‘yxati') {
    const result = await pool.query(
      'SELECT code, title, genre, access FROM movies ORDER BY created_at DESC'
    );

    if (!result.rows.length) {
      return bot.sendMessage(id, 'Hozircha kinolar yo‘q.');
    }

    return bot.sendMessage(id, result.rows.map(m =>
      `${m.code} — ${m.title} (${m.genre}) • ${m.access}`
    ).join('\n'));
  }

  if (text === '➖ Kino o‘chirish') {
    sessions[id] = { step: 'delete' };
    return bot.sendMessage(id, 'O‘chirmoqchi bo‘lgan kino kodini yozing.');
  }

  if (sessions[id]?.step === 'delete' && text) {
    const result = await pool.query(
      'DELETE FROM movies WHERE code = $1 RETURNING code',
      [text]
    );

    delete sessions[id];

    return bot.sendMessage(
      id,
      result.rowCount ? '🗑 Kino o‘chirildi.' : 'Bunday kod topilmadi.'
    );
  }

  if (text === '📊 Statistika') {
    const result = await pool.query('SELECT COUNT(*) FROM movies');
    return bot.sendMessage(id, `🎬 Jami kinolar: ${result.rows[0].count}`);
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
