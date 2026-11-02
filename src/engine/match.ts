// Pure cricket scoring. A match is a list of events; every number on screen is
// derived from that list, so undo is just removing the last event.

export type BallKind = 'run' | 'wide' | 'noball' | 'bye' | 'legbye';

export type Ball = {
  t: 'ball';
  kind: BallKind;
  /** Runs taken on the ball, not counting the automatic 1 for a wide or no ball. */
  runs: number;
  wicket?: boolean;
};
export type Penalty = { t: 'penalty' };
export type MatchEvent = Ball | Penalty | { t: 'end' } | { t: 'next' };
export type OverEntry = Ball | Penalty;

export type Match = {
  id: string;
  /** When the match was started, in milliseconds since the epoch. */
  startedAt: number;
  /** Set once the scorer turns on live sharing. Nothing is sent until then. */
  liveId?: string;
  teams: [string, string];
  overs: number;
  players: number;
  events: MatchEvent[];
};

export type Extras = { wide: number; noball: number; bye: number; legbye: number; penalty: number };
export type ClosedReason = 'overs' | 'allout' | 'target' | 'ended';

export type Innings = {
  batting: 0 | 1;
  total: number;
  wickets: number;
  legalBalls: number;
  extras: Extras;
  /** Completed overs, oldest first. */
  overs: OverEntry[][];
  /** Entries in the over being bowled now. */
  current: OverEntry[];
  closed: ClosedReason | null;
};

export type Phase = 'first' | 'break' | 'second' | 'result';
export type Result = { winner: 0 | 1 | null; text: string };

export type Scored = {
  phase: Phase;
  first: Innings;
  second: Innings | null;
  /** The innings being played, or the most recently played one. */
  live: Innings;
  /** Runs the chasing side needs to win. Set once the first innings is closed. */
  target: number | null;
  result: Result | null;
};

export const BALLS_PER_OVER = 6;
export const PENALTY_RUNS = 5;

export function isLegal(ball: Ball): boolean {
  return ball.kind !== 'wide' && ball.kind !== 'noball';
}

export function entryRuns(entry: OverEntry): number {
  if (entry.t === 'penalty') return PENALTY_RUNS;
  return isLegal(entry) ? entry.runs : entry.runs + 1;
}

export function entryLabel(entry: OverEntry): string {
  if (entry.t === 'penalty') return `P${PENALTY_RUNS}`;
  const { kind, runs, wicket } = entry;
  if (kind === 'bye') return wicket ? `${runs}b+W` : `${runs}b`;
  if (kind === 'legbye') return wicket ? `${runs}lb+W` : `${runs}lb`;
  if (kind === 'run') {
    if (wicket) return runs ? `W+${runs}` : 'W';
    return String(runs);
  }
  const base = kind === 'wide' ? 'Wd' : 'Nb';
  return [base, runs ? String(runs) : null, wicket ? 'W' : null].filter(Boolean).join('+');
}

/** Cricket over notation: 13 legal balls is "2.1". */
export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

export function runRate(runs: number, legalBalls: number): string {
  if (legalBalls === 0) return '0.00';
  return ((runs * BALLS_PER_OVER) / legalBalls).toFixed(2);
}

function scoreInnings(
  events: MatchEvent[],
  batting: 0 | 1,
  match: Match,
  target: number | null,
): Innings {
  const inn: Innings = {
    batting,
    total: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0, penalty: 0 },
    overs: [],
    current: [],
    closed: null,
  };
  let ended = false;

  for (const e of events) {
    if (e.t === 'end') ended = true;
    if (e.t !== 'ball' && e.t !== 'penalty') continue;

    inn.total += entryRuns(e);
    inn.current.push(e);

    if (e.t === 'penalty') {
      inn.extras.penalty += PENALTY_RUNS;
      continue;
    }
    if (e.kind === 'wide') inn.extras.wide += e.runs + 1;
    if (e.kind === 'noball') inn.extras.noball += 1;
    if (e.kind === 'bye') inn.extras.bye += e.runs;
    if (e.kind === 'legbye') inn.extras.legbye += e.runs;
    if (e.wicket) inn.wickets += 1;

    if (isLegal(e)) {
      inn.legalBalls += 1;
      if (inn.legalBalls % BALLS_PER_OVER === 0) {
        inn.overs.push(inn.current);
        inn.current = [];
      }
    }
  }

  if (target !== null && inn.total >= target) inn.closed = 'target';
  else if (inn.wickets >= match.players - 1) inn.closed = 'allout';
  else if (inn.legalBalls >= match.overs * BALLS_PER_OVER) inn.closed = 'overs';
  else if (ended) inn.closed = 'ended';
  return inn;
}

