import type { GameEvent } from '../game/events';
import { TICKS_PER_SECOND } from '../game/physics';
import { MAX_LIVES, type World } from '../game/world';
import { VIEW_WIDTH } from './camera';
import type { BitmapFont } from './font';

const MARGIN = 4;
const HEART_SIZE = 8;
const HEART_SPACING = 9;
const CARROTS_Y = 14;
const TIME_Y = 26;

const MESSAGE_TICKS = 100;

export function formatTime(ticks: number): string {
  const seconds = Math.floor(ticks / TICKS_PER_SECOND);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export class Hud {
  private message = '';
  private messageTicks = 0;

  constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly font: BitmapFont,
    private readonly hearts: CanvasImageSource,
  ) {}

  react(event: GameEvent, world: World): void {
    if (event.type === 'secret') {
      this.show(`Secret found! ${world.foundSecrets.size}/${world.level.secrets.length}`);
    } else if (event.type === 'checkpoint') {
      this.show('Checkpoint!');
    } else if (event.type === 'stomp' && event.chain > 1) {
      this.show(`${event.chain} bumps in a row!`);
    }
  }

  update(): void {
    this.messageTicks = Math.max(0, this.messageTicks - 1);
  }

  draw(world: World): void {
    this.drawLives(world.lives);
    const right = VIEW_WIDTH - MARGIN;
    const carrots = `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`;
    this.font.draw(this.context, carrots, right, CARROTS_Y, 'right');
    this.font.draw(this.context, formatTime(world.ticks), right, TIME_Y, 'right');
    if (this.messageTicks > 0) {
      this.font.draw(this.context, this.message, VIEW_WIDTH / 2, 40, 'centre');
    }
  }

  private drawLives(lives: number): void {
    const left = VIEW_WIDTH - MARGIN - MAX_LIVES * HEART_SPACING;
    for (let slot = 0; slot < MAX_LIVES; slot++) {
      const sourceX = slot < lives ? 0 : HEART_SIZE;
      const x = left + slot * HEART_SPACING;
      const size = [HEART_SIZE, HEART_SIZE] as const;
      this.context.drawImage(this.hearts, sourceX, 0, ...size, x, MARGIN, ...size);
    }
  }

  private show(message: string): void {
    this.message = message;
    this.messageTicks = MESSAGE_TICKS;
  }
}
