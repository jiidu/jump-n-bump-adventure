import { describe, expect, it } from 'vitest';
import { createLevel } from '../src/level/level';
import { loadTiledMap } from '../src/level/tiled';

const tileset = {
  name: 'test',
  image: '../images/test.png',
  tilewidth: 16,
  tileheight: 16,
  tilecount: 8,
  columns: 4,
  tiles: [
    { id: 0, properties: [{ name: 'terrain', type: 'string', value: 'solid' }] },
    { id: 1, properties: [{ name: 'terrain', type: 'string', value: 'water' }] },
    { id: 4, type: 'player-spawn' },
    { id: 5, type: 'goal' },
  ],
};

function tileLayer(data: unknown, className = 'collision') {
  return { type: 'tilelayer', name: 'terrain', class: className, data };
}

const objectLayer = {
  type: 'objectgroup',
  name: 'objects',
  objects: [
    { id: 1, gid: 5, type: '', x: 0, y: 16, width: 16, height: 16 },
    { id: 2, gid: 6, type: '', x: 16, y: 16, width: 16, height: 16 },
  ],
};

function mapWith(overrides: object) {
  return {
    orientation: 'orthogonal',
    width: 2,
    height: 2,
    tilewidth: 16,
    tileheight: 16,
    tilesets: [{ firstgid: 1, source: 'tilesets/test.tsj' }],
    layers: [tileLayer([0, 0, 1, 2]), objectLayer],
    ...overrides,
  };
}

function load(map: object, tiles: object = tileset) {
  return loadTiledMap('maps/a.tmj', (url) =>
    Promise.resolve(url === 'maps/a.tmj' ? map : url === 'maps/tilesets/test.tsj' ? tiles : null),
  );
}

describe('loadTiledMap', () => {
  it('resolves tileset images relative to the tileset', async () => {
    const map = await load(mapWith({}));
    expect(map.tilesets[0]!.imageUrl).toBe('maps/images/test.png');
  });

  it('takes object classes from tiles and moves the anchor to the top left corner', async () => {
    const level = createLevel(await load(mapWith({})));
    expect(level.spawn).toMatchObject({ x: 0, y: 0 });
    expect(level.goal).toMatchObject({ x: 16, y: 0 });
  });

  it('reads tile animations', async () => {
    const animation = [
      { tileid: 2, duration: 100 },
      { tileid: 3, duration: 200 },
    ];
    const tiles = [...tileset.tiles, { id: 2, animation }];
    const map = await load(mapWith({}), { ...tileset, tiles });
    expect(map.tilesets[0]!.animationById.get(2)).toEqual([
      { id: 2, duration: 100 },
      { id: 3, duration: 200 },
    ]);
  });

  it('reads the colour of the daylight', async () => {
    const withDaylight = (value: string) =>
      load(mapWith({ properties: [{ name: 'daylight', type: 'color', value }] }));
    expect((await load(mapWith({}))).daylightColour).toEqual([255, 255, 255]);
    expect((await withDaylight('#ff8090c0')).daylightColour).toEqual([128, 144, 192]);
    await expect(withDaylight('blue')).rejects.toThrow(/colour/);
  });

  it('explains how to fix a compressed layer', async () => {
    await expect(load(mapWith({ layers: [tileLayer('eJw=')] }))).rejects.toThrow(/CSV/);
  });

  it('reads which tiles give light', async () => {
    const withLight = (value: string) => {
      const tiles = [...tileset.tiles, { id: 2, properties: [{ name: 'light', value }] }];
      return load(mapWith({}), { ...tileset, tiles });
    };
    expect((await withLight('crystal')).tilesets[0]!.lightById.get(2)).toBe('crystal');
    await expect(withLight('disco')).rejects.toThrow(/disco/);
  });

  it('rejects unknown terrain', async () => {
    const lava = [{ id: 0, properties: [{ name: 'terrain', value: 'lava' }] }];
    await expect(load(mapWith({}), { ...tileset, tiles: lava })).rejects.toThrow(/lava/);
  });

  it('rejects infinite maps and rotated tiles', async () => {
    await expect(load(mapWith({ infinite: true }))).rejects.toThrow(/fixed size/);
    const rotated = tileLayer([0x20000001, 0, 0, 0]);
    await expect(load(mapWith({ layers: [rotated] }))).rejects.toThrow(/rotated/);
  });
});

describe('createLevel', () => {
  it('builds collisions only from collision layers', async () => {
    const scenery = tileLayer([1, 1, 0, 0], '');
    const layers = [scenery, tileLayer([0, 0, 1, 2]), objectLayer];
    const level = createLevel(await load(mapWith({ layers })));
    expect(level.terrainAt(0, 0)).toBe('void');
    expect(level.terrainAt(0, 16)).toBe('solid');
    expect(level.terrainAt(16, 16)).toBe('water');
  });

  it('requires exactly one player spawn', async () => {
    const layers = [tileLayer([0, 0, 1, 2])];
    await expect(load(mapWith({ layers })).then(createLevel)).rejects.toThrow(/player-spawn/);
  });
});
