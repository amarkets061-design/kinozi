const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS movies (
      id BIGINT PRIMARY KEY,
      title TEXT NOT NULL,
      genre TEXT,
      code TEXT UNIQUE NOT NULL,
      video TEXT,
      access TEXT DEFAULT 'Bepul',
      poster TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS genres (
      name TEXT PRIMARY KEY
    )
  `);

  const genres = [
    'Multfilmlar',
    'Jangari',
    'Komediya',
    'Fantastika',
    'Qo‘rqinchli',
    'Drama',
    'Detektiv',
    'Melodrama'
  ];

  for (const genre of genres) {
    await pool.query(
      'INSERT INTO genres(name) VALUES($1) ON CONFLICT DO NOTHING',
      [genre]
    );
  }

  console.log('Neon PostgreSQL bazasi ulandi!');
}

module.exports = { pool, initDb };
