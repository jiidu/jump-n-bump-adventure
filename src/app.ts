import fontFrames from './data/font-frames.json';
import objectFrames from './data/object-frames.json';
import rabbitFrames from './data/rabbit-frames.json';
import { TICKS_PER_SECOND } from './game/physics';
import { World } from './game/world';
import { loadImage, loadJson } from './io/assets';
import { GameAudio } from './io/audio';
import { Keyboard } from './io/keyboard';
import { loadCampaign, type CampaignLevel } from './level/campaign';
import { createLevel } from './level/level';
import { loadTiledMap, type TiledMap } from './level/tiled';
import { Camera, VIEW_WIDTH } from './view/camera';
import { Effects } from './view/effects';
import { BitmapFont } from './view/font';
import { Hud, formatTime } from './view/hud';
import { Renderer, type LevelImages } from './view/renderer';
import { SpriteSheet } from './view/sprites';

const CAMPAIGN_URL = 'maps/campaign.json';
const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
/** After a longer hitch the game slows down instead of racing to catch up. */
const MAX_TICKS_PER_FRAME = 5;

type Screen = 'title' | 'loading' | 'playing' | 'paused' | 'complete';

interface Session {
  title: string;
  world: World;
  effects: Effects;
  camera: Camera;
  renderer: Renderer;
  hud: Hud;
}

interface SharedImages {
  title: HTMLImageElement;
  font: BitmapFont;
  rabbits: SpriteSheet;
  objects: SpriteSheet;
}

async function loadSharedImages(): Promise<SharedImages> {
  const [title, font, rabbits, objects] = await Promise.all(
    ['title', 'font', 'rabbit', 'objects'].map((name) => loadImage(`sprites/${name}.png`)),
  );
  return {
    title: title!,
    font: new BitmapFont(font!, fontFrames),
    rabbits: new SpriteSheet(rabbits!, rabbitFrames),
    objects: new SpriteSheet(objects!, objectFrames),
  };
}

async function loadMapImages(map: TiledMap): Promise<LevelImages['byUrl']> {
  const urls = [
    ...map.tilesets.map(({ imageUrl }) => imageUrl),
    ...map.layers.flatMap((layer) => (layer.kind === 'image' ? [layer.imageUrl] : [])),
  ];
  const entries = urls.map(async (url) => [url, await loadImage(url)] as const);
  return new Map(await Promise.all(entries));
}

export class App {
  private screen: Screen = 'title';
  private session: Session | undefined;
  private levelIndex = 0;
  private previousTime = 0;
  private unsimulatedMs = 0;
  private readonly audio = new GameAudio();
  private readonly keyboard: Keyboard;

