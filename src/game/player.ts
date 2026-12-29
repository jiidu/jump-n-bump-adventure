// The bunny controls, ported from steer_player in the original source. Only running is new:
// large levels need more speed than a single screen did.
import type { Level, Point } from '../level/level';
import { TILE_SIZE } from '../level/tiled';
import type { EmitEvent } from './events';
import {
  BODY_SIZE,
  applyGravity,
  fromFixed,
  moveHorizontally,
  resolveCeiling,
  resolveFloor,
  type Body,
} from './physics';

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  run: boolean;
}

export type PlayerPose = 'stand' | 'walk' | 'jump' | 'fall' | 'sink' | 'float' | 'dead';

const WALK_SPEED = fromFixed(98304);
/** New: 5/3 of the walking speed, which stretches a running jump from four tiles to seven. */
const RUN_SPEED = WALK_SPEED * (5 / 3);
const ACCELERATION = fromFixed(768 * 8);
const TURN_ACCELERATION = fromFixed(1024 * 8);
const FRICTION = fromFixed(16384);
/** On ice every push has an eighth of its usual effect. */
const ICE_GRIP = 1 / 8;

const JUMP_VELOCITY = -fromFixed(280000);
const WATER_JUMP_VELOCITY = -fromFixed(196608);
const SPRING_VELOCITY = -fromFixed(400000);
/** Extra pull while rising after the jump key is released, which makes short hops possible. */
const JUMP_RELEASE_GRAVITY = fromFixed(32768);
const FALL_POSE_VELOCITY = fromFixed(36864);

const BUOYANCY = fromFixed(1536);
const MAX_WATER_SPEED = fromFixed(65536);
const SPLASH_VELOCITY = fromFixed(32768);

const BOUNCE_VELOCITY = -fromFixed(262144);
/** New: each further stomp without landing bounces higher, up to the force of a spring. */
const BOUNCE_VELOCITY_PER_CHAIN = -fromFixed(24576);

const BODY_CENTRE = BODY_SIZE / 2;
const BODY_EDGE = BODY_SIZE - 1;

export const MAX_HEALTH = 3;
const INVULNERABLE_TICKS = 90;
const HURT_VELOCITY_X = 2;
const HURT_VELOCITY_Y = -2.5;

export class Player implements Body {
  x: number;
  y: number;
  velocityX = 0;
  velocityY = 0;
  facingLeft = false;
  pose: PlayerPose = 'stand';
  poseTicks = 0;
  health = MAX_HEALTH;
  invulnerableTicks = 0;
  /** Enemies stomped since last touching the ground. */
  chain = 0;

  private jumpReady = true;
  private canCutJump = false;
  private inWater = false;

  constructor(spawn: Point) {
    this.x = spawn.x;
    this.y = spawn.y;
  }

  update(input: PlayerInput, level: Level, emit: EmitEvent): void {
    this.poseTicks++;
    this.invulnerableTicks = Math.max(0, this.invulnerableTicks - 1);
    this.steer(input, level, emit);
    this.jump(input, level, emit);
    moveHorizontally(this, level);
    this.y += this.velocityY;
    this.bounceOnSpring(level, emit);
    if (resolveCeiling(this, level)) {
      this.setPose('stand');
    }
    this.settle(level, emit);
    if (this.velocityY > FALL_POSE_VELOCITY && !this.inWater) {
      this.setPose('fall');
    }
  }

  bounceOffEnemy(): void {
    const chainVelocity = BOUNCE_VELOCITY + this.chain * BOUNCE_VELOCITY_PER_CHAIN;
    this.chain++;
    this.velocityY = Math.max(SPRING_VELOCITY, Math.min(-this.velocityY, chainVelocity));
    this.canCutJump = true;
    this.setPose('jump');
  }

  hurt(fromX: number): void {
    this.health--;
    this.invulnerableTicks = INVULNERABLE_TICKS;
    this.velocityX = this.x < fromX ? -HURT_VELOCITY_X : HURT_VELOCITY_X;
    this.velocityY = HURT_VELOCITY_Y;
    this.canCutJump = false;
  }

  die(): void {
    this.health = 0;
    this.setPose('dead');
  }

  respawn(point: Point): void {
    this.x = point.x;
    this.y = point.y;
    this.velocityX = 0;
    this.velocityY = 0;
    this.health = MAX_HEALTH;
    this.invulnerableTicks = INVULNERABLE_TICKS;
    this.chain = 0;
    this.inWater = false;
    this.setPose('stand');
  }

  private setPose(pose: PlayerPose): void {
    if (this.pose !== pose) {
      this.pose = pose;
      this.poseTicks = 0;
    }
  }

  private terrainBelow(level: Level) {
    const x = Math.floor(this.x);
    const y = Math.floor(this.y) + BODY_SIZE;
    return {
      left: level.terrainAt(x, y),
      centre: level.terrainAt(x + BODY_CENTRE, y),
      right: level.terrainAt(x + BODY_EDGE, y),
    };
  }

  private steer(input: PlayerInput, level: Level, emit: EmitEvent): void {
    // Pressing both ways keeps the current direction instead of stopping.
    if (input.left && !(input.right && !this.facingLeft)) {
      this.push(-1, input.run, level, emit);
    } else if (input.right) {
      this.push(1, input.run, level, emit);
    } else {
      this.applyFriction(level, emit);
      if (this.pose === 'walk') {
        this.setPose('stand');
      }
    }
  }

