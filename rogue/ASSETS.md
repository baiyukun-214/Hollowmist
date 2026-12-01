# Pokémon roster and sprite attribution

This document covers `data.js` and `assets/pokemon/` for the local roguelike. The bundled Pokémon images are recognizable Pokémon artwork, not original project artwork.

## Offline bundle

- **207 species**: National Pokédex IDs 1–151, 152–160, 252–260, and 196, 197, 246, 247, 248, 249, 250, 251, 280, 281, 282, 374, 375, 376, 382, 383, 384, 403, 404, 405, 443, 444, 445, 447, 448, 470, 471, 475, 491, 493, 570, 571, 607, 608, 609, 633, 634, 635. IDs are unique.
- **414 mandatory PNG files**: one front and one back sprite per included species, stored without image modifications.
- **14 starters**: 1, 4, 7, 152, 155, 158, 252, 255, 258, 25, 133, 280, 447, 443.
- **105 evolution links** and **13 legendary/mythical species**.
- **414 animated GIF files**: one animated front and back sprite per included species. The downloader supports an explicit `--animated` option to reproduce the complete animated bundle.
- Gameplay needs no network requests. Load `data.js` as a normal script and resolve sprite URLs locally.

Paths are relative to the `rogue/` directory:

```text
data.js
assets/pokemon/front/{id}.png
assets/pokemon/back/{id}.png
assets/pokemon/front-animated/{id}.gif
assets/pokemon/back-animated/{id}.gif
assets/pokemon/manifest.json
assets/pokemon/UPSTREAM-LICENCE.txt
```

## Exact sources