  private constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly campaign: CampaignLevel[],
    private readonly images: SharedImages,
    private readonly onError: (error: unknown) => void,
  ) {
    this.keyboard = new Keyboard(window, (code) => this.handleKey(code));
    window.addEventListener('blur', () => this.pause());
  }

  static async start(canvas: HTMLCanvasElement, onError: (error: unknown) => void): Promise<void> {
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('This browser cannot draw on a canvas');
    }
    const [campaign, images] = await Promise.all([
      loadCampaign(CAMPAIGN_URL, loadJson),
      loadSharedImages(),
    ]);
    const app = new App(context, campaign, images, onError);
    app.audio.playMusic('menu');
    requestAnimationFrame((time) => app.runFrame(time));
  }

  private handleKey(code: string): void {
    const isConfirm = code === 'Enter' || code === 'Space';
    if (code === 'KeyM') {
      this.audio.toggleMute();
    } else if (this.screen === 'title') {
      if (isConfirm) {
        this.startLevel(0);
      } else {
        // The browser may have blocked the music until this first key press.
        this.audio.playMusic('menu');
      }
    } else if (this.screen === 'playing' && (code === 'KeyP' || code === 'Escape')) {
      this.pause();
    } else if (this.screen === 'playing' && code === 'KeyR') {
      this.startLevel(this.levelIndex);
    } else if (this.screen === 'paused') {
      this.handlePausedKey(code);
    } else if (this.screen === 'complete' && code === 'Enter') {
      this.continueCampaign();
    }
  }

  private handlePausedKey(code: string): void {
    if (code === 'KeyQ') {
      this.showTitle();
    } else if (['KeyP', 'Escape', 'Enter'].includes(code)) {
      this.screen = 'playing';
      this.audio.playMusic('bump');
    }
  }

  private pause(): void {
    if (this.screen === 'playing') {
      this.screen = 'paused';
      this.audio.pauseMusic();
    }
  }

  private showTitle(): void {
    this.screen = 'title';
    this.session = undefined;
    this.audio.playMusic('menu');
  }

  private continueCampaign(): void {
    if (this.levelIndex + 1 < this.campaign.length) {
      this.startLevel(this.levelIndex + 1);
    } else {
      this.showTitle();
    }
  }

  private startLevel(index: number): void {
    this.levelIndex = index;
    this.screen = 'loading';
    this.audio.playMusic('bump');
    this.createSession(this.campaign[index]!)
      .then((session) => {
        this.session = session;
        this.screen = 'playing';
      })
      .catch(this.onError);
  }

  private async createSession({ title, mapUrl }: CampaignLevel): Promise<Session> {
    const map = await loadTiledMap(mapUrl, loadJson);
    const level = createLevel(map);
    const { rabbits, objects, font } = this.images;
    const camera = new Camera(level.widthPx, level.heightPx);
    camera.centreOn(level.spawn);
    return {
      title,
      world: new World(level),
      effects: new Effects(level),
      camera,
      renderer: new Renderer(this.context, map, {
        byUrl: await loadMapImages(map),
        rabbits,
        objects,
      }),
      hud: new Hud(this.context, font, rabbits),
    };
  }

  private runFrame(time: number): void {
    this.unsimulatedMs += time - this.previousTime;
    this.previousTime = time;
    this.unsimulatedMs = Math.min(this.unsimulatedMs, MAX_TICKS_PER_FRAME * MS_PER_TICK);
    while (this.unsimulatedMs >= MS_PER_TICK) {
      this.unsimulatedMs -= MS_PER_TICK;
      this.tick();
    }
    this.draw();
    requestAnimationFrame((nextTime) => this.runFrame(nextTime));
  }

  private tick(): void {
    if (this.screen !== 'playing' || !this.session) {
      return;
    }
    const { world, effects, camera, hud } = this.session;
    for (const event of world.update([this.keyboard.readInput()])) {
      effects.react(event);
      hud.react(event, world);
      this.audio.react(event);
      if (event.type === 'goal') {
        this.screen = 'complete';
        this.audio.playMusic('scores');
      }
    }
    effects.update();
    hud.update();
    const player = world.players[0]!;
    camera.follow(player, player.facingLeft);
  }

  private draw(): void {
    if (!this.session) {
      this.drawTitle();
      return;
    }
    const { renderer, world, effects, camera, hud, title } = this.session;
    renderer.draw(world, effects, camera);
    hud.draw(world);
    if (this.screen === 'paused') {
      hud.drawPanel('Paused', [title, '', 'Enter: continue', 'Q: quit to title', 'M: sound']);
    } else if (this.screen === 'complete') {
      hud.drawPanel('Level complete!', [
        title,
        '',
        `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`,
        `Secrets ${world.foundSecrets.size}/${world.level.secrets.length}`,
        `Time ${formatTime(world.ticks)}`,
        '',
        'Press Enter',
      ]);
    }
  }

  private drawTitle(): void {
    const { title, font } = this.images;
    this.context.drawImage(title, 0, 0);
    font.draw(this.context, 'Adventure', VIEW_WIDTH / 2, 46, 'centre');
    font.drawLines(
      this.context,
      [
        'Press Enter to start',
        '',
        'Arrows or WASD: move and jump   Shift: run',
        'P: pause   R: restart   M: sound',
      ],
      VIEW_WIDTH / 2,
      203,
    );
  }
}
