import type { Topology } from './model';

export type Frame = { iteration: number; residual: number; positions: Float32Array };

export type Track = {
  topology: Topology;
  frames: Frame[];
  origin: 'replay' | 'live';
};

export class Formation {
  track = $state.raw<Track | null>(null);
  count = $state(0);
  complete = $state(false);
  position = $state(0);
  playing = $state(false);
  auto = $state(false);
  private loop = false;
  private paced = true;
  private visible = true;
  private raf = 0;
  private hold: ReturnType<typeof setTimeout> | undefined;
  private follow: ReturnType<typeof setTimeout> | undefined;
  private last = 0;
  private emitted = 0;
  private exact = 0;

  constructor(private framesPerSecond = 14, private followMs = 90) {}

  get atEnd() {
    return this.position >= this.count - 1;
  }

  start(track: Track, opts: { paced: boolean; complete: boolean; autoLoop?: boolean }) {
    this.stopTimer();
    this.track = track;
    this.count = track.frames.length;
    this.complete = opts.complete;
    this.paced = opts.paced;
    this.auto = !!opts.autoLoop;
    this.loop = !!opts.autoLoop;
    this.position = 0;
    if (opts.paced) this.resume();
    else {
      this.playing = false;
      this.position = Math.max(0, this.count - 1);
    }
  }

  push(frame: Frame) {
    if (!this.track) return;
    this.track.frames.push(frame);
    this.count = this.track.frames.length;
    if (!this.paced) this.followLatest();
  }

  finish(frame: Frame | null) {
    if (!this.track) return;
    if (frame) this.track.frames.push(frame);
    this.count = this.track.frames.length;
    this.complete = true;
    if (!this.paced) {
      clearTimeout(this.follow);
      this.follow = undefined;
      this.position = this.count - 1;
    }
  }

  play() {
    this.auto = false;
    this.loop = false;
    this.paced = true;
    if (this.atEnd) this.position = 0;
    this.resume();
  }

  pause() {
    this.auto = false;
    this.loop = false;
    this.playing = false;
    this.stopTimer();
  }

  seek(position: number) {
    this.pause();
    this.paced = true;
    this.position = Math.max(0, Math.min(this.count - 1, position));
  }

  jumpToEnd() {
    this.pause();
    this.paced = false;
    this.position = Math.max(0, this.count - 1);
  }

  interact() {
    this.auto = false;
    this.loop = false;
  }

  setVisible(v: boolean) {
    this.visible = v;
    if (!v) this.stopTimer();
    else if (this.playing) this.resume();
  }

  dispose() {
    this.playing = false;
    this.stopTimer();
  }

  private followLatest() {
    if (this.follow) return;
    const wait = Math.max(0, this.followMs - (performance.now() - this.emitted));
    this.follow = setTimeout(() => {
      this.follow = undefined;
      this.emitted = performance.now();
      this.position = this.count - 1;
    }, wait);
  }

  private resume() {
    this.playing = true;
    this.stopTimer();
    if (!this.visible) return;
    this.last = performance.now();
    this.exact = this.position;
    this.raf = requestAnimationFrame(this.tick);
  }

  private stopTimer() {
    if (this.raf) cancelAnimationFrame(this.raf);
    clearTimeout(this.hold);
    clearTimeout(this.follow);
    this.follow = undefined;
    this.raf = 0;
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (!this.playing || !this.track) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const end = this.count - 1;
    this.exact = Math.min(end, this.exact + dt * this.framesPerSecond);
    if (this.exact !== this.position && (this.exact >= end || now - this.emitted >= 40)) {
      this.position = this.exact;
      this.emitted = now;
    }
    if (this.exact < end || !this.complete) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    if (this.loop) {
      this.hold = setTimeout(() => {
        this.position = 0;
        this.resume();
      }, 2000);
      return;
    }
    this.playing = false;
  };
}

export function shapeAt(track: Track, position: number): Float64Array {
  const frames = track.frames;
  const k = Math.max(0, Math.min(frames.length - 1, Math.floor(position)));
  const a = frames[k].positions;
  const b = frames[Math.min(frames.length - 1, k + 1)].positions;
  const s = position - k;
  const result = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) result[i] = a[i] + s * (b[i] - a[i]);
  return result;
}

export function frameAt(track: Track, position: number): Frame {
  const frames = track.frames;
  return frames[Math.max(0, Math.min(frames.length - 1, Math.round(position)))];
}
