import type { EnemyKind } from '../level/level';

/** Things that happened during a tick. Sounds and effects react to these, the rules do not. */
export type GameEvent =
  | { type: 'jump'; x: number; y: number }
  | { type: 'spring'; x: number; y: number }
  | { type: 'splash'; x: number; y: number }
  | { type: 'skid'; x: number; y: number }
  | { type: 'carrot'; x: number; y: number }
  | { type: 'checkpoint'; x: number; y: number }
  | { type: 'secret'; x: number; y: number }
  | { type: 'stomp'; x: number; y: number; kind: EnemyKind; chain: number }
  | { type: 'death'; x: number; y: number }
  | { type: 'game-over'; x: number; y: number }
  | { type: 'goal'; x: number; y: number };

export type EmitEvent = (event: GameEvent) => void;
