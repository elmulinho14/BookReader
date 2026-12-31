# BookReader

Šahovske knjige kao lekcije i vežbe na tabli, na srpskom.

```bash
npm install
npm run dev
```

Aplikacija radi na http://localhost:5317. Napredak se čuva u browseru u kojem je otvorena.

## Na telefonu

Javna verzija ne sadrži nijednu knjigu. Na računaru na početnoj strani klikni „Sačuvaj fajl“, prebaci fajl na telefon i tamo klikni „Učitaj fajl“.

## Obrada poglavlja

Poglavlja obrađuje Claude Code: „obradi poglavlje 2“. Knjige i obrađena poglavlja ostaju samo na ovom računaru (`books/` i `content/` nisu u gitu).

## Licenca

GPL-3.0-or-later. Koristi [chessground](https://github.com/lichess-org/chessground) i [Stockfish.js](https://github.com/nmrugg/stockfish.js), oba pod GPL licencom.
