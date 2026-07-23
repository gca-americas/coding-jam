// Rolling noise-floor / baseline estimator. Adapts quickly downward (to
// track a dark baseline) and slowly upward (so it isn't dragged up by the
// flash itself while lit), similar in spirit to a peak/AGC follower.
export class NoiseFloorEstimator {
  private floor: number;
  private readonly alphaUp: number;
  private readonly alphaDown: number;

  constructor(initial = 0, alphaUp = 0.02, alphaDown = 0.3) {
    this.floor = initial;
    this.alphaUp = alphaUp;
    this.alphaDown = alphaDown;
  }

  update(sample: number): number {
    const alpha = sample < this.floor ? this.alphaDown : this.alphaUp;
    this.floor += (sample - this.floor) * alpha;
    return this.floor;
  }

  get value(): number {
    return this.floor;
  }
}
