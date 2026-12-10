export type Point = { x: number; y: number };
export type Direction = "up" | "down" | "left" | "right";
export type Power = "shield" | "slow" | "magnet";
export type Phase = "menu" | "playing" | "paused" | "over";
export type Pickup = Point & { kind: Power | "gold"; expires: number };
export const vectors: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
export const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
export type GameEvent = {
  type: "eat" | "power" | "die" | "shield" | "boost";
  point: Point;
  kind?: string;
};

/** Simulation time, not wall time, owns all timers, including pause and boost. */
export class Game {
  phase: Phase = "menu";
  endReason: "wall" | "self" | "win" | null = null;
  mode: "classic" | "portal" = "classic";
  snake: Point[] = [];
  previous: Point[] = [];
  dir: Direction = "right";
  queue: Direction[] = [];
  food: Point = { x: 10, y: 10 };
  pickups: Pickup[] = [];
  effects: Record<Power, number> = { shield: 0, slow: 0, magnet: 0 };
  score = 0;
  combo = 1;
  maxCombo = 1;
  eaten = 0;
  elapsed = 0;
  lastEat = -100;
  accumulator = 0;
  boost = false;
  fuel = 100;
  nextPower = 8;
  nextGold = 12;
  events: GameEvent[] = [];
  constructor(public random = Math.random) {
    this.reset("menu");
  }
  reset(phase: Phase = "playing") {
    this.phase = phase;
    this.endReason = null;
    this.snake = Array.from({ length: phase === "menu" ? 10 : 5 }, (_, i) => ({
      x: 6 - i,
      y: 10,
    }));
    if (phase === "menu")
      this.snake = Array.from({ length: 12 }, (_, i) => ({
        x: 12 - Math.min(i, 6),
        y: 12 - Math.max(0, i - 6),
      }));
    this.previous = this.snake.map((p) => ({ ...p }));
    this.dir = "right";
    this.queue = [];
    this.food = { x: 10, y: 10 };
    this.pickups = [];
    this.effects = { shield: 0, slow: 0, magnet: 0 };
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.eaten = 0;
    this.elapsed = 0;
    this.lastEat = -100;
    this.accumulator = 0;
    this.boost = false;
    this.fuel = 100;
    this.nextPower = 8;
    this.nextGold = 12;
    this.events = [];
  }
  turn(dir: Direction) {
    if (this.phase !== "playing" || this.queue.length >= 2) return;
    const last = this.queue.at(-1) ?? this.dir,
      a = vectors[last],
      b = vectors[dir];
    if ((a.x + b.x === 0 && a.y + b.y === 0) || last === dir) return;
    this.queue.push(dir);
  }
  get turbo() {
    return this.boost && this.fuel > 1 && this.phase === "playing";
  }
  get interval() {
    return (
      Math.max(0.085, 0.205 - this.snake.length * 0.0017) *
      (this.effects.slow > 0 ? 1.65 : 1) *
      (this.turbo ? 0.48 : 1)
    );
  }
  empty(): Point | undefined {
    const free: Point[] = [];
    for (let y = 0; y < 20; y++)
      for (let x = 0; x < 20; x++) {
        const p = { x, y };
        if (
          !this.snake.some((s) => same(s, p)) &&
          !same(p, this.food) &&
          !this.pickups.some((s) => same(s, p))
        )
          free.push(p);
      }
    return free[Math.floor(this.random() * free.length)];
  }
  update(dt: number) {
    if (this.phase !== "playing") return;
    this.elapsed += dt;
    for (const key of ["shield", "slow", "magnet"] as Power[])
      this.effects[key] = Math.max(0, this.effects[key] - dt);
    this.fuel = Math.max(
      0,
      Math.min(100, this.fuel + (this.boost ? -42 : 20) * dt),
    );
    if (this.elapsed - this.lastEat > 5) this.combo = 1;
    this.pickups = this.pickups.filter((p) => p.expires > this.elapsed);
    if (this.elapsed >= this.nextPower) {
      const kind = (["shield", "slow", "magnet"] as Power[])[
        Math.floor((this.nextPower - 8) / 9) % 3
      ];
      const p = this.empty();
      if (p) this.pickups.push({ ...p, kind, expires: this.elapsed + 12 });
      this.nextPower += 9;
    }
    if (this.elapsed >= this.nextGold) {
      const p = this.empty();
      if (p)
        this.pickups.push({ ...p, kind: "gold", expires: this.elapsed + 8 });
      this.nextGold += 16;
    }
    this.accumulator += dt;
    while (this.accumulator >= this.interval && this.phase === "playing") {
      this.accumulator -= this.interval;
      this.step();
    }
  }
  step() {
    const previousDir = this.dir;
    const nextDir = this.queue.shift();
    if (nextDir) this.dir = nextDir;
    const v = vectors[this.dir],
      head = this.snake[0];
    const raw = { x: head.x + v.x, y: head.y + v.y };
    const wall = raw.x < 0 || raw.x >= 20 || raw.y < 0 || raw.y >= 20;
    const next = { x: (raw.x + 20) % 20, y: (raw.y + 20) % 20 };
    const magnet =
      this.effects.magnet > 0 &&
      Math.abs(next.x - this.food.x) + Math.abs(next.y - this.food.y) <= 3;
    const eats = same(next, this.food) || magnet;
    const body = this.snake
      .slice(0, eats ? undefined : -1)
      .some((p) => same(p, next));
    if ((wall && this.mode === "classic") || body) {
      if (this.effects.shield > 0) {
        this.effects.shield = 0;
        this.events.push({ type: "shield", point: { ...head } });
        // Shielded wall hits wrap safely; self hits stay put and clear queued turns.
        if (body) {
          this.dir = previousDir;
          this.queue = [];
          return;
        }
      } else {
        this.phase = "over";
        this.endReason = body ? "self" : "wall";
        this.boost = false;
        this.events.push({ type: "die", point: { ...head } });
        return;
      }
    }
    this.previous = this.snake.map((p) => ({ ...p }));
    this.snake.unshift(next);
    if (eats) this.consume(next, 10);
    else this.snake.pop();
    const item = this.pickups.find((p) => same(p, next));
    if (item) {
      this.pickups = this.pickups.filter((p) => p !== item);
      if (item.kind === "gold") this.consume(next, 50, false);
      else {
        this.effects[item.kind] = item.kind === "shield" ? 18 : 8;
        this.events.push({
          type: "power",
          point: { ...next },
          kind: item.kind,
        });
      }
    }
  }
  consume(point: Point, amount: number, food = true) {
    this.combo =
      this.elapsed - this.lastEat <= 5 ? Math.min(4, this.combo + 1) : 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.lastEat = this.elapsed;
    this.score += amount * this.combo;
    this.eaten++;
    this.events.push({
      type: "eat",
      point: { ...point },
      kind: amount === 50 ? "gold" : "food",
    });
    if (food) {
      const easy = this.eaten === 1 ? { x: 13, y: 10 } : undefined;
      const p =
        easy &&
        !this.snake.some((s) => same(s, easy)) &&
        !this.pickups.some((s) => same(s, easy))
          ? easy
          : this.empty();
      if (p) this.food = p;
      else {
        this.phase = "over";
        this.endReason = "win";
        this.events.push({ type: "die", point: { ...point }, kind: "win" });
      }
    }
  }
  togglePause() {
    if (this.phase === "playing") this.phase = "paused";
    else if (this.phase === "paused") this.phase = "playing";
    this.boost = false;
  }
}
