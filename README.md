# Jump n Bump Adventure

Unofficial fan-made side-scrolling platformer based on the DOS classic
[Jump 'n Bump](https://en.wikipedia.org/wiki/Jump_%27n_Bump) by Brainchild Design. The bunnies, the
sounds, the music and the feel of the controls come from the original. The large layered levels are
inspired by games like Jazz Jackrabbit and Rayman: several routes, caves, springs and secrets.

This is an early prototype with one level. It is not affiliated with or endorsed by Brainchild Design.

## Playing

| Key | Action |
| --- | --- |
| Arrows or WASD, Space | Move and jump |
| Shift | Run |
| Left and right, Enter | Choose Dott, Jiffy, Fizz or Mijji before starting |
| P or Esc | Pause |
| R | Restart the level |
| O | Settings: FPS meter, music and sound volume (on the title and pause screens) |
| M | Sound on and off |

Land on the other bunnies to bump them, but watch out: they jump too, and one landing on your head is
enough. Meeting at the same height only shoves both aside. You have three lives per level. Every bump without touching the ground in between throws you
higher and is worth more points.

## Development

Requires Node.js 22 or newer.

```sh
npm install
npm run dev        # play at the address it prints, with live reload
npm test           # unit tests, and a check that every level can be completed
npm run build      # production build in dist/
npm run format     # format the code
```

- `src/level` reads maps, `src/game` holds the rules, `src/view` draws and `src/io` handles keys, sound
  and files. The rules know nothing about drawing or sound; they report events instead.
- `original/` keeps the assets of the original game and its fan levels untouched.
- `npm run tilesets` rebuilds the tilesets, title and font from `original/`. The results are committed,
  so this is only needed after changing `scripts/`.

## Making levels

Levels are made with the free [Tiled](https://www.mapeditor.org/) editor and nothing about them is
hard-coded. Open `jump-n-bump-adventure.tiled-project` in Tiled, then `public/maps/bumpy-woods.tmj`.

To add a level, save a map as `.tmj` in `public/maps` and list it in `public/maps/campaign.json`.

- **Map:** orthogonal, 16x16 tiles, fixed size, tile layer format CSV. Tiles can be flipped, not rotated.
- **Layers** are drawn in their order in Tiled. Parallax, opacity, offsets and repeating image layers
  work as they look in the editor. Bunnies appear at the first object layer.
- **Layer classes:**
  - `collision`: the tiles affect movement according to their `terrain` property (`solid`, `water`,
    `ice` or `spring`). Several layers can have it; the topmost terrain wins.
  - `cover`: hides a secret and fades when the player goes behind it.
  - No class: scenery only.
- **Objects** are placed as tiles from the `objects` tileset: one `player-spawn`, one `goal`, and any
  number of `carrot`, `checkpoint`, `walker`, `hopper` and butterflies. Draw a rectangle with the class
  `secret` around a hidden area, or `leaves` where leaves should fall.
- **Scenery:** the `scenery` tileset has swaying plants, crystals and light. Tile animations made in
  Tiled work in any tileset.

`npm test` plays through every listed level and fails if the goal, a carrot, a checkpoint or a secret
cannot be reached.

## Credits and license

[GPL-2.0-or-later](LICENSE), like the original. Jump 'n Bump was created by Mattias Brynervall, with
graphics by Andreas Brynervall and Martin Magnusson and music by Anders Nilsson. Everyone who worked on
the later versions is listed in [original/AUTHORS](original/AUTHORS). This repository is a fork of the
[HTML5 port](https://github.com/ennorehling/jump-n-bump) by Enno Rehling and Graham Helliwell.

New art is drawn in the original colours: the carrot, the checkpoint, the goal, the hearts, the water
and waterfalls, the plants and crystals, and the mountain panorama. The carrot sound is made from the
original jump sound.
