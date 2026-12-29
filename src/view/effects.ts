// Particles and butterflies. They follow the original's movement but never affect the rules.
import {
  BUNNY_INDEX,
  FIRST_FUR_IMAGE,
  FLESH_IMAGES,
  FUR_DIRECTIONS,
  OBJECT_ANIMATIONS,
  SPRING_ANIMATION,
  animationLength,
  imageAt,
  type Animation,
} from '../data/animations';
import type { GameEvent } from '../game/events';
import { fromFixed } from '../game/physics';
import type { ButterflyKind, ButterflySpawn, EnemyKind, Level, Point } from '../level/level';
import { isBlocking } from '../level/terrain';
import type { SpriteSheet } from './sprites';

type Random = () => number;

interface MovingPoint extends Point {
  velocityX: number;
  velocityY: number;
}

interface AnimatedParticle extends MovingPoint {
  animation: Animation;
  ticks: number;
}

interface Debris extends MovingPoint {
  image: number;
  isFur: boolean;
}

interface Butterfly extends MovingPoint {
  kind: ButterflyKind;
  home: Point;
  accelerationX: number;
  accelerationY: number;
  ticks: number;
}

const ENEMY_BUNNIES: Record<EnemyKind, number> = {
  walker: BUNNY_INDEX.mijji,
  hopper: BUNNY_INDEX.fizz,
};

const DEBRIS_GRAVITY = fromFixed(3072);
const DEBRIS_MAX_FALL_SPEED = fromFixed(196608);
const DEBRIS_MAX_SPEED = 1.5;
/** Number of pieces per kind in the original: six tufts of fur, then the four flesh sprites. */
const FUR_COUNT = 6;
const FLESH_COUNTS = [6, 6, 8, 10];

const BUTTERFLY_MAX_ACCELERATION = fromFixed(1024);
const BUTTERFLY_MAX_SPEED = fromFixed(32768);
const BUTTERFLY_ROAMING_PX = 40;

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}

export class Effects {
  private particles: AnimatedParticle[] = [];
  private debris: Debris[] = [];
  private readonly butterflies: Butterfly[];
  /** Ticks since each spring was last used, keyed by its position. */
  private readonly springTicks = new Map<string, number>();

  constructor(
    private readonly level: Level,
    private readonly random: Random = Math.random,
  ) {
    this.butterflies = level.butterflies.map((spawn) => this.createButterfly(spawn));
  }

  react(event: GameEvent): void {
    switch (event.type) {
      case 'spring':
        this.springTicks.set(`${event.x},${event.y}`, 0);
        break;
      case 'splash':
        this.addParticle(OBJECT_ANIMATIONS.splash, event.x, event.y, 0);
        break;
      case 'skid':
        this.addSmoke(event.x + 2 + this.random() * 9, event.y + 13 + this.random() * 5);
        break;
      case 'carrot':
        for (let count = 0; count < 4; count++) {
          this.addSmoke(event.x + 3 + this.random() * 10, event.y + 4 + this.random() * 8);
        }
        break;
      case 'stomp':
        this.addGore(event.x, event.y, ENEMY_BUNNIES[event.kind]);
        break;
      case 'death':
        this.addGore(event.x, event.y, BUNNY_INDEX.dott);
        break;
    }
  }

  update(): void {
    for (const particle of this.particles) {
      particle.ticks++;
      particle.x += particle.velocityX;
      particle.y += particle.velocityY;
    }
    this.particles = this.particles.filter(
      ({ ticks, animation }) => ticks < animationLength(animation),
    );
    this.debris = this.debris.filter((piece) => this.moveDebris(piece));
    this.butterflies.forEach((butterfly) => this.moveButterfly(butterfly));
    this.springTicks.forEach((ticks, key) => this.springTicks.set(key, ticks + 1));
  }

