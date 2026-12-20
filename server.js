
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB = path.join(__dirname, 'data', 'movies.json');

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

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`KINOZI server ${PORT} portda ishlayapti`);
});
