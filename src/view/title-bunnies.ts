// The four bunnies of the original game romping about on the title picture.
import { BUNNY_ANIMATIONS, imageAt } from '../data/animations';
import { bunnySprite, type Bunny } from '../data/bunnies';
import { BODY_SIZE, GRAVITY } from '../game/physics';
import { VIEW_WIDTH } from './camera';
import type { SpriteSheet } from './sprites';

const HOP_VELOCITY = -3.4;
const HOP_CHANCE_PER_TICK = 0.012;
const TURN_CHANCE_PER_TICK = 0.004;
const EDGE_MARGIN_PX = 8;

interface TitleBunny {
  name: Bunny;
  x: number;
  /** Where its feet stay on the lawn; larger values are closer to the viewer. */
  lawnY: number;
  speed: number;
  facingLeft: boolean;
  height: number;
  velocityY: number;
  ticks: number;
}

function createBunny(name: Bunny, x: number, lawnY: number, speed: number): TitleBunny {
  return {
    name,
    x,
    lawnY,
    speed,
    facingLeft: x > VIEW_WIDTH / 2,
    height: 0,
    velocityY: 0,
    ticks: 0,
  };
}

export class TitleBunnies {
  /** Sorted from the farthest to the nearest, which is also the drawing order. */
  private readonly bunnies = [
    createBunny('Fizz', 330, 163, 0.5),
    createBunny('Jiffy', 120, 167, 0.8),
    createBunny('Mijji', 260, 172, 0.65),
    createBunny('Dott', 50, 177, 1),
  ];

  constructor(private readonly random: () => number = Math.random) {}

  update(): void {
    this.bunnies.forEach((bunny) => this.move(bunny));
  }

  draw(context: CanvasRenderingContext2D, rabbits: SpriteSheet): void {
    for (const bunny of this.bunnies) {
      let pose: 'walk' | 'jump' | 'fall' = 'walk';
      if (bunny.height > 0) {
        pose = bunny.velocityY < 0 ? 'jump' : 'fall';
      }
      const image = imageAt(BUNNY_ANIMATIONS[pose], bunny.ticks);
      const sprite = bunnySprite(bunny.name, image, bunny.facingLeft);
      rabbits.draw(context, sprite, bunny.x, bunny.lawnY - bunny.height);
    }
  }

  private move(bunny: TitleBunny): void {
    bunny.ticks++;
    bunny.x += bunny.facingLeft ? -bunny.speed : bunny.speed;
    if (bunny.x < EDGE_MARGIN_PX) {
      bunny.facingLeft = false;
    } else if (bunny.x > VIEW_WIDTH - BODY_SIZE - EDGE_MARGIN_PX) {
      bunny.facingLeft = true;
    } else if (this.random() < TURN_CHANCE_PER_TICK) {
      bunny.facingLeft = !bunny.facingLeft;
    }
    if (bunny.height === 0 && this.random() < HOP_CHANCE_PER_TICK) {
      bunny.velocityY = HOP_VELOCITY;
    }
    bunny.height = Math.max(0, bunny.height - bunny.velocityY);
    bunny.velocityY = bunny.height > 0 ? bunny.velocityY + GRAVITY : 0;
  }
}