Metadata was retrieved from the public [PokéAPI](https://pokeapi.co/) endpoints:

| Source URL | Exported data |
| --- | --- |
| `https://pokeapi.co/api/v2/pokemon/{id}/` | Type identifiers and base stats |
| `https://pokeapi.co/api/v2/pokemon-species/{id}/` | Simplified Chinese name, capture rate, legendary/mythical flags, and habitat used for biome assignment |

Simplified Chinese is selected using the `zh-Hans` language identifier, case-insensitively. The current API response spells it `zh-hans`. Types and stats are the API's current canonical values, including Fairy typing; they are not restricted to Generation V battle rules.

Sprites come from the [PokeAPI/sprites repository](https://github.com/PokeAPI/sprites), `master`, specifically the Generation V Black/White sprite directory:

| Local file | Exact upstream URL pattern |
| --- | --- |
| `assets/pokemon/front/{id}.png` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/{id}.png` |
| `assets/pokemon/back/{id}.png` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/back/{id}.png` |
| `assets/pokemon/front-animated/{id}.gif` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/{id}.gif` |
| `assets/pokemon/back-animated/{id}.gif` | `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/back/{id}.gif` |

`assets/pokemon/manifest.json` records the retrieval time, every individual metadata/image source URL, SHA-256 hashes of downloaded metadata responses and image bytes, and image dimensions and byte lengths. `master` and the public API can change; the manifest identifies this local snapshot by its hashes. No repository clone or archive was downloaded.

## Copyright and upstream notice

The [upstream notice](https://github.com/PokeAPI/sprites/blob/master/LICENCE.txt), retained verbatim in `assets/pokemon/UPSTREAM-LICENCE.txt`, begins:

> All image contents within are Copyright The Pokémon Company.

Pokémon character artwork, names, and trademarks remain the property of their respective rights holders, including The Pokémon Company, Nintendo, GAME FREAK, and Creatures. This project claims no ownership of that material and is not endorsed by those companies.

The upstream repository notice also states a repository-level CC0 dedication. That statement is preserved with the upstream image copyright notice; **this project does not describe the Pokémon images as CC0, public domain, or project-original assets**. Source credit is not a transfer of the underlying Pokémon image or trademark rights.

## Exported data contract

`data.js` assigns `globalThis.ROGUE_DATA` and also exports the same object through `module.exports` when CommonJS is available. It has no dependencies, runtime fetches, randomness, or generated timestamps.

```js
{
  species: {
    25: {
      id: 25,
      name: "皮卡丘",
      types: ["electric"],
      base: [35, 55, 40, 50, 50, 90],
      catchRate: 190,
      evolutions: [{ id: 26, level: 28 }],
      stage: 1,
      legendary: false,
      biomes: ["forest"],
      animatedFront: true,
      animatedBack: true,
      animatedFrontWidth: 50,
      animatedFrontHeight: 46,
      animatedBackWidth: 43,
      animatedBackHeight: 49
    }
  },
  starters: [1, 4, 7, 152, 155, 158, 252, 255, 258, 25, 133, 280, 447, 443],
  sources: [/* source objects with URLs and attribution notes */]
}
```

`species` is keyed by numeric National Pokédex ID. `base` always uses **HP, Attack, Defense, Special Attack, Special Defense, Speed** order. `catchRate` is the original `capture_rate` integer, not a percentage. `legendary` is true when either `is_legendary` or `is_mythical` is true. Terminal species have an empty `evolutions` array.

`animatedFront` and `animatedBack` report verified local multi-frame GIF availability. Both are true for every species in this delivery. Their corresponding `Width` and `Height` fields give the source GIF's intrinsic logical-canvas dimensions in pixels; these vary by species and differ from the static PNGs' uniform 96×96 canvas. Size GIFs from these dimensions to preserve a consistent pixel scale. On refresh without an available GIF, its flag is false and its dimensions are 0; the static PNG remains the fallback. No sprite files are normalized, scaled, or otherwise modified.

## Roguelike adaptations

Evolution and encounter assignments are deliberate local gameplay rules:

- Ordinary level evolutions retain their normal thresholds. Item, trade, friendship, gender, location, and time requirements are adapted to fixed levels so the included chains can complete offline without those systems. For example, Pikachu evolves at 28; Kadabra, Machoke, Graveler, and Haunter evolve at 36; Riolu evolves at 28; Lampent evolves at 48.
- Eevee offers Vaporeon, Jolteon, Flareon, Espeon, Umbreon, Leafeon, and Glaceon at **level 24**. Kirlia offers Gardevoir at 30 and Gallade at 36. Entries are choices; consumers should not apply every branch simultaneously.
- Every evolution target exists in the local roster. All evolutions among the included Generation I species are represented. Out-of-roster babies, regional forms, Mega Evolutions, and later-generation destinations are omitted.
- `stage` is 1–3 based on depth within the included evolution graph. For example, Pikachu is stage 1 because Pichu is not in this roster; Raichu is stage 2.
- `biomes` is a deterministic array using only `forest`, `coast`, and `summit`. Types and canonical habitat determine membership; a species may inhabit several biomes. These are encounter-design assignments, not claims about an official biome system.
- The exact level mapping and biome rules live in `tools/fetch-rogue-assets.py`. Identical upstream inputs and local sprite availability generate identical `data.js` bytes.

## Refresh and verification

From the project root, use Python in isolated mode:

```sh
python3 -I tools/fetch-rogue-assets.py --animated
python3 -I tools/fetch-rogue-assets.py --verify-only --animated
```

The default refresh fetches metadata first, writes `data.js`, then fills the mandatory front/back PNG folders. Already-valid local images are reused. `--data-only` and `--sprites-only` limit the scope; `--workers N` controls parallel requests. Add `--animated` to include GIFs; they remain optional for the static offline bundle. Starters, their evolution lines, and legendary/mythical Pokémon are prioritized. After downloading, the script republishes animation flags and intrinsic dimensions from the verified local files.

Each download run creates a new empty staging directory beneath `assets/pokemon/.download-*`, separate from the script directory. Downloaded JSON and image files are parsed as data, never executed. Successful runs remove their staging directory. Failed runs retain their staging data for inspection.

The built-in PNG verifier checks the PNG signature, all chunk CRCs, dimensions, complete IEND termination, zlib decompression, and pixel-row lengths/filter bytes for every included front/back image. GIF validation checks the signature, canvas/frame dimensions, color-table bounds, image/extension data-block structure, LZW header, frame count, and complete trailer. All 414 bundled GIFs contain multiple frames (8–335 frames per file). Missing or malformed requested images fail verification.

All 414 PNGs also passed native macOS image decoding. Separate JavaScript checks covered all 207 IDs, 14 starters, base-stat ordering, type/biome identifiers, all evolution targets and stage transitions, browser/CommonJS exports, all animation flags and intrinsic dimensions, and SHA-256 hashes for all 828 local images. Total source image bytes are 17,045,853; missing assets: **0**.
