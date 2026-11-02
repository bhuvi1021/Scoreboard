import { BALLS_PER_OVER, Match, OverEntry, Phase, score } from './match';

// A relay message holds about 4 KB, so only the latest balls are sent. Extras can make an over
// very long, and the full record stays on the scorer's phone.
const MAX_ENTRIES_PER_OVER = 12;
const RECENT_OVERS = 3;

// The free relay allows 250 messages a day per connection. Aim below that, and allow for a
// typical ball taking about 40 seconds.
const DAILY_MESSAGE_BUDGET = 200;
const SECONDS_PER_BALL = 40;
const EXTRAS_ALLOWANCE = 1.1;
const MIN_GAP_SECONDS = 10;

export type LiveInningsScore = { total: number; wickets: number; legalBalls: number };

export type LiveSnapshot = {
  v: 1;
  teams: [string, string];
  overs: number;
  phase: Phase;
  batting: 0 | 1;
  first: LiveInningsScore;
  second: LiveInningsScore | null;
  target: number | null;
  result: string | null;
  winner: 0 | 1 | null;
  thisOver: OverEntry[];
  recent: { number: number; entries: OverEntry[] }[];
  /** When the scorer sent this, in milliseconds since the epoch. */
  at: number;
};

export function toSnapshot(match: Match, now: number): LiveSnapshot {
  const { phase, first, second, live, target, result } = score(match);
  const summary = ({ total, wickets, legalBalls }: LiveInningsScore) => ({
    total,
    wickets,
    legalBalls,
  });
  const firstRecent = Math.max(0, live.overs.length - RECENT_OVERS);

  return {
    v: 1,
    teams: match.teams,
    overs: match.overs,
    phase,
    batting: live.batting,
    first: summary(first),
    second: second ? summary(second) : null,
    target,
    result: result?.text ?? null,
    winner: result?.winner ?? null,
    thisOver: live.current.slice(-MAX_ENTRIES_PER_OVER),
    recent: live.overs
      .slice(firstRecent)
      .map((entries, i) => ({
        number: firstRecent + i + 1,
        entries: entries.slice(-MAX_ENTRIES_PER_OVER),
      }))
      .reverse(),
    at: now,
  };
}

/** Seconds to wait between updates so a whole match stays inside the daily message budget. */
export function liveGapSeconds(overs: number): number {
  const messages = 2 * overs * BALLS_PER_OVER * EXTRAS_ALLOWANCE;
  const gap = (messages * SECONDS_PER_BALL) / DAILY_MESSAGE_BUDGET;
  return messages <= DAILY_MESSAGE_BUDGET ? MIN_GAP_SECONDS : Math.round(gap);
}

/** Reads a relay event, returning null for anything that is not a score update. */
export function parseRelayEvent(data: string): LiveSnapshot | null {
  try {
    const event = JSON.parse(data);
    if (event.event !== 'message' || typeof event.message !== 'string') return null;
    const snapshot = JSON.parse(event.message);
    return snapshot.v === 1 && Array.isArray(snapshot.teams) ? (snapshot as LiveSnapshot) : null;
  } catch {
    return null;
  }
}
