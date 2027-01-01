# BookReader

Šahovske knjige kao lekcije i vežbe na tabli, na srpskom.

```bash
npm install
npm run dev
```

Aplikacija radi na http://localhost:5317. Napredak se čuva u browseru u kojem je otvorena.

## Vizuelizacija

Tab „Vizuelizacija“ vežba praćenje poteza u glavi: zagrevanje sa nekoliko figura, pa vežbe na tri stepena (pozicija se vidi, prazna tabla, bez table). Na prvom stepenu biraš da li figure nestaju pre pitanja ili početna pozicija ostaje na tabli.

## Na telefonu

Javna verzija ne sadrži nijednu knjigu. Poglavlja i skor su u privatnom repou, a aplikacija ih čita uz pristupni ključ koji se unosi na početnoj strani, jednom po uređaju. Bez GitHub-a: „Sačuvaj fajl“ na jednom uređaju, „Učitaj fajl“ na drugom.

## Obrada poglavlja

Poglavlja obrađuje Claude Code: „obradi poglavlje 2“. Knjige i obrađena poglavlja ostaju samo na ovom računaru (`books/` i `content/` nisu u gitu).

## Licenca

GPL-3.0-or-later. Koristi [chessground](https://github.com/lichess-org/chessground) i [Stockfish.js](https://github.com/nmrugg/stockfish.js), oba pod GPL licencom.
