/* =========================================================
   Wejście dla Vercela (funkcja bezstanowa).

   Vercel serwuje pliki statyczne sam, a wszystkie ścieżki /api/*
   kieruje tutaj (patrz vercel.json). Logika siedzi w server.js —
   ten plik tylko ją podpina, bez uruchamiania własnego serwera HTTP.
   ========================================================= */
'use strict';

const { handleRequest } = require('../server.js');

module.exports = async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    console.error('Błąd funkcji:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Błąd serwera.' }));
    }
  }
};
