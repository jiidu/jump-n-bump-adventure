// Animation tables of the original game: sprite index and duration in ticks for each frame.
import type { PlayerPose } from '../game/player';

export interface AnimationFrame {
  image: number;
  ticks: number;
}

export interface Animation {
  frames: AnimationFrame[];
  /** Frame to continue from after the last one; without it the last frame stays. */
  restartFrame?: number;
}

function framesOf(...pairs: [image: number, ticks: number][]): AnimationFrame[] {
  return pairs.map(([image, ticks]) => ({ image, ticks }));
}

export const BUNNY_ANIMATIONS: Record<PlayerPose, Animation> = {
  stand: { frames: framesOf([0, 1]) },
  walk: { frames: framesOf([0, 4], [1, 4], [2, 4], [3, 4]), restartFrame: 0 },
  jump: { frames: framesOf([4, 1]) },
  fall: { frames: framesOf([5, 8], [6, 10], [7, 3], [6, 3]), restartFrame: 2 },
  sink: { frames: framesOf([6, 1]) },
  float: { frames: framesOf([5, 8], [4, 1]) },
  dead: { frames: framesOf([8, 1]) },
};

/** Each bunny has nine frames facing right followed by the same nine facing left. */
export const FRAMES_PER_DIRECTION = 9;
export const FRAMES_PER_BUNNY = FRAMES_PER_DIRECTION * 2;

/** Order of the bunnies in the original sprite sheet. */
export const BUNNY_INDEX = { dott: 0, jiffy: 1, fizz: 2, mijji: 3 } as const;

export const SPRING_ANIMATION: Animation = {
  frames: framesOf([0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3]),
};

function fluttering(firstImage: number): Animation {
  const steps = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
  return {
    frames: steps.map((step) => ({ image: firstImage + step, ticks: 2 })),
    restartFrame: 0,
  };
}

export const OBJECT_ANIMATIONS = {
  splash: {
    frames: framesOf([6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2], [12, 2], [13, 2], [14, 2]),
  },
  smoke: { frames: framesOf([15, 3], [16, 3], [16, 3], [17, 3], [18, 3], [19, 3]) },
  yellowButterflyRight: fluttering(20),
  yellowButterflyLeft: fluttering(26),
  pinkButterflyRight: fluttering(32),
  pinkButterflyLeft: fluttering(38),
} satisfies Record<string, Animation>;

/** Fur has eight sprites per bunny, one for each flying direction. */
export const FIRST_FUR_IMAGE = 44;
export const FUR_DIRECTIONS = 8;
export const FLESH_IMAGES = [76, 77, 78, 79] as const;

export function animationLength(animation: Animation): number {
  return sumTicks(animation.frames);
}

/** Sprite index to show after an animation has been playing for `ticks`. */
export function imageAt(animation: Animation, ticks: number): number {
  const { frames, restartFrame } = animation;
  let remaining = ticks;
  const total = animationLength(animation);
  if (remaining >= total) {
    if (restartFrame === undefined) {
      return frames.at(-1)!.image;
    }
    const loop = frames.slice(restartFrame);
    return imageAt({ frames: loop, restartFrame: 0 }, (remaining - total) % sumTicks(loop));
  }
  for (const frame of frames) {
    if (remaining < frame.ticks) {
      return frame.image;
    }
    remaining -= frame.ticks;
  }
  return frames.at(-1)!.image;
}

function sumTicks(frames: AnimationFrame[]): number {
  return frames.reduce((sum, frame) => sum + frame.ticks, 0);
}
