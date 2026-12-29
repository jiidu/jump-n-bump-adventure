import type { Level, Point, Rect } from '../level/level';
import { Enemy } from './enemy';
import type { EmitEvent, GameEvent } from './events';
import { BODY_SIZE } from './physics';
import { BOUNCE_VELOCITY, Player, type PlayerInput } from './player';
import { pointsFor } from './scoring';

/** Two bunnies touch when closer than this on both axes, as in the original. */
const TOUCH_DISTANCE = 12;
/** The upper bunny wins when it is more than this many pixels higher, as in the original. */
const STOMP_HEIGHT = 5;
const RESPAWN_TICKS = 70;
export const MAX_LIVES = 3;

function touches(first: Point, second: Point): boolean {
  return (
    Math.abs(first.x - second.x) < TOUCH_DISTANCE && Math.abs(first.y - second.y) < TOUCH_DISTANCE
  );
}

function contains(rect: Rect, point: Point): boolean {
  const x = point.x + BODY_SIZE / 2;
  const y = point.y + BODY_SIZE / 2;
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

/** The complete state of a level in progress. Knows nothing about drawing, sound or keys. */
export class World {
  /** A list, because local co-op is planned; for now it holds one player. */
  players: Player[];
  enemies: Enemy[];
  readonly remainingCarrots: Set<Point>;
  readonly foundSecrets = new Set<Rect>();
  activeCheckpoint: Point | undefined;
  isComplete = false;
  /** Shared by all players. */
  lives = MAX_LIVES;
  isGameOver = false;
  ticks = 0;
  score = 0;
  private events: GameEvent[] = [];
  private readonly emit: EmitEvent = (event) => {
    this.events.push(event);
    this.score += pointsFor(event);
  };

  constructor(
    readonly level: Level,
    private readonly random: () => number = Math.random,
  ) {
    this.players = [new Player(level.spawn)];
    this.enemies = level.enemies.map((spawn) => new Enemy(spawn));
    this.remainingCarrots = new Set(level.carrots);
  }

  get collectedCarrots(): number {
    return this.level.carrots.length - this.remainingCarrots.size;
  }

  /** Advances the game by one tick and returns what happened. */
  /** Starts from a checkpoint reached earlier, if the level still has one in that place. */
  continueFrom({ x, y }: Point): void {
    const checkpoint = this.level.checkpoints.find((other) => other.x === x && other.y === y);
    if (checkpoint) {
      this.activeCheckpoint = checkpoint;
      this.players = this.players.map(() => new Player(checkpoint));
    }
  }

  update(inputs: PlayerInput[]): GameEvent[] {
    this.events = [];
    if (this.isComplete || this.isGameOver) {
      return this.events;
    }
    this.ticks++;
    const livePlayers = this.players.filter((player) => player.pose !== 'dead');
    this.enemies.forEach((enemy) => enemy.update(this.level, livePlayers, this.random));
    this.players.forEach((player, index) => {
      if (player.pose === 'dead') {
        this.waitForRespawn(player);
        return;
      }
      const input = inputs[index] ?? { left: false, right: false, jump: false, run: false };
      player.update(input, this.level, this.emit);
      if (this.isStomped(player) || player.y > this.level.heightPx) {
        player.die();
        this.lives--;
        this.emit({ type: 'death', x: player.x, y: player.y });
        return;
      }
      this.visitObjects(player);
    });
    return this.events;
  }

  private waitForRespawn(player: Player): void {
    player.poseTicks++;
    if (player.poseTicks < RESPAWN_TICKS) {
      return;
    }
    if (this.lives > 0) {
      player.respawn(this.activeCheckpoint ?? this.level.spawn);
    } else {
      this.isGameOver = true;
      this.emit({ type: 'game-over', x: player.x, y: player.y });
    }
  }

  /**
   * Settles meetings with enemies as in the original: whoever is clearly higher bumps the other,
   * and at the same height both are shoved aside. Returns whether the player was bumped.
   */
  private isStomped(player: Player): boolean {
    const enemy = this.enemies.find((candidate) => touches(player, candidate));
    if (!enemy) {
      return false;
    }
    const heightAboveEnemy = enemy.y - player.y;
    if (heightAboveEnemy > STOMP_HEIGHT) {
      this.stomp(player, enemy);
      return false;
    }
    if (heightAboveEnemy < -STOMP_HEIGHT) {
      enemy.bounceOff(BOUNCE_VELOCITY);
      return player.invulnerableTicks === 0;
    }
    const isPlayerLeft = player.x < enemy.x;
    player.shove(isPlayerLeft ? -1 : 1);
    enemy.shove(isPlayerLeft ? 1 : -1);
    return false;
  }

  private stomp(player: Player, enemy: Enemy): void {
    this.enemies = this.enemies.filter((other) => other !== enemy);
    player.bounceOffEnemy();
    this.emit({ type: 'stomp', x: enemy.x, y: enemy.y, kind: enemy.kind, chain: player.chain });
  }

  private visitObjects(player: Player): void {
    for (const carrot of this.remainingCarrots) {
      if (touches(player, carrot)) {
        this.remainingCarrots.delete(carrot);
        this.emit({ type: 'carrot', x: carrot.x, y: carrot.y });
      }
    }
    for (const secret of this.level.secrets) {
      if (!this.foundSecrets.has(secret) && contains(secret, player)) {
        this.foundSecrets.add(secret);
        this.emit({ type: 'secret', x: player.x, y: player.y });
      }
    }
    const checkpoint = this.level.checkpoints.find((candidate) => touches(player, candidate));
    if (checkpoint && checkpoint !== this.activeCheckpoint) {
      this.activeCheckpoint = checkpoint;
      this.emit({ type: 'checkpoint', x: checkpoint.x, y: checkpoint.y });
    }
    if (touches(player, this.level.goal)) {
      this.isComplete = true;
      this.emit({ type: 'goal', x: player.x, y: player.y });
    }
  }
}
