import { Match, score } from './match';

export const MAX_HISTORY = 50;

export type HistoryEntry = {
  match: Match;
  /** When the match finished or was abandoned, in milliseconds since the epoch. */
  endedAt: number;
  abandoned: boolean;
};

function withEntry(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const others = history.filter((e) => e.match.id !== entry.match.id);
  return [entry, ...others].slice(0, MAX_HISTORY);
}

/**
 * Keeps history in step with a match being scored. A finished match is listed, and undoing its
 * last ball takes it back off. Returns the same list when nothing changed, so callers can skip
 * saving.
 */
export function syncHistory(history: HistoryEntry[], match: Match, now: number): HistoryEntry[] {
  if (score(match).result) return withEntry(history, { match, endedAt: now, abandoned: false });
  const without = history.filter((e) => e.match.id !== match.id);
  return without.length === history.length ? history : without;
}

/** Lists a match that was given up part way, unless no ball had been bowled. */
export function recordAbandoned(history: HistoryEntry[], match: Match, now: number): HistoryEntry[] {
  if (score(match).result || !match.events.some((e) => e.t === 'ball')) return history;
  return withEntry(history, { match, endedAt: now, abandoned: true });
}

export function historyOutcome({ match, abandoned }: HistoryEntry): string {
  return abandoned ? 'Abandoned' : (score(match).result?.text ?? '');
}
