import type { GameEvent } from '../game/events';
import { MAX_VOLUME, type Settings } from '../settings';

/** Sounds of the original game. The carrot is new, but made from the original jump sound. */
const SOUND_BY_EVENT: Partial<Record<GameEvent['type'], string>> = {
  jump: 'jump',
  spring: 'spring',
  splash: 'splash',
  carrot: 'carrot',
  stomp: 'death',
  hurt: 'death',
  death: 'death',
};

export type MusicTrack = 'menu' | 'bump' | 'scores';

function soundUrl(name: string): string {
  const canPlayOgg = new Audio().canPlayType('audio/ogg; codecs="vorbis"') !== '';
  return `sounds/${name}.${canPlayOgg ? 'ogg' : 'mp3'}`;
}

export class GameAudio {
  private readonly sounds = new Map<string, HTMLAudioElement>();
  private readonly music = new Audio();
  private track: MusicTrack | undefined;
  private isMuted = false;
  private soundVolume = 1;

  constructor() {
    this.music.loop = true;
    for (const name of new Set(Object.values(SOUND_BY_EVENT))) {
      const sound = new Audio(soundUrl(name));
      sound.preload = 'auto';
      this.sounds.set(name, sound);
    }
  }

  react(event: GameEvent): void {
    const name = SOUND_BY_EVENT[event.type];
    const sound = name && this.sounds.get(name);
    if (sound && !this.isMuted) {
      // A copy lets the same sound overlap itself.
      const copy = sound.cloneNode() as HTMLAudioElement;
      copy.volume = this.soundVolume;
      start(copy);
    }
  }

  setVolumes({ musicVolume, soundVolume }: Settings): void {
    this.music.volume = musicVolume / MAX_VOLUME;
    this.soundVolume = soundVolume / MAX_VOLUME;
  }

  playMusic(track: MusicTrack): void {
    if (this.track !== track) {
      this.track = track;
      this.music.src = soundUrl(track);
    }
    start(this.music);
  }

  pauseMusic(): void {
    this.music.pause();
  }

  toggleMute(): void {
    this.isMuted = !this.isMuted;
    this.music.muted = this.isMuted;
  }
}

function start(audio: HTMLAudioElement): void {
  audio.play().catch((error: unknown) => {
    // Browsers refuse sound before the first key press or click, and that is fine: the game
    // starts its music again on the next screen. Interrupted playback is equally harmless.
    const isExpected =
      error instanceof DOMException && ['NotAllowedError', 'AbortError'].includes(error.name);
    if (!isExpected) {
      console.error('Could not play sound', error);
    }
  });
}
