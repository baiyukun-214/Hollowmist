# Scene and trainer asset sources

These PNG files were downloaded for the Mistbound interface. The files are stored locally and are not fetched from a remote service while the game runs. No creature or trainer artwork in this set was drawn by the interface designer.

## Scenic backgrounds

Upstream project: [smogon/pokemon-showdown-client](https://github.com/smogon/pokemon-showdown-client), directory [`play.pokemonshowdown.com/fx`](https://github.com/smogon/pokemon-showdown-client/tree/master/play.pokemonshowdown.com/fx).

The downloaded PNGs are unmodified. Cropping, sizing, darkening and the title overlay are applied by CSS at display time.

| Local file, relative to `rogue/` | Upstream file and direct source | Current use |
| --- | --- | --- |
| `assets/scenes/title-route/bg.png` | [`bg-route.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-route.png) | Scenic title and surrounding desktop backdrop |
| `assets/scenes/title-forest/bg.png` | [`bg-forest.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-forest.png) | Forest battle and event scene |
| `assets/scenes/coast/bg.png` | [`bg-beachshore.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-beachshore.png) | Coast battle and event scene |
| `assets/scenes/title-mountain/bg.png` | [`bg-mountain.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-mountain.png) | Summit battle and event scene |
| `assets/scenes/title-meadow/bg.png` | [`bg-meadow.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-meadow.png) | Retained scenic alternative |
| `assets/scenes/gen3-forest/bg.png` | [`bg-gen3-forest.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-gen3-forest.png) | Retained reference; contains the original simulator frame |
| `assets/scenes/gen3-ocean/bg.png` | [`bg-gen3-ocean.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-gen3-ocean.png) | Retained reference; contains the original simulator frame |
| `assets/scenes/gen4-cave/bg.png` | [`bg-gen4-cave.png`](https://raw.githubusercontent.com/smogon/pokemon-showdown-client/master/play.pokemonshowdown.com/fx/bg-gen4-cave.png) | Retained reference; contains the original simulator frame |

All eight scene source PNGs are 753 × 500 pixels.

## Trainer sprites

Filenames were verified against the upstream trainer index at [`play.pokemonshowdown.com/sprites/trainers/index.php`](https://github.com/smogon/pokemon-showdown-client/blob/master/play.pokemonshowdown.com/sprites/trainers/index.php). The image files were downloaded from Pokémon Showdown's public sprite directory.

| Local file, relative to `rogue/` | Direct source | Notes |
| --- | --- | --- |
| `assets/trainers/leaf/sprite.png` | [`leaf-masters.png`](https://play.pokemonshowdown.com/sprites/trainers/leaf-masters.png) | Trainer shown in the title scene and prototype journal |
| `assets/trainers/brendan/sprite.png` | [`brendan.png`](https://play.pokemonshowdown.com/sprites/trainers/brendan.png) | Retained trainer alternative |
| `assets/trainers/trainer.png` | Same source as `assets/trainers/leaf/sprite.png` | Byte-for-byte local alias for the initial controller contract |

## Overworld terrain and walking characters

The interactive canvas world uses original Pokémon Emerald terrain data distributed by [pret/pokeemerald](https://github.com/pret/pokeemerald), plus a Rocket character from [pret/pokefirered](https://github.com/pret/pokefirered). Source files were inspected before selecting any crop or animation frame.

| Local file or directory, relative to `rogue/` | Exact upstream source | Processing |
| --- | --- | --- |
| `assets/scenes/emerald-terrain/source.png` | [`data/tilesets/primary/general/tiles.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/data/tilesets/primary/general/tiles.png) | Original indexed terrain atlas |
| `assets/scenes/emerald-metatiles/metatiles.bin` | [`data/tilesets/primary/general/metatiles.bin`](https://raw.githubusercontent.com/pret/pokeemerald/master/data/tilesets/primary/general/metatiles.bin) | Original two-layer metatile definitions |
| `assets/scenes/emerald-palette-00/00.pal` through `emerald-palette-15/15.pal` | [`data/tilesets/primary/general/palettes/00.pal`](https://raw.githubusercontent.com/pret/pokeemerald/master/data/tilesets/primary/general/palettes/00.pal), with the filename varied from `00.pal` through `15.pal` in the same directory | All 16 original JASC palettes |
| `assets/scenes/emerald-metatiles/atlas.png` | Derived from the three terrain inputs above | Reconstructed 512 original 16 × 16 metatiles, honoring tile IDs, original palette indices, horizontal/vertical flips and both tile layers; palette index 0 treated as transparent |
| `assets/scenes/emerald-metatiles/house.png` | Same original atlas and metatile definitions | Assembled observed building tiles in four rows: `8,9,10`; `16,17,18`; `24,25,26`; `32,33,34` |
| `assets/scenes/emerald-tree/source.png` | [`graphics/object_events/pics/misc/cuttable_tree.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/graphics/object_events/pics/misc/cuttable_tree.png) | Original 16 × 16 object frames; local `sprite.png` makes original background palette index 0 transparent |
| `assets/scenes/emerald-water/source.png` | [`data/tilesets/primary/general/anim/water/0.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/data/tilesets/primary/general/anim/water/0.png) | Original water animation graphic |
| `assets/scenes/emerald-loot-bag/source.png` | [`graphics/object_events/pics/misc/birchs_bag.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/graphics/object_events/pics/misc/birchs_bag.png) | Original 16 × 16 field loot object; local `sprite.png` makes palette index 0 transparent |
| `assets/scenes/emerald-loot-ball/source.png` | [`graphics/object_events/pics/misc/item_ball.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/graphics/object_events/pics/misc/item_ball.png) | Original 16 × 16 field item object; local `sprite.png` makes palette index 0 transparent |
| `assets/trainers/overworld-leaf/source.png` | [`graphics/object_events/pics/people/leaf.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/graphics/object_events/pics/people/leaf.png) | Original nine-frame, 16 × 32 walking sheet; local `sprite.png` makes palette index 0 transparent |
| `assets/trainers/overworld-camper/source.png` | [`graphics/object_events/pics/people/camper.png`](https://raw.githubusercontent.com/pret/pokeemerald/master/graphics/object_events/pics/people/camper.png) | Original walking sheet; local `sprite.png` makes palette index 0 transparent |
| `assets/trainers/overworld-rocket/source.png` | [`graphics/object_events/pics/people/rocket_m.png`](https://raw.githubusercontent.com/pret/pokefirered/master/graphics/object_events/pics/people/rocket_m.png) | Original Rocket walking sheet, preserving original transparency in local `sprite.png` |

`contact-sheet.png`, `detail-top.png`, `objects-inspection.png`, `actors-inspection.png`, `frames-inspection.png`, `palette-inspection.png`, `tree-pieces.png` and files named `*-preview.png` are local inspection aids. Other assembled tree candidates and palette previews in these directories were made while checking the source art; the runtime renderer uses only the explicit files referenced by `rogue/world-hd.js`.

The environment arrangement, paths, bridge planks, moving mist, pollen, leaf particles, lighting, camera motion and interaction highlights are authored rendering code. The terrain, tree, building and human character pixels described above originate from the cited Pokémon source data. This provenance does not assert that those upstream repositories grant independent rights to the game artwork.

## Pokémon creature sprites

Creature front/back PNGs and animated GIFs were acquired by the separate Pokémon asset pipeline. Their sources and coverage are documented in [`../../ASSETS.md`](../../ASSETS.md).

## Artwork rights

Pokémon names, characters and associated artwork belong to their respective rights holders, including Nintendo, Creatures Inc. and GAME FREAK inc. Pokémon Showdown is the source distributor used for the scene and trainer files listed here. The upstream repository's software license must not be treated as a blanket license for all Pokémon artwork. This manifest records file provenance; it does not assert additional artwork permissions or ownership.

The interface layout, CSS framing, route diagram, paper panels, game-state presentation and simple UI marks are implemented in `rogue/style.css` and the local game UI. They are separate from the sourced character and scenic PNGs.
