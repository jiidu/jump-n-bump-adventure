import { readFile } from 'node:fs/promises';
import { Level } from '../../src/level/level';
import type { Terrain } from '../../src/level/terrain';
import { TILE_SIZE, type JsonLoader } from '../../src/level/tiled';

const TERRAIN_BY_SYMBOL: Record<string, Terrain> = {
  '.': 'void',
  '#': 'solid',
  '~': 'water',
  '=': 'ice',
  s: 'spring',
};

/** Builds a level from a drawing: # solid, ~ water, = ice, s spring, P player, G goal. */
export function drawLevel(rows: string[], extras: Partial<Level> = {}): Level {
  const symbols = rows.join('');
  const columns = rows[0]!.length;
  const find = (symbol: string) => {
    const index = symbols.indexOf(symbol);
    return { x: (index % columns) * TILE_SIZE, y: Math.floor(index / columns) * TILE_SIZE };
  };
  return new Level(
    columns,
    rows.length,
    [...symbols].map((symbol) => TERRAIN_BY_SYMBOL[symbol] ?? 'void'),
    find('P'),
    symbols.includes('G') ? find('G') : { x: -1000, y: -1000 },
    extras.enemies,
    extras.carrots,
    extras.checkpoints,
    extras.secrets,
  );
}

export const loadPublicJson: JsonLoader = async (url) =>
  JSON.parse(await readFile(`public/${url}`, 'utf8')) as unknown;