function decide(match: Match, first: Innings, second: Innings): Result {
  const [a, b] = match.teams;
  if (second.total > first.total) {
    const margin = match.players - 1 - second.wickets;
    return { winner: 1, text: `${b} won by ${margin} wicket${margin === 1 ? '' : 's'}` };
  }
  if (second.total < first.total) {
    const margin = first.total - second.total;
    return { winner: 0, text: `${a} won by ${margin} run${margin === 1 ? '' : 's'}` };
  }
  return { winner: null, text: 'Match tied' };
}

export function score(match: Match): Scored {
  const nextAt = match.events.findIndex((e) => e.t === 'next');
  const firstEvents = nextAt < 0 ? match.events : match.events.slice(0, nextAt);
  const first = scoreInnings(firstEvents, 0, match, null);
  const target = first.closed ? first.total + 1 : null;

  if (nextAt < 0) {
    const phase = first.closed ? 'break' : 'first';
    return { phase, first, second: null, live: first, target, result: null };
  }

  const second = scoreInnings(match.events.slice(nextAt + 1), 1, match, target);
  return {
    phase: second.closed ? 'result' : 'second',
    first,
    second,
    live: second,
    target,
    result: second.closed ? decide(match, first, second) : null,
  };
}

/** Adds an event, ignoring anything the current phase does not allow. */
export function record(match: Match, event: MatchEvent): Match {
  const { phase } = score(match);
  const allowed = event.t === 'next' ? phase === 'break' : phase === 'first' || phase === 'second';
  return allowed ? { ...match, events: [...match.events, event] } : match;
}

export function undo(match: Match): Match {
  return { ...match, events: match.events.slice(0, -1) };
}

export function overRuns(entries: OverEntry[]): number {
  return entries.reduce((sum, entry) => sum + entryRuns(entry), 0);
}

export function extrasText({ extras }: Innings): string {
  const { wide, noball, bye, legbye, penalty } = extras;
  const total = wide + noball + bye + legbye + penalty;
  const penaltyText = penalty ? `, pen ${penalty}` : '';
  return `Extras ${total} (wd ${wide}, nb ${noball}, b ${bye}, lb ${legbye}${penaltyText})`;
}

/** Runs and balls the chasing side still needs. */
export function chaseText(match: Match, innings: Innings, target: number): string {
  const runs = target - innings.total;
  const balls = match.overs * BALLS_PER_OVER - innings.legalBalls;
  return `Need ${runs} from ${balls} ball${balls === 1 ? '' : 's'}`;
}

/** Plain text scorecard small enough to fit in a QR code any phone camera can read. */
export function shareText(match: Match): string {
  const { phase, first, second, live, target, result } = score(match);
  const inningsLine = (inn: Innings) =>
    `${match.teams[inn.batting]} ${inn.total}/${inn.wickets} (${formatOvers(inn.legalBalls)}/${match.overs} ov)`;

  const lines = [`${match.teams[0]} v ${match.teams[1]}`, inningsLine(first)];
  if (second) lines.push(inningsLine(second));

  if (result) lines.push(result.text);
  else if (phase === 'break') lines.push(`${match.teams[1]} need ${target} to win`);
  else if (phase === 'second' && target !== null) lines.push(chaseText(match, live, target));

  if (!result && phase !== 'break' && live.current.length > 0) {
    lines.push(`This over: ${live.current.map(entryLabel).join(' ')}`);
  }
  return lines.join('\n');
}
