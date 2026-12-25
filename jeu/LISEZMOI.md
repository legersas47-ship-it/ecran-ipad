# Console Game Boy Advance

- `gba.js`, `gba.wasm` : cœur de [mGBA](https://mgba.io) 0.10.5, licence MPL 2.0, non modifié, relié à la page par `source/pont.c`. Code source de mGBA : paquet source `mgba` 0.10.5 d'Ubuntu ou https://github.com/mgba-emu/mgba.
- Compilé avec Emscripten 3.1.50, `-O3 -mcpu=mvp -sMIN_SAFARI_VERSION=120000` : iOS 12 ne connaît ni les threads ni les extensions récentes de WebAssembly.
- `attaques.js` : ajoute toutes les CT et CS dans une partie de Pokémon Emerald Seaglass 3.0 (adresses propres à cette version, vérifiées avant d'écrire).
- `jeu.js` : écran, commandes, son et sauvegardes. Jeux et sauvegardes vivent dans IndexedDB (`jeux-gba`), sur l'appareil. À chaque sauvegarde, une copie de la partie (jamais du jeu) part sur textdb.dev, à une adresse fixe (EN_LIGNE dans `jeu.js`), et revient seule si l'appareil n'a plus de partie ; trois emplacements tournent, un par jour.

Ne jamais mettre de jeu (.gba) dans ce dépôt : il est public.
