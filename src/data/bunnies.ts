import type { EnemyKind } from '../level/level';
import { FRAMES_PER_BUNNY, FRAMES_PER_DIRECTION } from './animations';

/** The bunnies of the original game, in the order of its sprite sheet and score panels. */
export const BUNNIES = ['Dott', 'Jiffy', 'Fizz', 'Mijji'] as const;
export type Bunny = (typeof BUNNIES)[number];

/** Which bunny plays which part. */
export type Cast = Record<EnemyKind | 'player', Bunny>;

/** Lets the player be any bunny while the enemies always look different from it. */
export function createCast(player: Bunny): Cast {
  const standIn = 'Dott';
  return {
    player,
    walker: player === 'Mijji' ? standIn : 'Mijji',
    hopper: player === 'Fizz' ? standIn : 'Fizz',
  };
}

export function bunnyIndex(bunny: Bunny): number {
  return BUNNIES.indexOf(bunny);
}

export function bunnySprite(bunny: Bunny, image: number, facingLeft: boolean): number {
  const direction = facingLeft ? FRAMES_PER_DIRECTION : 0;
  return bunnyIndex(bunny) * FRAMES_PER_BUNNY + direction + image;
}
