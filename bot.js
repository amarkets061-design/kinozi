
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
        ['➕ Kino qo‘shish'],
        ['📚 Kinolar ro‘yxati', '➖ Kino o‘chirish'],
        ['📊 Statistika']
      ],
      resize_keyboard: true
    }
  });
});

// Bepul yoki Premium tanlovi
bot.on('callback_query', async (query) => {
  const id = query.message.chat.id;
  const session = sessions[id];

  if (
    String(query.from.id) !== ADMIN_ID ||
    !session ||
    session.step !== 'access'
  ) {
    return bot.answerCallbackQuery(query.id);
  }

  const access = query.data === 'access_premium'
    ? 'Premium'
    : 'Bepul';

  if (!['access_free', 'access_premium'].includes(query.data)) {
    return bot.answerCallbackQuery(query.id);
  }

  session.access = access;

  const params = new URLSearchParams({
    title: session.title,
    genre: session.genre,
    code: session.code,
    access: session.access
  });

  const uploadUrl =
    'https://kinozi.onrender.com/admin-upload.html?' +
    params.toString();

  delete sessions[id];

  await bot.answerCallbackQuery(query.id, {
    text: access + ' tanlandi'
  });

  await bot.sendMessage(id, '✅ Kino ma’lumotlari tayyor!\n\n' +
    '🎬 ' + session.title + '\n' +
    '🎭 ' + session.genre + '\n' +
    '🔢 ' + session.code + '\n' +
    '🔐 ' + access + '\n\n' +
    'Endi videoni yuklang:', {
      reply_markup: {
        inline_keyboard: [[
          {
            text: '⬆️ Videoni yuklash',
            web_app: { url: uploadUrl }
          }
        ]]
      }
    });
});

// Admin buyruqlari
bot.on('message', async (msg) => {
  if (!msg.from || String(msg.from.id) !== ADMIN_ID) return;

  const id = msg.chat.id;
  const text = (msg.text || '').trim();

  if (!text || text.startsWith('/')) return;

  try {
    if (text === '➕ Kino qo‘shish') {
      sessions[id] = { step: 'title' };
      return bot.sendMessage(id, '🎬 Kino nomini yozing:');
    }

    if (sessions[id]?.step === 'title') {
      sessions[id].title = text;
      sessions[id].step = 'genre';
      return bot.sendMessage(id, '🎭 Kino janrini yozing:');
    }

    if (sessions[id]?.step === 'genre') {
      sessions[id].genre = text;
      sessions[id].step = 'code';
      return bot.sendMessage(id, '🔢 Kino kodini yozing. Masalan: K001');
    }

    if (sessions[id]?.step === 'code') {
      sessions[id].code = text;
      sessions[id].step = 'access';

      return bot.sendMessage(id, '🔐 Kino turini tanlang:', {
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

      const list = result.rows.map(m =>
        `${m.code} — ${m.title} (${m.genre}) • ${m.access}`
      ).join('\n');

      return bot.sendMessage(id, '📚 KINOLAR RO‘YXATI\n\n' + list);
    }

    if (text === '➖ Kino o‘chirish') {
      sessions[id] = { step: 'delete' };
      return bot.sendMessage(id, 'O‘chirmoqchi bo‘lgan kino kodini yozing:');
    }

    if (sessions[id]?.step === 'delete') {
      const result = await pool.query(
        'DELETE FROM movies WHERE code = $1 RETURNING code',
        [text]
      );

      delete sessions[id];

      return bot.sendMessage(
        id,
        result.rowCount
          ? '🗑 Kino o‘chirildi.'
          : '❌ Bunday kino kodi topilmadi.'
      );
    }

    if (text === '📊 Statistika') {
      const result = await pool.query('SELECT COUNT(*) FROM movies');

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

