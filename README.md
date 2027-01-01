# Jump n Bump Adventure

**[Play it in your browser](https://jiidu.github.io/jump-n-bump-adventure/)** (keyboard needed)

![Title screen with the forest of the original game and a choice of four bunnies](docs/choose-your-bunny.png)

A side-scrolling platformer, based on the DOS classic
[Jump 'n Bump](https://en.wikipedia.org/wiki/Jump_%27n_Bump) (1998), which was created by
**Mattias Brynervall** and **Brainchild Design**.

Back in the day, Jump 'n Bump was one of the author's favourite games, played a lot with friends and a
brother. This game is a tribute to it.

The bunnies, the sounds, the music and the feel of the controls come from the original. The large
layered levels are inspired by games like Jazz Jackrabbit and Rayman: a bright forest above, dark caves
below, and several routes, springs and secrets in between. Daylight fades on the way down, and glowing
mushrooms, crystals and waterfalls light the caves.

There are six levels:

1. **Bumpy Woods**: the forest, with the original arena in the middle
2. **Waterfall Valley**: a gentle way down along tall waterfalls among pink blossoms
3. **Crystal Depths**: a dark cave system with a huge cavern
4. **Autumn Heights**: a climb from island to island at sunset
5. **Frozen Hollow**: snow, slippery ice and bottomless pits
6. **Moonlit Burrow**: a night among glowing mushrooms

| | |
| --- | --- |
| ![Jiffy jumping over a lake with waterfalls](docs/lake.png) | ![The original arena as a part of the large level](docs/arena.png) |
| ![Two storeys of an ice cave with crystals](docs/ice-cave.png) | ![A cave pool with a waterfall and glowing mushrooms](docs/cave-pool.png) |
| ![Floating islands in autumn colours at sunset](docs/autumn-heights.png) | ![A snowy ridge with ice blocks over a pit](docs/frozen-hollow.png) |
| ![A lake at night lit by glowing mushrooms](docs/moonlit-burrow.png) | ![Islands with pink blossoms above a lagoon](docs/waterfall-valley.png) |

This is an unofficial fan game and an early alpha version. It is not affiliated with or
endorsed by Brainchild Design.

## Playing

| Key | Action |
| --- | --- |
| Arrows or WASD, Space | Move and jump |
| Shift | Run |
| Left and right, Enter | Choose Dott, Jiffy, Fizz or Mijji before starting |
| Enter, N | Continue from the last checkpoint, or start a new game (on the title screen) |
| P or Esc | Pause |
| R | Restart the level |
| O | Settings: FPS meter, music and sound volume (on the title and pause screens) |
| M | Sound on and off |

Land on the other bunnies to bump them, but watch out: they jump too, and one landing on your head is
enough. Meeting at the same height only shoves both aside. You have three lives per level.

Every bump without touching the ground in between throws you higher and is worth more points.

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
- The title screen shows the version from `package.json`. Raise it for every release to `main` with
  `npm version patch --no-git-tag-version` (0.1.0 becomes 0.1.1).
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
  - `cave`: the back wall of a cave. The sky does not light these tiles, so they get darker the further
    they are from an opening. A map without such a layer is bright everywhere.
  - `foreground`: an image of plants close to the viewer. They stand on the lower edge of the screen and
    sink out of sight when there is no ground.
  - `cover`: hides a secret and fades when the player goes behind it.
  - No class: scenery only.
- **Objects** are placed as tiles from the `objects` tileset: one `player-spawn`, one `goal`, and any
  number of `carrot`, `checkpoint`, `walker`, `hopper` and butterflies. Draw a rectangle with the class
  `secret` around a hidden area, or `leaves`,
  `autumn-leaves`, `petals` or `snow` where they should fall.
- **Seasons:** `forest-terrain` and `scenery` also come with the prefixes `autumn-`, `snowy-` and `blossom-`. The tiles
  are in the same places, so replacing the tileset in Tiled changes the season of a whole level. The
  backgrounds have morning, dusk, winter and night versions.
- **Time of day:** the map property `daylight` (a colour) tints everything the sky lights. With a dark
  colour it is night, and the lights show outside too.
- **Scenery:** the `scenery` tileset has swaying plants, crystals and light. Tile animations made in
  Tiled work in any tileset.
- **Lights:** a tile with the `light` property (`mushroom`, `crystal`, `waterfall` or `ice`) lights its
  surroundings in a cave. Place one behind a wall to hint at a secret. Colours and sizes are in
  `src/view/lighting.ts`.

`npm test` plays through every listed level and fails if the goal, a carrot, a checkpoint or a secret
cannot be reached.

## Credits

**Jump n Bump Adventure** is made by [JP Hakoluoto](https://github.com/jiidu).

**The original Jump 'n Bump** is by Brainchild Design:

- Mattias Brynervall: game and code
- Andreas Brynervall and Martin Magnusson: graphics
- Anders Nilsson: music

This repository is a fork of the [HTML5 port](https://github.com/ennorehling/jump-n-bump) by Enno Rehling
and Graham Helliwell. The original was first ported to Linux by Chuck Mason and later maintained by
Florian Schulze. Everyone who worked on those versions is listed in [original/AUTHORS](original/AUTHORS),
and the original author's words about releasing the source are in
[original/source.txt](original/source.txt).

New art is drawn in the original colours: the carrot, the checkpoint, the goal, the hearts, the water
and waterfalls, the plants and crystals, and the mountain panorama. The carrot sound is made from the
original jump sound.

## License

[GPL-2.0-or-later](LICENSE), like the original.
