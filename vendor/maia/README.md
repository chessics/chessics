# Maia-2 rapid, for playing on from a position

[Maia-2](https://github.com/CSSLab/maia2) by CSSLab predicts the move a player of a given rating
would make. MIT, the text in `LICENSE`.

- `maia2-rapid-fp16.onnx` is not in the repository (42.5 MB). `node vendor/maia/fetch.mjs` gets it from
  https://huggingface.co/gyeongsu11/maia2-rapid-onnx at a fixed commit and checks its sha256. `npm run build`
  does this by itself when `MAIA_PLAY=on`.
- `moves.json` is the model's move list, in the order of its output, from the same place.

`lib/maia/local.ts` runs it. `test/maia-local.test.ts` holds it to the answers of CSSLab's own
PyTorch model (`test/fixtures/maia-reference.json`).
