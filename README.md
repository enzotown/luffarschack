# Luffarschack — tre i rad med Kotten

Tre i rad mot Kotten, i en pixlig skog. Barnet trycker på en ruta; Kotten svarar. Hon hjälper
hellre än vinner: hon blockerar ofta men tar bara hem spelet när barnet redan har tre stjärnor.

- Ingen förlust. Blir det fullt säger båda "lika" och spelet börjar om med ett skratt.
- Stjärnorna sparas i `localStorage` (`kotten-luffarschack-stjarnor`).
- Röst via inspelade mp3-filer (Shipholm TTS), ljud via WebAudio som startar vid första beröring.
- Kotten ritas med `kotten.js` ur `verktyg/kotten/` — fjällklippningen måste följa med.
- Fungerar i porträtt och landskap; brädet, Kotten och IGEN-knappen läggs om vid rotation.

Testkrokar i konsolen: `__luff.state()`, `__luff.tap(i)`, `__luff.ny()`, `__luff.layout()`.
