import { HistoryEntry, MAX_HISTORY, historyOutcome, recordAbandoned, syncHistory } from './history';
import { liveGapSeconds, parseRelayEvent, toSnapshot } from './live';
import { Ball, Match, MatchEvent, record } from './match';

const run = (runs: number): Ball => ({ t: 'ball', kind: 'run', runs });
const dots = (n: number) => Array.from({ length: n }, () => run(0));
const longestBall = (): Ball => ({ t: 'ball', kind: 'noball', runs: 6, wicket: true });

function play(events: MatchEvent[], id = 'm1', overs = 1): Match {
  const start: Match = {
    id,
    startedAt: 1000,
    teams: ['Lions', 'Tigers'],
    overs,
    players: 11,
    events: [],
  };
  return events.reduce(record, start);
}
const finished = (id = 'm1') => play([run(4), ...dots(5), { t: 'next' }, ...dots(6)], id);

describe('match history', () => {
  it('lists a finished match with its time', () => {
    const history = syncHistory([], finished(), 5000);
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ endedAt: 5000, abandoned: false });
    expect(historyOutcome(history[0])).toBe('Lions won by 4 runs');
  });

  it('leaves history untouched while a match is in progress', () => {
    const history: HistoryEntry[] = [];
    expect(syncHistory(history, play([run(1)]), 5000)).toBe(history);
  });

  it('removes a match when undo reopens it', () => {
    const history = syncHistory([], finished(), 5000);
    const reopened = { ...finished(), events: finished().events.slice(0, -1) };
    expect(syncHistory(history, reopened, 6000)).toEqual([]);
  });

  it('does not list a match twice', () => {
    const once = syncHistory([], finished(), 5000);
    expect(syncHistory(once, finished(), 6000)).toHaveLength(1);
  });

  it('keeps only the newest 50, newest first', () => {
    let history: HistoryEntry[] = [];
    for (let i = 0; i < MAX_HISTORY + 5; i++) history = syncHistory(history, finished(`m${i}`), i);
    expect(history).toHaveLength(MAX_HISTORY);
    expect(history[0].match.id).toBe(`m${MAX_HISTORY + 4}`);
    expect(history[MAX_HISTORY - 1].match.id).toBe('m5');
  });

  it('lists an abandoned match', () => {
    const history = recordAbandoned([], play([run(1)]), 5000);
    expect(history[0].abandoned).toBe(true);
    expect(historyOutcome(history[0])).toBe('Abandoned');
  });

  it('does not list a match abandoned before a ball was bowled', () => {
    expect(recordAbandoned([], play([]), 5000)).toEqual([]);
  });

  it('does not mark a finished match as abandoned', () => {
    const history = syncHistory([], finished(), 5000);
    expect(recordAbandoned(history, finished(), 6000)).toBe(history);
  });
});

describe('live score', () => {
  it('sends the score, over in progress and recent overs', () => {
    const snapshot = toSnapshot(play([...dots(6), run(4), run(1)], 'm1', 5), 9000);
    expect(snapshot).toMatchObject({
      phase: 'first',
      batting: 0,
      first: { total: 5, wickets: 0, legalBalls: 8 },
      second: null,
      at: 9000,
    });
    expect(snapshot.thisOver).toEqual([run(4), run(1)]);
    expect(snapshot.recent.map((o) => o.number)).toEqual([1]);
  });

  it('only sends the last 3 overs, newest first', () => {
    const snapshot = toSnapshot(play(dots(30), 'm1', 5), 0);
    expect(snapshot.recent.map((o) => o.number)).toEqual([5, 4, 3]);
  });

  it('includes the target and result', () => {
    const snapshot = toSnapshot(finished(), 0);
    expect(snapshot).toMatchObject({
      phase: 'result',
      target: 5,
      batting: 1,
      result: 'Lions won by 4 runs',
      winner: 0,
    });
  });

  it('fits in one relay message in the worst case', () => {
    const name = '\u{1F3CF}'.repeat(10);
    const start = { ...play([], 'm1', 50), teams: [name, name] as [string, string], players: 500 };
    const events = [...dots(18), ...Array.from({ length: 200 }, longestBall)];
    const match = events.reduce(record, start);
    const bytes = new TextEncoder().encode(JSON.stringify(toSnapshot(match, Date.now()))).length;
    expect(bytes).toBeLessThan(4096);
  });

  it('keeps a whole match inside the relay daily limit', () => {
    expect(liveGapSeconds(5)).toBe(10);
    expect(liveGapSeconds(10)).toBe(10);
    expect(liveGapSeconds(20)).toBe(53);
    expect(liveGapSeconds(50)).toBe(132);
    for (const overs of [20, 50]) {
      const balls = 2 * overs * 6 * 1.1;
      const matchSeconds = balls * 40;
      expect(matchSeconds / liveGapSeconds(overs)).toBeLessThanOrEqual(201);
    }
  });

  it('reads a score update from the relay', () => {
    const snapshot = toSnapshot(play([run(2)]), 0);
    const data = JSON.stringify({ event: 'message', message: JSON.stringify(snapshot) });
    expect(parseRelayEvent(data)).toEqual(snapshot);
  });

  it.each([
    ['not json'],
    [JSON.stringify({ event: 'open' })],
    [JSON.stringify({ event: 'keepalive' })],
    [JSON.stringify({ event: 'message', message: 'hello' })],
    [JSON.stringify({ event: 'message', message: '{"v":2}' })],
  ])('ignores %s', (data) => {
    expect(parseRelayEvent(data)).toBeNull();
  });
});
