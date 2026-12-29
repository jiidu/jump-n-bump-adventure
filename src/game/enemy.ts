import type { EnemyKind, EnemySpawn, Level } from '../level/level';
import {
  BODY_SIZE,
  applyGravity,
  isStanding,
  moveHorizontally,
  resolveCeiling,
  resolveFloor,
  type Body,
} from './physics';
import { isBlocking } from '../level/terrain';

const WALKER_SPEED = 0.5;
const HOPPER_SPEED = 0.8;
const HOPPER_JUMP_VELOCITY = -3.2;
const HOPPER_REST_TICKS = 150;

export class Enemy implements Body {
  readonly kind: EnemyKind;
  x: number;
  y: number;
  velocityX = 0;
  velocityY = 0;
  facingLeft = true;
  isOnGround = false;
  ticks = 0;
  private restTicks = HOPPER_REST_TICKS;

  constructor(spawn: EnemySpawn) {
    this.kind = spawn.kind;
    this.x = spawn.x;
    this.y = spawn.y;
  }

  update(level: Level): void {
    this.ticks++;
    if (this.kind === 'walker') {
      this.walk(level);
    } else {
      this.hop();
    }
    const direction = this.facingLeft ? -1 : 1;
    if (moveHorizontally(this, level)) {
      this.facingLeft = direction > 0;
    }
    this.y += this.velocityY;
    resolveCeiling(this, level);
    this.isOnGround = resolveFloor(this, level) || isStanding(this, level);
    if (this.isOnGround) {
      this.velocityY = 0;
    } else {
      applyGravity(this);
    }
  }

  private walk(level: Level): void {
    if (this.isOnGround) {
      const aheadX = this.facingLeft ? this.x - 1 : this.x + BODY_SIZE;
      if (!isBlocking(level.terrainAt(aheadX, this.y + BODY_SIZE))) {
        this.facingLeft = !this.facingLeft;
      }
    }
    this.velocityX = this.facingLeft ? -WALKER_SPEED : WALKER_SPEED;
  }

  /** Hops back and forth between two spots, resting in between. */
  private hop(): void {
    if (!this.isOnGround) {
      return;
    }
    this.velocityX = 0;
    this.restTicks--;
    if (this.restTicks <= 0) {
      this.restTicks = HOPPER_REST_TICKS;
      this.facingLeft = !this.facingLeft;
      this.velocityX = this.facingLeft ? -HOPPER_SPEED : HOPPER_SPEED;
      this.velocityY = HOPPER_JUMP_VELOCITY;
    }
  }
}
