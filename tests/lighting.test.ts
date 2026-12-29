import { describe, expect, it } from 'vitest';
import { computeDaylight } from '../src/level/daylight';
import { TILE_SIZE, type TileLayer, type TiledMap } from '../src/level/tiled';
import { drawLevel } from './helpers/maps';

/** In the drawing, c is open cave, # ground and . open sky. */
function daylightOf(rows: string[], caveClass = 'cave'): number[] {
  const cave: TileLayer = {
    kind: 'tiles',
    name: 'cave wall',
    className: caveClass,
    opacity: 1,
    parallaxX: 1,
    parallaxY: 1,
    offsetX: 0,
    offsetY: 0,
    gids: [...rows.join('')].map((symbol) => (symbol === 'c' ? 1 : 0)),
  };
  const size = { columns: rows[0]!.length, rows: rows.length, tileSize: TILE_SIZE };
  const map: TiledMap = {
    ...size,
    tilesets: [],
    layers: [cave],
    daylightColour: [255, 255, 255],
  };
  return computeDaylight(map, drawLevel(rows));
}

describe('computeDaylight', () => {
  it('leaves the surface fully lit', () => {
    const daylight = daylightOf(['....', '####', '#cc#', '####']);
    expect(daylight.slice(0, 8)).toEqual(new Array(8).fill(1));
  });

  it('keeps a closed cave dark even under thin ground', () => {
    const daylight = daylightOf(['....', '####', '#cc#', '####']);
    expect(daylight[9]).toBe(0);
  });

  it('fades down a shaft and faster along the cave', () => {
    const daylight = daylightOf([
      '.......',
      ...new Array(8).fill('#c#####'),
      '#ccccc#',
      '#######',
    ])!;
    const cell = (column: number, row: number) => daylight[row * 7 + column]!;
    expect(cell(1, 9)).toBeLessThan(cell(1, 5));
    expect(cell(5, 9)).toBeLessThan(cell(1, 9) - 4 * (cell(1, 8) - cell(1, 9)));
  });

  it('does not reveal a covered secret with a dark patch', () => {
    const daylight = daylightOf(['....', '####', '#cc#', '####'], 'cover');
    expect(daylight[9]).toBe(daylight[8]);
  });
});
