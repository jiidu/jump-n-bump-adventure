const MEASURING_WINDOW_MS = 1000;

/** Counts the frames drawn during the last second. */
export class FpsCounter {
  private frameTimes: number[] = [];

  addFrame(time: number): void {
    this.frameTimes.push(time);
    this.frameTimes = this.frameTimes.filter((past) => time - past < MEASURING_WINDOW_MS);
  }

  get fps(): number {
    return this.frameTimes.length;
  }
}
