import type { GameEvent } from '../game/events';
import { TICKS_PER_SECOND } from '../game/physics';
import { MAX_HEALTH } from '../game/player';
import type { World } from '../game/world';
import { VIEW_HEIGHT, VIEW_WIDTH } from './camera';
import type { BitmapFont } from './font';
import type { SpriteSheet } from './sprites';

const MARGIN = 6;
const LIFE_SPACING = 17;
const MESSAGE_TICKS = 100;
const DIM_COLOUR = 'rgba(0, 0, 0, 0.6)';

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
    private readonly rabbits: SpriteSheet,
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
    const player = world.players[0]!;
    for (let life = 0; life < MAX_HEALTH; life++) {
      this.context.globalAlpha = life < player.health ? 1 : 0.25;
      this.rabbits.draw(this.context, 0, MARGIN + life * LIFE_SPACING, MARGIN);
    }
    this.context.globalAlpha = 1;
    const right = VIEW_WIDTH - MARGIN;
    const carrots = `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`;
    this.font.draw(this.context, carrots, right, MARGIN, 'right');
    this.font.draw(this.context, formatTime(world.ticks), right, MARGIN + 12, 'right');
    if (this.messageTicks > 0) {
      this.font.draw(this.context, this.message, VIEW_WIDTH / 2, 40, 'centre');
    }
  }

  /** Dims the game and shows a heading with lines of text below it. */
  drawPanel(heading: string, lines: string[]): void {
    this.context.fillStyle = DIM_COLOUR;
    this.context.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    this.font.draw(this.context, heading, VIEW_WIDTH / 2, 80, 'centre', 2);
    this.font.drawLines(this.context, lines, VIEW_WIDTH / 2, 118);
  }

  private show(message: string): void {
    this.message = message;
    this.messageTicks = MESSAGE_TICKS;
  }
}
