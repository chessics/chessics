# Credits

Chessics is free software: you can redistribute it and/or modify it under the terms of the GNU
Affero General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).


Chessics is built on the open-source software below. Each keeps its own license.

## Sent to your browser

| Software | License | By |
|---|---|---|
| [chessground](https://github.com/lichess-org/chessground) 9.2.1: the chessboard | GPL-3.0-or-later | Thibault Duplessis and lichess.org contributors |
| [chess.js](https://github.com/jhlywa/chess.js) 1.0.0-beta.8: move rules and notation | BSD-2-Clause (notice below) | Jeff Hlywa |
| [Next.js](https://github.com/vercel/next.js) 14.2.35 | MIT | Vercel |
| [React](https://github.com/facebook/react) and React DOM 18.3.1 | MIT | Meta Platforms |
| [Supabase JS](https://github.com/supabase/supabase-js) and [@supabase/ssr](https://github.com/supabase/ssr) | MIT | Supabase |
| [Lucide](https://github.com/lucide-icons/lucide) (lucide-react): icons | ISC | Lucide contributors |
| [clsx](https://github.com/lukeed/clsx) | MIT | Luke Edwards |
| [three.js](https://github.com/mrdoob/three.js) (three) 0.187.0: the 3D board on the landing page, loaded only when it scrolls near | MIT | three.js authors |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) (build time) | MIT | Tailwind Labs |
| Cormorant Garamond, DM Sans, JetBrains Mono, EB Garamond, Geist, from Google Fonts (Newsreader, JetBrains Mono, EB Garamond and Geist self-hosted in `public/fonts/`) | SIL Open Font License 1.1 | their designers |
| [@vercel/analytics](https://github.com/vercel/analytics) 2.0.1: cookieless page-view counts | MIT | Vercel |

## On the server

| Software | License | Use |
|---|---|---|
| [Stockfish](https://github.com/official-stockfish/Stockfish) | GPL-3.0 | Every evaluation in the analysis. Runs on the analysis worker. The one-game review (`/game-review`) runs the small build below in the visitor's browser. The landing page's evaluations were computed offline by `scripts/landing/bake.mjs` and stored as JSON |
| [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript) | MIT | Calls Claude to write the game narratives. Stockfish supplies every chess fact; the model writes language only |
| [@upstash/redis](https://github.com/upstash/redis-js) and [@upstash/ratelimit](https://github.com/upstash/ratelimit-js) | MIT | Job queue and rate limits |
| [@vercel/functions](https://github.com/vercel/vercel/tree/main/packages/functions) 1.6.0 | Apache-2.0 | Lets the product-event counts finish writing after the response is sent |
| [Maia-2](https://github.com/CSSLab/maia2) 0.11.0 (CSSLab) | MIT | The human-like move model. Scores stored games from `maia-service/`, and plays “Play from here” (below). Never sent to the browser |
| Maia-2 rapid weights (`rapid_model.pt`, sha256 `65aae846…e997`), published by CSSLab through maia2's own download link | Not stated separately: CSSLab says "Maia-2 is released under the MIT License"; no licence statement naming the weights was found (checked 27 Nov 2026) | Loaded by the move service. Never committed, never sent to the browser |
| [Maia-2 rapid as ONNX](https://huggingface.co/gyeongsu11/maia2-rapid-onnx) (`maia2-rapid-fp16.onnx`, sha256 `10df30ee…f196c`), the same weights converted by gyeongsu11 | MIT, as its page states | Plays “Play from here”, inside the site’s own server. Fetched when the site is built (`vendor/maia`), never committed, never sent to the browser |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (onnxruntime-web) 1.31.1 | MIT | Runs that model, on the server only |
| [python-chess](https://github.com/niklasf/python-chess) 1.11.2 | GPL-3.0-or-later | Move rules inside the move service |
| [FastAPI](https://github.com/fastapi/fastapi) 0.162.0 and [Uvicorn](https://github.com/encode/uvicorn) 0.54.0 | MIT and BSD-3-Clause | The move service's web server |
| [PyTorch](https://github.com/pytorch/pytorch) (CPU build, through Maia-2) | BSD-3-Clause | Runs the Maia-2 model inside the move service |

## Chess engine

Stockfish 19 grades training answers on the site: the small WebAssembly build from
[Stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2 by Nathan Rugg and Chess.com, LLC, based on
[Stockfish](https://github.com/official-stockfish/Stockfish) by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and
other contributors. GPL-3.0; the files are unchanged, in `vendor/stockfish` with the full license. `public/engine` holds the same files, for the one-game review.

## Piece sets

Settings offers five piece sets besides chessground's own (Cburnett, by Colin M.L. Burnett). They come from
[lichess.org](https://github.com/lichess-org/lila/blob/master/COPYING.md), whose copies these are; some files had a
width and a height added.

| Set | License | By |
|---|---|---|
| Merida (`public/pieces/merida`) | GPL-2.0-or-later | Armando Hernandez Marroquin |
| [Chessnut](https://github.com/LexLuengas/chessnut-pieces) (`public/pieces/chessnut`) | Apache-2.0, in its folder. All twelve files are changed: lichess.org’s compressed copies, with a width and a height added here | Alexis Luengas |
| Modern, called [mpchess](https://github.com/chupinmaxime) (`public/pieces/modern`) | GPL-3.0-or-later | Maxime Chupin |
| [Fantasy](https://github.com/maurimo/chess-art) (`public/pieces/fantasy`) | MIT, in its folder | Maurizio Monge |
| Pixel (`public/pieces/pixel`) | AGPL-3.0-or-later | therealqtpi |

## Images

The landing page shows three pictures of chess players, all in the public domain:

- Thomas Eakins, *The Chess Players*, 1876, oil on wood. The Metropolitan Museum of Art (81.14),
  from its [Open Access](https://www.metmuseum.org/art/collection/search/10813) collection (CC0).
- Henry Maull, *Chess Players*, 1850s, salted paper print. The Metropolitan Museum of Art, from
  its [Open Access](https://www.metmuseum.org/art/collection/search/286553) collection (CC0).
- Honoré Daumier, *The Chess Players* (*Les Joueurs d'échecs*), 1860s, oil on wood. Public domain,
  via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Honor%C3%A9_Daumier_032.jpg).

## Data

The puzzles shown while an analysis runs come from the [Lichess puzzle database](https://database.lichess.org/#puzzles)
(CC0), each with its rating and themes as Lichess publishes them. The file is
`public/puzzles/lichess.json`.

The example on `/guides/chess-com-insights` is counted from the
[Lichess open database](https://database.lichess.org/) (CC0), January to April 2014.

## Services

Supabase (database and accounts), Upstash (Redis), Vercel (the site, and Web Analytics for anonymous visit counts), Railway (the analysis
worker), and Anthropic's Claude (narratives, as above). Games are imported from Chess.com's
public API.

## Development tools

TypeScript (Apache-2.0), Vitest, ESLint, PostCSS, tsx, ts-node (MIT).

## chess.js notice

```
Copyright (c) 2023, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
```
