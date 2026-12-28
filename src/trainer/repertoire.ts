import type { ReviewEntry } from './review';
import { isDue } from './review';

/** Core lines are the small set to know by reflex; deep lines are for longer games. */
export type Tier = 'core' | 'deep';

export interface RepertoireLine {
  id: string;
  slug: string;
  caption: string;
  tier: Tier;
  side: 'w' | 'b';
  moves: string[];
  /** Notes keyed by ply index, 0 being the first move. */
  notes: Map<number, string>;
}

export const NEW_LINES_PER_RUN = 5;
export const BULLET_LINES_PER_RUN = 8;

export const dueLines = (lines: RepertoireLine[], seen: Record<string, ReviewEntry>, now: number): RepertoireLine[] =>
  lines.filter((l) => l.id in seen && isDue(seen[l.id], now));

/** Lines due for review come first, then a few new ones, with the core lines ahead of the deep ones. */
export function rapidQueue(lines: RepertoireLine[], seen: Record<string, ReviewEntry>, now: number): RepertoireLine[] {
  const unseen = lines.filter((l) => !(l.id in seen));
  const fresh = [...unseen.filter((l) => l.tier === 'core'), ...unseen.filter((l) => l.tier === 'deep')];
  return [...dueLines(lines, seen, now), ...fresh.slice(0, NEW_LINES_PER_RUN)];
}

/** Core lines only, in random order, because in bullet the opponent chooses what comes next. */
export function bulletQueue(lines: RepertoireLine[], random: () => number = Math.random): RepertoireLine[] {
  const core = lines.filter((l) => l.tier === 'core');
  for (let i = core.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [core[i], core[j]] = [core[j], core[i]];
  }
  return core.slice(0, BULLET_LINES_PER_RUN);
}