  draw(context: CanvasRenderingContext2D, sprites: SpriteSheet): void {
    for (const spring of this.level.springs) {
      const ticks = this.springTicks.get(`${spring.x},${spring.y}`) ?? Infinity;
      sprites.draw(context, imageAt(SPRING_ANIMATION, ticks), spring.x, spring.y);
    }
    for (const { animation, ticks, x, y } of this.particles) {
      sprites.draw(context, imageAt(animation, ticks), x, y);
    }
    for (const { image, isFur, x, y, velocityX, velocityY } of this.debris) {
      const angle = Math.atan2(velocityY, velocityX) / (2 * Math.PI) + 1;
      const direction = isFur ? Math.floor(angle * FUR_DIRECTIONS) % FUR_DIRECTIONS : 0;
      sprites.draw(context, image + direction, x, y);
    }
    for (const { kind, velocityX, ticks, x, y } of this.butterflies) {
      const colour = kind === 'yellow-butterfly' ? 'yellow' : 'pink';
      const animation = OBJECT_ANIMATIONS[`${colour}Butterfly${velocityX < 0 ? 'Left' : 'Right'}`];
      sprites.draw(context, imageAt(animation, ticks), x, y);
    }
  }

  private addParticle(animation: Animation, x: number, y: number, velocityY: number): void {
    this.particles.push({ animation, x, y, velocityX: 0, velocityY, ticks: 0 });
  }

  private addSmoke(x: number, y: number): void {
    this.addParticle(OBJECT_ANIMATIONS.smoke, x, y, -0.25 - this.random() * 0.125);
  }

  private addGore(x: number, y: number, bunny: number): void {
    const addPieces = (count: number, image: number, isFur: boolean) => {
      for (let index = 0; index < count; index++) {
        this.debris.push({
          image,
          isFur,
          x: x + 6 + this.random() * 5,
          y: y + 6 + this.random() * 5,
          velocityX: (this.random() * 2 - 1) * DEBRIS_MAX_SPEED,
          velocityY: (this.random() * 2 - 1) * DEBRIS_MAX_SPEED,
        });
      }
    };
    addPieces(FUR_COUNT, FIRST_FUR_IMAGE + bunny * FUR_DIRECTIONS, true);
    FLESH_IMAGES.forEach((image, index) => addPieces(FLESH_COUNTS[index]!, image, false));
  }

  /** Returns whether the piece is still flying. */
  private moveDebris(piece: Debris): boolean {
    piece.velocityY = Math.min(piece.velocityY + DEBRIS_GRAVITY, DEBRIS_MAX_FALL_SPEED);
    piece.x += piece.velocityX;
    if (isBlocking(this.level.terrainAt(piece.x, piece.y))) {
      piece.x -= piece.velocityX;
      piece.velocityX = -piece.velocityX / 4;
    }
    piece.y += piece.velocityY;
    return piece.y < this.level.heightPx && !isBlocking(this.level.terrainAt(piece.x, piece.y));
  }

  private createButterfly({ kind, x, y }: ButterflySpawn): Butterfly {
    return {
      kind,
      x,
      y,
      home: { x, y },
      velocityX: this.random() - 0.5,
      velocityY: this.random() - 0.5,
      accelerationX: 0,
      accelerationY: 0,
      ticks: 0,
    };
  }

  private moveButterfly(butterfly: Butterfly): void {
    const { home } = butterfly;
    butterfly.ticks++;
    const flutter = (acceleration: number, strength: number, offset: number) => {
      const wander = (this.random() - 0.5) * fromFixed(strength);
      // The original keeps them on its single screen; here they turn back towards home.
      const isTooFar = Math.abs(offset) > BUTTERFLY_ROAMING_PX;
      const change = isTooFar ? -Math.sign(offset) * Math.abs(wander) : wander;
      return clamp(acceleration + change, BUTTERFLY_MAX_ACCELERATION);
    };
    butterfly.accelerationX = flutter(butterfly.accelerationX, 128, butterfly.x - home.x);
    butterfly.accelerationY = flutter(butterfly.accelerationY, 64, butterfly.y - home.y);
    butterfly.velocityX = clamp(butterfly.velocityX + butterfly.accelerationX, BUTTERFLY_MAX_SPEED);
    butterfly.velocityY = clamp(butterfly.velocityY + butterfly.accelerationY, BUTTERFLY_MAX_SPEED);
    const nextX = butterfly.x + butterfly.velocityX;
    const nextY = butterfly.y + butterfly.velocityY;
    if (this.level.terrainAt(nextX, nextY) === 'void') {
      butterfly.x = nextX;
      butterfly.y = nextY;
    } else {
      butterfly.velocityX *= -1;
      butterfly.velocityY *= -1;
    }
  }
}