  private push(direction: -1 | 1, isRunning: boolean, level: Level, emit: EmitEvent): void {
    const below = this.terrainBelow(level);
    const isOnIce =
      below.centre === 'ice' ||
      (below.left !== 'solid' && below.right === 'ice') ||
      (below.left === 'ice' && below.right !== 'solid');
    const grip = isOnIce ? ICE_GRIP : 1;
    const isTurning = this.velocityX * direction < 0;
    const acceleration = (isTurning ? TURN_ACCELERATION : ACCELERATION) * grip;
    const topSpeed = isRunning ? RUN_SPEED : WALK_SPEED;
    const speed = this.velocityX * direction;

    if (isTurning && !this.inWater && below.centre === 'solid') {
      emit({ type: 'skid', x: this.x, y: this.y });
    }
    // Letting go of run slows down gradually, so a running jump keeps its speed for a while.
    const newSpeed =
      speed > topSpeed
        ? Math.max(topSpeed, speed - ACCELERATION * grip)
        : Math.min(topSpeed, speed + acceleration);
    this.velocityX = newSpeed * direction;
    this.facingLeft = direction < 0;
    if (this.pose === 'stand') {
      this.setPose('walk');
    }
  }

  private applyFriction(level: Level, emit: EmitEvent): void {
    const below = this.terrainBelow(level);
    const grips = (terrain: string) => terrain === 'solid' || terrain === 'spring';
    const hasGrip =
      grips(below.centre) ||
      (grips(below.left) && below.right !== 'ice') ||
      (below.left !== 'ice' && grips(below.right));
    if (!hasGrip || this.velocityX === 0) {
      return;
    }
    const speed = Math.max(0, Math.abs(this.velocityX) - FRICTION);
    this.velocityX = Math.sign(this.velocityX) * speed;
    if (speed > 0 && below.centre === 'solid') {
      emit({ type: 'skid', x: this.x, y: this.y });
    }
  }

  private jump(input: PlayerInput, level: Level, emit: EmitEvent): void {
    if (!input.jump) {
      this.jumpReady = true;
      if (!this.inWater && this.velocityY < 0 && this.canCutJump) {
        this.velocityY = Math.min(0, this.velocityY + JUMP_RELEASE_GRAVITY);
      }
      return;
    }
    if (!this.jumpReady) {
      return;
    }
    const below = this.terrainBelow(level);
    const canPushOff = [below.left, below.right].some((kind) => kind === 'solid' || kind === 'ice');
    if (canPushOff) {
      this.takeOff(JUMP_VELOCITY, emit);
    } else if (this.isAtWaterSurface(level)) {
      this.takeOff(WATER_JUMP_VELOCITY, emit);
    }
  }

  private takeOff(velocityY: number, emit: EmitEvent): void {
    this.velocityY = velocityY;
    this.inWater = false;
    this.jumpReady = false;
    this.canCutJump = true;
    this.setPose('jump');
    emit({ type: 'jump', x: this.x, y: this.y });
  }

  private isAtWaterSurface(level: Level): boolean {
    const edges = [Math.floor(this.x), Math.floor(this.x) + BODY_EDGE];
    const centreY = Math.floor(this.y) + BODY_CENTRE;
    return (
      edges.some((x) => level.terrainAt(x, centreY - 1) === 'void') &&
      edges.some((x) => level.terrainAt(x, centreY) === 'water')
    );
  }

  private bounceOnSpring(level: Level, emit: EmitEvent): void {
    const x = Math.floor(this.x);
    const y = Math.floor(this.y) + BODY_EDGE;
    const left = level.terrainAt(x, y);
    const right = level.terrainAt(x + BODY_EDGE, y);
    let springX: number | undefined;
    if (level.terrainAt(x + BODY_CENTRE, y) === 'spring') {
      springX = x + BODY_CENTRE;
    } else if (left === 'spring' && right !== 'solid') {
      springX = x;
    } else if (left !== 'solid' && right === 'spring') {
      springX = x + BODY_EDGE;
    }
    if (springX === undefined) {
      return;
    }
    this.y = Math.floor(this.y / TILE_SIZE) * TILE_SIZE;
    this.velocityY = SPRING_VELOCITY;
    this.jumpReady = false;
    this.canCutJump = false;
    this.chain = 0;
    this.setPose('jump');
    const tileStart = (position: number) => Math.floor(position / TILE_SIZE) * TILE_SIZE;
    emit({ type: 'spring', x: tileStart(springX), y: tileStart(y) });
  }

  /** Decides what holds the bunny up: water, ground or nothing. */
  private settle(level: Level, emit: EmitEvent): void {
    const centreX = Math.floor(this.x) + BODY_CENTRE;
    const centreY = Math.max(0, Math.floor(this.y)) + BODY_CENTRE;
    if (level.terrainAt(centreX, centreY) === 'water') {
      this.floatInWater(level, emit);
    } else if (resolveFloor(this, level)) {
      this.inWater = false;
      this.chain = 0;
      if (this.pose !== 'walk') {
        this.setPose('stand');
      }
    } else if (this.inWater) {
      // Bob at the surface instead of being thrown out of the water.
      this.y = Math.floor(this.y) + 1;
      this.velocityY = 0;
      this.inWater = false;
    } else {
      applyGravity(this);
    }
  }

  private floatInWater(level: Level, emit: EmitEvent): void {
    this.chain = 0;
    if (!this.inWater) {
      this.inWater = true;
      this.setPose('sink');
      if (this.velocityY >= SPLASH_VELOCITY) {
        const surfaceY = Math.floor(this.y / TILE_SIZE) * TILE_SIZE + BODY_EDGE;
        emit({ type: 'splash', x: this.x + BODY_CENTRE, y: surfaceY });
      }
    }
    this.velocityY -= BUOYANCY;
    if (this.velocityY < 0) {
      this.setPose('float');
    }
    this.velocityY = Math.max(-MAX_WATER_SPEED, Math.min(MAX_WATER_SPEED, this.velocityY));
    resolveFloor(this, level);
  }
}
