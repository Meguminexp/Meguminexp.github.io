# The Tree of Us — Chapter Carols (music)

Original Christmas cues for chapters 01–05 of The Tree of Us. Chapter 06
(The Winter Ribbon — "A Ribbon of Winterlight") keeps its own full player in
`assets/winter-ribbon/`.

**Scope:** this music lives only inside `#page-christmas` (The Tree of Us).
Daily feature pages (`home`, `photos`, `wishes`, `achievements`, `milktea`,
`messages`) never autoplay music and never show the music dock. Leaving the
tree for any of those pages stops the chapter carols, pauses the ribbon if it
was playing, and hides the dock.

## Files

| File | Purpose |
|---|---|
| `tou-carols-score.js` | Generated score data (`window.TOU_CAROLS_SCORE`) built by `tools/build_tree_carols.py` |
| `tou-carols-engine.js` | Web Audio loop player (`window.TouCarols`) using the local Salamander piano subset plus original bell/pad/sleigh synth voices |
| `tou-carols.css` | Music dock styles, mobile layout and reduced-motion rules |

## Original compositions

- **Snowglobe Waltz** — G major, 3/4, ♩ = 96, 16 bars (The Memory Canopy chapter; also reachable from the photos page, which stays silent)
- **The Brass Nutcracker** — D major, 2/4, ♩ = 112, 24 bars (The Keepsake Cabinet chapter)
- **Ribbons of Starlight** — D major, 6/8, ♩ = 84, 16 bars (The Wish Ribbons chapter)
- **Cinnamon & Snow** — F major, 4/4, ♩ = 92, 16 bars (The Tea Hearth chapter)
- **A Letter by Candlelight** — E minor, 4/4, ♩ = 72, 12 bars (The Letter Nook chapter)
- **A Ribbon of Winterlight** — G major, 6/8, ♩ = 92, 32 bars (chapter 06 main theme, in `assets/winter-ribbon/`)

All melodies, arrangements, generated scores, engine code and styles are original
to this project. No existing Christmas carol melodies are quoted.

## Shared piano samples & license

The piano sampler reuses the 17 local MP3 samples in
`assets/winter-ribbon/samples/` (no extra copy):

> Piano samples: Salamander Grand Piano V3 by Alexander Holm, licensed under
> Creative Commons Attribution 3.0 (CC BY 3.0). Selected samples are self-hosted
> and pitch-shifted for a compact web sampler.

Full attribution and license link: `assets/winter-ribbon/samples/NOTICE-salamander-CC-BY-3.0.txt`.
No new third-party libraries or assets are used for chapters 01–05.

## Rebuild / verify

```bash
python3 tools/build_tree_carols.py
node --check assets/tree-of-us/music/tou-carols-engine.js
node tools/tree_carols_test.mjs .refine-backup/carols http://127.0.0.1:8000/index.html
```

See `TREE_CAROLS_NOTES.md` at the repository root for chapter mapping, tree-only autoplay
behavior, verification results and screenshots.
