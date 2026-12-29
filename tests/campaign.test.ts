import { describe, expect, it } from 'vitest';
import { loadCampaign } from '../src/level/campaign';
import { createLevel, type Point, type Rect } from '../src/level/level';
import { TILE_SIZE, loadTiledMap } from '../src/level/tiled';
import { isBlocking } from '../src/level/terrain';
import { explore } from './helpers/explore';
import { loadPublicJson } from './helpers/maps';

const TOUCH_DISTANCE = 12;
const EXPLORATION_TIMEOUT_MS = 120_000;

const campaign = await loadCampaign('maps/campaign.json', loadPublicJson);

function inTiles({ x, y }: Point): string {
  return `${x / TILE_SIZE},${y / TILE_SIZE}`;
}

describe.each(campaign)('level $title', ({ mapUrl }) => {
  it('places nothing inside walls', async () => {
    const level = createLevel(await loadTiledMap(mapUrl, loadPublicJson));
    const objects = [level.spawn, level.goal, ...level.carrots, ...level.enemies];
    const stuck = [...objects, ...level.checkpoints].filter(({ x, y }) =>
      isBlocking(level.terrainAt(x + TILE_SIZE / 2, y + TILE_SIZE / 2)),
    );
    expect(stuck.map(inTiles)).toEqual([]);
  });

  it(
    'lets the player reach the goal, every carrot, checkpoint and secret',
    async () => {
      const level = createLevel(await loadTiledMap(mapUrl, loadPublicJson));
      const points = new Set<Point>([level.goal, ...level.carrots, ...level.checkpoints]);
      const secrets = new Set<Rect>(level.secrets);
      explore(level, ({ x, y }) => {
        for (const point of points) {
          const isTouching =
            Math.abs(point.x - x) < TOUCH_DISTANCE && Math.abs(point.y - y) < TOUCH_DISTANCE;
          if (isTouching) {
            points.delete(point);
          }
        }
        for (const secret of secrets) {
          const centreX = x + TILE_SIZE / 2 - secret.x;
          const centreY = y + TILE_SIZE / 2 - secret.y;
          if (centreX >= 0 && centreX < secret.width && centreY >= 0 && centreY < secret.height) {
            secrets.delete(secret);
          }
        }
        return points.size + secrets.size === 0;
      });
      expect([...points, ...secrets].map(inTiles)).toEqual([]);
    },
    EXPLORATION_TIMEOUT_MS,
  );
});
