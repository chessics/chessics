# Stockfish 19, small single-threaded WebAssembly build

Unchanged files from the npm package `stockfish` 19.0.2, by Nathan Rugg and Chess.com, LLC, based on
Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. GPL version 3,
the full text in `Copying.txt`.

- Source: https://github.com/nmrugg/stockfish.js/tree/v19.0.2 (built with `node build.js --single-threaded --lite -f`)
- Engine it is based on: https://github.com/official-stockfish/Stockfish

Only this build is kept: the package holds all five and unpacks to 205 MB. `lib/engine/stockfish.ts`
runs it, and `test/stockfish-engine.test.ts` holds the sha256 of both files.
