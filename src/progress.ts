import { BUNNIES, type Bunny } from './data/bunnies';
import type { Point } from './level/level';

/** Where the player left off, so that the game can go on from there later. */
export interface Progress {
  /** The map identifies the level, because its place in the campaign may change. */
  mapUrl: string;
  bunny: Bunny;
  /** The last checkpoint touched; missing at the start of a level. */
  checkpoint?: Point;
}

function parseCheckpoint(value: unknown): Point | undefined {
  const { x, y } = (value ?? {}) as Partial<Record<keyof Point, unknown>>;
  return typeof x === 'number' && typeof y === 'number' ? { x, y } : undefined;
}

/** Returns undefined if nothing usable is stored or the level does not exist any more. */
export function parseProgress(stored: unknown, mapUrls: string[]): Progress | undefined {
  const source = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<
    Record<keyof Progress, unknown>
  >;
  const mapUrl = mapUrls.find((url) => url === source.mapUrl);
  if (!mapUrl) {
    return undefined;
  }
  const bunny = BUNNIES.find((name) => name === source.bunny) ?? BUNNIES[0];
  return { mapUrl, bunny, checkpoint: parseCheckpoint(source.checkpoint) };
}
