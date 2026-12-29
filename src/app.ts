import { version } from '../package.json';
import { BUNNIES, createCast, type Bunny } from './data/bunnies';
import fontFrames from './data/font-frames.json';
import objectFrames from './data/object-frames.json';
import rabbitFrames from './data/rabbit-frames.json';
import { TICKS_PER_SECOND } from './game/physics';
import { World } from './game/world';
import { loadImage, loadJson } from './io/assets';
import { GameAudio } from './io/audio';
import { Keyboard } from './io/keyboard';
import { loadProgress, loadSettings, saveProgress, saveSettings } from './io/storage';
import { loadCampaign, type CampaignLevel } from './level/campaign';
import { createLevel, type Point } from './level/level';
import { loadTiledMap, type TiledMap } from './level/tiled';
import type { Progress } from './progress';
import { SettingsMenu } from './settings';
import { Camera, VIEW_WIDTH } from './view/camera';
import { Effects } from './view/effects';
import { Lighting } from './view/lighting';
import { BitmapFont } from './view/font';
import { FpsCounter } from './view/fps-counter';
import { Hud, formatTime } from './view/hud';
import { drawPanel } from './view/panel';
import { drawPortraitChoice } from './view/portraits';
import { Renderer, type LevelImages } from './view/renderer';
import { SpriteSheet } from './view/sprites';
import { TitleBunnies } from './view/title-bunnies';

const CAMPAIGN_URL = 'maps/campaign.json';
const MS_PER_TICK = 1000 / TICKS_PER_SECOND;
/** After a longer hitch the game slows down instead of racing to catch up. */
const MAX_TICKS_PER_FRAME = 5;

const VERSION_TEXT = `v${version} alpha`;
const VERSION_MARGIN = 4;
/** The upper right corner, below the lives, the carrots and the time. */
const FPS_MARGIN = 4;
const FPS_Y = 38;

type Screen =
  'title' | 'settings' | 'choose' | 'loading' | 'playing' | 'paused' | 'complete' | 'game-over';

interface Session {
  title: string;
  world: World;
  effects: Effects;
  camera: Camera;
  renderer: Renderer;
  /** Missing in levels that are bright everywhere. */
  lighting: Lighting | undefined;
  hud: Hud;
}

interface SharedImages {
  title: HTMLImageElement;
  font: BitmapFont;
  rabbits: SpriteSheet;
  objects: SpriteSheet;
  portraits: HTMLImageElement;
  hearts: HTMLImageElement;
}

