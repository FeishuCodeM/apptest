export type Run = {
  score: number;
  length: number;
  combo: number;
  duration: number;
  date: string;
};
export type Saved = {
  best: number;
  theme: number;
  view: number;
  muted: boolean;
  runs: Run[];
};
export const defaults: Saved = {
  best: 0,
  theme: 0,
  view: 0,
  muted: false,
  runs: [],
};

export function parseSaved(stored: string | null, fallback = defaults): Saved {
  if (!stored) return fallback;
  try {
    const raw = JSON.parse(stored);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fallback;
    const best = Number(raw.best);
    return {
      best: Number.isFinite(best) ? Math.max(0, best) : 0,
      theme: [0, 1, 2].includes(raw.theme) ? raw.theme : 0,
      view: [0, 1, 2].includes(raw.view) ? raw.view : 0,
      muted: raw.muted === true,
      runs: Array.isArray(raw.runs)
        ? raw.runs
            .filter((value: unknown): value is Run => {
              if (!value || typeof value !== "object") return false;
              const run = value as Partial<Run>;
              return (
                Number.isFinite(run.score) &&
                Number.isFinite(run.duration) &&
                Number.isFinite(run.length) &&
                Number.isFinite(run.combo) &&
                typeof run.date === "string"
              );
            })
            .slice(0, 10)
        : [],
    };
  } catch {
    return fallback;
  }
}
