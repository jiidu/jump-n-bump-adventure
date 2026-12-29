import type { GameEvent } from './events';

const CARROT_POINTS = 10;
const BUMP_POINTS = 100;
const SECRET_POINTS = 500;
const GOAL_POINTS = 1000;

/** Points for an event. Each further bump in a chain is worth one bump more than the last. */
export function pointsFor(event: GameEvent): number {
  switch (event.type) {
    case 'carrot':
      return CARROT_POINTS;
    case 'stomp':
      return BUMP_POINTS * event.chain;
    case 'secret':
      return SECRET_POINTS;
    case 'goal':
      return GOAL_POINTS;
    default:
      return 0;
  }
}