async function loadSharedImages(): Promise<SharedImages> {
  const load = (name: string) => loadImage(`sprites/${name}.png`);
  const [title, font, rabbits, objects, portraits, hearts] = await Promise.all([
    load('title'),
    load('font'),
    load('rabbit'),
    load('objects'),
    load('portraits'),
    load('hearts'),
  ]);
  return {
    title,
    font: new BitmapFont(font, fontFrames),
    rabbits: new SpriteSheet(rabbits, rabbitFrames),
    objects: new SpriteSheet(objects, objectFrames),
    portraits,
    hearts,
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
  private bunny: Bunny = 'Dott';
  private previousTime = 0;
  private unsimulatedMs = 0;
  private readonly titleBunnies = new TitleBunnies();
  private readonly fpsCounter = new FpsCounter();
  private readonly settingsMenu = new SettingsMenu(loadSettings());
  /** Where closing the settings leads. */
  private screenBehindSettings: Screen = 'title';
  private progress: Progress | undefined;
  private readonly audio = new GameAudio();
  private readonly keyboard: Keyboard;

  private constructor(
    private readonly context: CanvasRenderingContext2D,
    private readonly campaign: CampaignLevel[],
    private readonly images: SharedImages,
    private readonly onError: (error: unknown) => void,
  ) {
    this.progress = loadProgress(campaign.map(({ mapUrl }) => mapUrl));
    this.bunny = this.progress?.bunny ?? this.bunny;
    this.audio.setVolumes(this.settingsMenu.settings);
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
    } else if (this.screen === 'settings') {
      this.handleSettingsKey(code);
    } else if (code === 'KeyO' && (this.screen === 'title' || this.screen === 'paused')) {
      this.screenBehindSettings = this.screen;
      this.screen = 'settings';
    } else if (this.screen === 'title') {
      if (isConfirm && this.progress) {
        this.continueFrom(this.progress);
      } else if (isConfirm || code === 'KeyN') {
        this.screen = 'choose';
      } else {
        // The browser may have blocked the music until this first key press.
        this.audio.playMusic('menu');
      }
    } else if (this.screen === 'choose') {
      this.handleChoiceKey(code, isConfirm);
    } else if (this.screen === 'playing' && (code === 'KeyP' || code === 'Escape')) {
      this.pause();
    } else if (this.screen === 'playing' && code === 'KeyR') {
      this.startLevel(this.levelIndex);
    } else if (this.screen === 'paused') {
      this.handlePausedKey(code);
    } else if (this.screen === 'game-over' && code === 'Enter') {
      this.startLevel(this.levelIndex);
    } else if (this.screen === 'game-over' && code === 'KeyQ') {
      this.showTitle();
    } else if (this.screen === 'complete' && code === 'Enter') {
      this.continueCampaign();
    }
  }

  private handleSettingsKey(code: string): void {
    const menu = this.settingsMenu;
    if (['Escape', 'Enter', 'KeyO'].includes(code)) {
      this.screen = this.screenBehindSettings;
    } else if (code === 'ArrowUp' || code === 'KeyW') {
      menu.select(-1);
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      menu.select(1);
    } else if (['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(code)) {
      menu.change(code === 'ArrowLeft' || code === 'KeyA' ? -1 : 1);
      this.audio.setVolumes(menu.settings);
      saveSettings(menu.settings);
    }
  }

  private handleChoiceKey(code: string, isConfirm: boolean): void {
    if (isConfirm) {
      this.startLevel(0);
    } else if (code === 'Escape') {
      this.screen = 'title';
    } else if (code === 'ArrowLeft' || code === 'KeyA') {
      this.chooseNeighbour(-1);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.chooseNeighbour(1);
    }
  }

  private chooseNeighbour(step: -1 | 1): void {
    const index = BUNNIES.indexOf(this.bunny) + step + BUNNIES.length;
    this.bunny = BUNNIES[index % BUNNIES.length]!;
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

  private continueFrom({ mapUrl, bunny, checkpoint }: Progress): void {
    this.bunny = bunny;
    this.startLevel(this.levelIndexOf(mapUrl), checkpoint);
  }

  private levelIndexOf(mapUrl: string): number {
    return this.campaign.findIndex((level) => level.mapUrl === mapUrl);
  }

  /** Remembers the level to continue from, or that the whole campaign is finished. */
  private rememberLevel(index: number, checkpoint?: Point): void {
    const level = this.campaign[index];
    const position = checkpoint && { x: checkpoint.x, y: checkpoint.y };
    this.progress = level && { mapUrl: level.mapUrl, bunny: this.bunny, checkpoint: position };
    saveProgress(this.progress);
  }

  private startLevel(index: number, checkpoint?: Point): void {
    this.levelIndex = index;
    this.rememberLevel(index, checkpoint);
    this.screen = 'loading';
    this.audio.playMusic('bump');
    this.createSession(this.campaign[index]!, checkpoint)
      .then((session) => {
        this.session = session;
        this.screen = 'playing';
      })
      .catch(this.onError);
  }

  private async createSession(
    { title, mapUrl }: CampaignLevel,
    checkpoint?: Point,
  ): Promise<Session> {
    const map = await loadTiledMap(mapUrl, loadJson);
    const level = createLevel(map);
    const { rabbits, objects, font, hearts } = this.images;
    const cast = createCast(this.bunny);
    const camera = new Camera(level.widthPx, level.heightPx);
    const world = new World(level);
    if (checkpoint) {
      world.continueFrom(checkpoint);
    }
    camera.centreOn(world.players[0]!);
    return {
      title,
      world,
      effects: new Effects(level, cast),
      camera,
      renderer: new Renderer(
        this.context,
        map,
        {
          byUrl: await loadMapImages(map),
          rabbits,
          objects,
        },
        cast,
      ),
      lighting: Lighting.create(map, level),
      hud: new Hud(this.context, font, hearts),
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
    this.fpsCounter.addFrame(time);
    this.draw();
    this.drawFps();
    requestAnimationFrame((nextTime) => this.runFrame(nextTime));
  }

  private tick(): void {
    if (!this.session) {
      this.titleBunnies.update();
    }
    if (this.screen !== 'playing' || !this.session) {
      return;
    }
    const { world, effects, camera, hud } = this.session;
    for (const event of world.update([this.keyboard.readInput()])) {
      effects.react(event);
      hud.react(event, world);
      this.audio.react(event);
      if (event.type === 'checkpoint') {
        this.rememberLevel(this.levelIndex, world.activeCheckpoint);
      } else if (event.type === 'goal') {
        this.rememberLevel(this.levelIndex + 1);
        this.screen = 'complete';
        this.audio.playMusic('scores');
      } else if (event.type === 'game-over') {
        this.rememberLevel(this.levelIndex);
        this.screen = 'game-over';
        this.audio.playMusic('scores');
      }
    }
    effects.update();
    hud.update();
    const player = world.players[0]!;
    camera.follow(player, player.facingLeft);
  }

  private draw(): void {
    if (this.session) {
      this.drawSession(this.session);
    } else {
      this.drawTitle();
    }
    if (this.screen === 'settings') {
      const { lines, selectedRow } = this.settingsMenu;
      const help = ['', 'Arrows: choose and change', 'Enter: back'];
      drawPanel(this.context, this.images.font, 'Settings', [...lines, ...help], selectedRow);
    }
  }

  private drawFps(): void {
    if (this.settingsMenu.settings.showFps) {
      const text = `${this.fpsCounter.fps} fps`;
      this.images.font.draw(this.context, text, VIEW_WIDTH - FPS_MARGIN, FPS_Y, 'right');
    }
  }

  private drawSession(session: Session): void {
    const { font } = this.images;
    const { renderer, lighting, world, effects, camera, hud, title } = session;
    renderer.draw(world, effects, camera);
    lighting?.draw(this.context, world, camera);
    hud.draw(world);
    if (this.screen === 'paused') {
      drawPanel(this.context, font, 'Paused', [
        title,
        '',
        'Enter: continue',
        'O: settings',
        'Q: quit to title',
        'M: sound',
      ]);
    } else if (this.screen === 'game-over') {
      const score = `Score ${world.score}`;
      const help = ['Enter: try again', 'Q: quit to title'];
      drawPanel(this.context, font, 'Game over', [title, '', score, '', ...help]);
    } else if (this.screen === 'complete') {
      drawPanel(this.context, font, 'Level complete!', [
        title,
        '',
        `Score ${world.score}`,
        `Carrots ${world.collectedCarrots}/${world.level.carrots.length}`,
        `Secrets ${world.foundSecrets.size}/${world.level.secrets.length}`,
        `Time ${formatTime(world.ticks)}`,
        '',
        'Press Enter',
      ]);
    }
  }

  private describeStart(): string {
    if (!this.progress) {
      return 'Press Enter to start';
    }
    const { title } = this.campaign[this.levelIndexOf(this.progress.mapUrl)]!;
    return `Enter: continue ${title}   N: new game`;
  }

  private drawTitle(): void {
    const { title, font, rabbits, portraits } = this.images;
    this.context.drawImage(title, 0, 0);
    this.titleBunnies.draw(this.context, rabbits);
    font.draw(this.context, 'Adventure', VIEW_WIDTH / 2, 46, 'centre');
    font.draw(this.context, VERSION_TEXT, VIEW_WIDTH - VERSION_MARGIN, VERSION_MARGIN, 'right');
    if (this.screen === 'settings') {
      return;
    }
    if (this.screen !== 'title') {
      drawPortraitChoice(this.context, portraits, this.bunny);
      const help = 'Left and right: choose   Enter: start';
      font.draw(this.context, help, VIEW_WIDTH / 2, 241, 'centre');
      return;
    }
    font.drawLines(
      this.context,
      [
        this.describeStart(),
        '',
        'Arrows or WASD: move and jump   Shift: run',
        'P: pause   R: restart   O: settings   M: sound',
      ],
      VIEW_WIDTH / 2,
      203,
    );
  }
}
