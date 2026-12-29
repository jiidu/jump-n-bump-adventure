import type { EnemyKind, EnemySpawn, Level, Point } from '../level/level';
import { isBlocking } from '../level/terrain';
import { TILE_SIZE } from '../level/tiled';
import {
  BODY_SIZE,
  GRAVITY,
  applyGravity,
  fromFixed,
  isStanding,
  moveHorizontally,
  resolveCeiling,
  resolveFloor,
  type Body,
} from './physics';

interface Temperament {
  walkSpeed: number;
  chaseSpeed: number;
  jumpVelocity: number;
  /** Chances per tick to jump while standing on the ground. */
  strollJumpChance: number;
  attackJumpChance: number;
  /** Runs from a player right above, like the computer players of the original. */
  isCautious: boolean;
}

const TEMPERAMENTS: Record<EnemyKind, Temperament> = {
  walker: {
    walkSpeed: 0.5,
    chaseSpeed: 0.9,
    jumpVelocity: -3.7,
    strollJumpChance: 0.008,
    attackJumpChance: 0.05,
    isCautious: false,
  },
  hopper: {
    walkSpeed: 0.6,
    chaseSpeed: 1.1,
    // As high as the player jumps.
    jumpVelocity: -fromFixed(280000),
    strollJumpChance: 0.03,
    attackJumpChance: 0.09,
    isCautious: true,
  },
};

const SIGHT_X = 110;
const SIGHT_Y = 56;
const ATTACK_RANGE_X = 56;
/** Distance at which the original's computer players flee from a bunny above them. */
const DANGER_RANGE = 32;
/** Closer than this the direction stays, which prevents nervous turning back and forth. */
const SAME_COLUMN_PX = 4;
/** How far below its take-off height an enemy accepts to land. */
const MAX_DROP_ROWS = 3;
const SHOVED_TICKS = 20;
const SHOVED_SPEED = 1.5;

export class Enemy implements Body {
  readonly kind: EnemyKind;
  x: number;
  y: number;
  velocityX = 0;
  velocityY = 0;
  facingLeft = true;
  isOnGround = false;
  ticks = 0;
  private shovedTicks = 0;
  private isBlocked = false;

  constructor(spawn: EnemySpawn) {
    this.kind = spawn.kind;
    this.x = spawn.x;
    this.y = spawn.y;
  }

  update(level: Level, players: Point[], random: () => number): void {
    this.ticks++;
    this.shovedTicks = Math.max(0, this.shovedTicks - 1);
    if (this.isOnGround && this.shovedTicks === 0) {
      const target = players.find((player) => this.canSee(player));
      if (target) {
        this.hunt(target, level, random);
      } else {
        this.stroll(level, random);
      }
    }
    this.isBlocked = moveHorizontally(this, level);
    this.y += this.velocityY;
    resolveCeiling(this, level);
    this.isOnGround = resolveFloor(this, level) || isStanding(this, level);
    if (this.isOnGround) {
      this.velocityY = 0;
    } else {
      applyGravity(this);
    }
  }

  bounceOff(velocityY: number): void {
    this.velocityY = velocityY;
    this.isOnGround = false;
  }

  /** Pushes the enemy aside after bumping into someone at the same height. */
  shove(direction: -1 | 1): void {
    this.velocityX = direction * SHOVED_SPEED;
    this.shovedTicks = SHOVED_TICKS;
  }

  private get temperament(): Temperament {
    return TEMPERAMENTS[this.kind];
  }

  private canSee(player: Point): boolean {
    return Math.abs(player.x - this.x) < SIGHT_X && Math.abs(player.y - this.y) < SIGHT_Y;
  }

  private hunt(target: Point, level: Level, random: () => number): void {
    const { chaseSpeed, attackJumpChance, isCautious } = this.temperament;
    const distanceX = target.x - this.x;
    const heightAbove = this.y - target.y;
    const isInDanger =
      heightAbove > 0 && heightAbove < DANGER_RANGE && Math.abs(distanceX) < DANGER_RANGE;
    const isFleeing = isCautious && isInDanger;
    if (Math.abs(distanceX) > SAME_COLUMN_PX) {
      this.facingLeft = distanceX < 0 !== isFleeing;
    }
    this.run(chaseSpeed, level);

    const canAttack = !isFleeing && Math.abs(distanceX) < ATTACK_RANGE_X;
    if (canAttack && random() < attackJumpChance) {
      // Aim to come down on top of the target.
      const speed = Math.min(chaseSpeed, Math.abs(distanceX) / this.airborneTicks);
      this.jump(speed, level);
    } else if (this.isBlocked) {
      this.jump(chaseSpeed, level);
    }
  }

  private stroll(level: Level, random: () => number): void {
    const { walkSpeed, strollJumpChance } = this.temperament;
    if (this.isBlocked || !this.hasGroundAhead(level)) {
      this.facingLeft = !this.facingLeft;
    }
    this.run(walkSpeed, level);
    if (random() < strollJumpChance) {
      this.jump(walkSpeed, level);
    }
  }

  private get direction(): -1 | 1 {
    return this.facingLeft ? -1 : 1;
  }

  /** Time from take-off until coming back to the same height. */
  private get airborneTicks(): number {
    return (2 * Math.abs(this.temperament.jumpVelocity)) / GRAVITY;
  }

  private run(speed: number, level: Level): void {
    this.velocityX = this.hasGroundAhead(level) ? speed * this.direction : 0;
  }

  private jump(speed: number, level: Level): void {
    const landingX = this.x + this.direction * speed * this.airborneTicks;
    const isSafe = canLandAt(level, landingX, this.y);
    this.velocityX = isSafe ? speed * this.direction : 0;
    this.velocityY = this.temperament.jumpVelocity;
    this.isOnGround = false;
  }

  private hasGroundAhead(level: Level): boolean {
    const aheadX = this.facingLeft ? this.x - 1 : this.x + BODY_SIZE;
    return isBlocking(level.terrainAt(aheadX, this.y + BODY_SIZE));
  }
}

/** Keeps enemies from jumping into water or pits. Walls are fine: they just stop the jump. */
function canLandAt(level: Level, x: number, y: number): boolean {
  const centreX = x + BODY_SIZE / 2;
  for (let row = 0; row <= MAX_DROP_ROWS; row++) {
    const terrain = level.terrainAt(centreX, y + BODY_SIZE + row * TILE_SIZE);
    if (isBlocking(terrain)) {
      return true;
    }
    if (terrain === 'water') {
      return false;
    }
  }
  return false;
}
