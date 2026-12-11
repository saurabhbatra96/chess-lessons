/** A countdown that runs only while it is the player's move, as a chess clock does. */
export class Clock {
  onTick: ((left: number) => void) | null = null;
  onFlag: (() => void) | null = null;

  private left: number;
  private since: number | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private fallen = false;

  constructor(
    readonly total: number,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.left = total;
  }

  /** Milliseconds left, never below zero. */
  get remaining(): number {
    const spent = this.since === null ? 0 : this.now() - this.since;
    return Math.max(0, this.left - spent);
  }

  get used(): number {
    return this.total - this.remaining;
  }

  get flagged(): boolean {
    return this.fallen;
  }

  start(): void {
    if (this.since !== null || this.fallen) return;
    this.since = this.now();
    this.timer = setInterval(() => this.poll(), 40);
  }

  stop(): void {
    if (this.since === null) return;
    this.left = this.remaining;
    this.since = null;
    clearInterval(this.timer);
    this.onTick?.(this.left);
  }

  /** Takes time off, for a mistake. */
  penalise(ms: number): void {
    const running = this.since !== null;
    this.stop();
    this.left = Math.max(0, this.left - ms);
    if (running) this.start();
    this.poll();
  }

  reset(): void {
    this.stop();
    this.left = this.total;
    this.fallen = false;
    this.onTick?.(this.left);
  }

  /** Reports the time, and drops the flag once it has run out. */
  poll(): void {
    const left = this.remaining;
    this.onTick?.(left);
    if (left > 0 || this.fallen) return;
    this.fallen = true;
    this.stop();
    this.onFlag?.();
  }
}

/** Formats milliseconds as a clock face, such as 0:14.3. */
export function clockFace(ms: number): string {
  const tenths = Math.ceil(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths % 10}`;
}

/** Formats milliseconds as seconds for a sentence, such as 8.4. */
export const seconds = (ms: number): string => (ms / 1000).toFixed(1);
