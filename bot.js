const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const path = require('path');

const bot = new TelegramBot(process.env.BOT_TOKEN);
const ADMIN_ID = String(process.env.ADMIN_ID);
const DB = path.join(__dirname, 'data', 'movies.json');

function load() {
  return JSON.parse(fs.readFileSync(DB, 'utf8'));
}

function save(data) {
  fs.writeFileSync(DB, JSON.stringify(data, null, 2));
}

const sessions = {};

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id, '🎬 KINOZI ga xush kelibsiz!', {
    reply_markup: {
      inline_keyboard: [[
        { text: '🎥 Kinolarni ko‘rish', web_app: { url: 'https://kinozi.onrender.com' } }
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

bot.on('message', async (msg) => {
  if (!msg.from || String(msg.from.id) !== ADMIN_ID) return;

  const id = msg.chat.id;
  const text = msg.text || '';

  if (text === '➕ Kino qo‘shish') {
    sessions[id] = { step: 'video' };
    return bot.sendMessage(id, '🎬 Kinoni video shaklida yuboring.');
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
    const data = load();
    const item = sessions[id];

    if (data.movies.some(m => m.code === text)) {
      return bot.sendMessage(id, 'Bu kod avval ishlatilgan. Boshqa kod yozing.');
    }

    data.movies.push({
      id: Date.now(),
      title: item.title,
      genre: item.genre,
      code: text,
      video: item.video,
      access: 'Bepul'
    });

    save(data);
    delete sessions[id];
    return bot.sendMessage(id, '✅ Kino muvaffaqiyatli saqlandi!');
  }

  if (text === '📚 Kinolar ro‘yxati') {
    const data = load();
    if (!data.movies.length) return bot.sendMessage(id, 'Hozircha kinolar yo‘q.');

    return bot.sendMessage(id, data.movies.map(m =>
      `${m.code} — ${m.title} (${m.genre})`
    ).join('\n'));
  }

  if (text === '➖ Kino o‘chirish') {
    sessions[id] = { step: 'delete' };
    return bot.sendMessage(id, 'O‘chirmoqchi bo‘lgan kino kodini yozing.');
  }

  if (sessions[id]?.step === 'delete' && text) {
    const data = load();
    const oldLength = data.movies.length;
    data.movies = data.movies.filter(m => m.code !== text);

    if (data.movies.length === oldLength) {
      return bot.sendMessage(id, 'Bunday kod topilmadi.');
    }

    save(data);
    delete sessions[id];
    return bot.sendMessage(id, '🗑 Kino o‘chirildi.');
  }

  if (text === '📊 Statistika') {
    const data = load();
    return bot.sendMessage(id, `🎬 Jami kinolar: ${data.movies.length}`);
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
