import {
  Ball,
  Match,
  MatchEvent,
  entryLabel,
  extrasText,
  formatOvers,
  record,
  runRate,
  score,
  shareText,
  undo,
} from './match';

const run = (runs: number): Ball => ({ t: 'ball', kind: 'run', runs });
const wide = (runs = 0): Ball => ({ t: 'ball', kind: 'wide', runs });
const noball = (runs = 0): Ball => ({ t: 'ball', kind: 'noball', runs });
const out = (runs = 0): Ball => ({ t: 'ball', kind: 'run', runs, wicket: true });

function play(events: MatchEvent[], opts: Partial<Match> = {}): Match {
  const start: Match = {
    id: 'm1',
    startedAt: 0,
    teams: ['Lions', 'Tigers'],
    overs: 2,
    players: 11,
    events: [],
    ...opts,
  };
  return events.reduce(record, start);
}
const dots = (n: number) => Array.from({ length: n }, () => run(0));

describe('scoring a ball', () => {
  it('adds runs and shows 0.1 overs after the first ball', () => {
    const { live } = score(play([run(2)]));
    expect(live.total).toBe(2);
    expect(formatOvers(live.legalBalls)).toBe('0.1');
  });

  it('rolls 6 legal balls into 1.0 overs', () => {
    const { live } = score(play(dots(6)));
    expect(formatOvers(live.legalBalls)).toBe('1.0');
    expect(live.overs).toHaveLength(1);
    expect(live.current).toHaveLength(0);
  });

  it('counts a wide as 1 plus runs taken, without using up a ball', () => {
    const { live } = score(play([wide(), wide(2)]));
    expect(live.total).toBe(4);
    expect(live.legalBalls).toBe(0);
    expect(live.extras.wide).toBe(4);
  });

  it('counts a no ball as 1 plus runs off it, with only the 1 as an extra', () => {
    const { live } = score(play([noball(4)]));
    expect(live.total).toBe(5);
    expect(live.legalBalls).toBe(0);
    expect(live.extras.noball).toBe(1);
  });

  it('counts byes and leg byes as extras on a legal ball', () => {
    const { live } = score(
      play([
        { t: 'ball', kind: 'bye', runs: 2 },
        { t: 'ball', kind: 'legbye', runs: 1 },
      ]),
    );
    expect(live.total).toBe(3);
    expect(live.legalBalls).toBe(2);
    expect(live.extras).toMatchObject({ bye: 2, legbye: 1 });
  });

  it('adds penalty runs without using up a ball', () => {
    const { live } = score(play([{ t: 'penalty' }]));
    expect(live.total).toBe(5);
    expect(live.legalBalls).toBe(0);
  });

  it('keeps extras in the over they were bowled in', () => {
    const { live } = score(play([...dots(5), wide(), run(1), wide()]));
    expect(live.overs[0]).toHaveLength(7);
    expect(live.current).toEqual([wide()]);
  });
});

describe('wickets', () => {
  it('adds runs completed alongside a wicket', () => {
    const { live } = score(play([out(1)]));
    expect(live).toMatchObject({ total: 1, wickets: 1, legalBalls: 1 });
  });

  it('does not use up a ball for a wicket on a wide or no ball', () => {
    const { live } = score(
      play([
        { t: 'ball', kind: 'wide', runs: 0, wicket: true },
        { t: 'ball', kind: 'noball', runs: 1, wicket: true },
      ]),
    );
    expect(live).toMatchObject({ total: 3, wickets: 2, legalBalls: 0 });
  });

  it('still counts wickets saved by the earlier version of the app', () => {
    const saved = { t: 'ball', kind: 'run', runs: 0, wicket: 'bowled' } as unknown as Ball;
    expect(score(play([saved])).live.wickets).toBe(1);
  });
});

describe('innings ending', () => {
  it('closes after the agreed overs', () => {
    const m = play(dots(12));
    expect(score(m).phase).toBe('break');
    expect(score(m).first.closed).toBe('overs');
  });

  it('closes when one batter is left, using the players per side', () => {
    const s = score(play([out(), out()], { players: 3 }));
    expect(s.phase).toBe('break');
    expect(s.first.closed).toBe('allout');
  });

  it('closes when ended by hand', () => {
    const s = score(play([run(4), { t: 'end' }]));
    expect(s.phase).toBe('break');
    expect(s.target).toBe(5);
  });

  it('ignores balls after the innings closed until the next one starts', () => {
    const m = play([...dots(12), run(6)]);
    expect(score(m).first.total).toBe(0);
  });
});

describe('match result', () => {
  const firstInnings: MatchEvent[] = [run(6), run(4), ...dots(10), { t: 'next' }];

  it('sets the target to one more than the first innings', () => {
    expect(score(play(firstInnings)).target).toBe(11);
  });

  it('ends as soon as the chase is won, by wickets remaining', () => {
    const s = score(play([...firstInnings, out(), run(6), run(6)]));
    expect(s.phase).toBe('result');
    expect(s.result).toEqual({ winner: 1, text: 'Tigers won by 9 wickets' });
  });

  it('gives the win to the first side by runs when the chase falls short', () => {
    const s = score(play([...firstInnings, run(1), ...dots(11)]));
    expect(s.result).toEqual({ winner: 0, text: 'Lions won by 9 runs' });
  });

  it('uses singular wording for a margin of one', () => {
    const s = score(play([...firstInnings, run(6), run(3), ...dots(10)]));
    expect(s.result?.text).toBe('Lions won by 1 run');
  });

  it('calls a tie', () => {
    const s = score(play([...firstInnings, run(6), run(4), ...dots(10)]));
    expect(s.result).toEqual({ winner: null, text: 'Match tied' });
  });

  it('can be won off a wide', () => {
    const s = score(play([...firstInnings, run(6), run(4), wide()]));
    expect(s.result?.winner).toBe(1);
  });

  it('handles a first innings of zero', () => {
    const s = score(play([...dots(12), { t: 'next' }, run(1)]));
    expect(s.target).toBe(1);
    expect(s.result?.winner).toBe(1);
  });
});

describe('undo', () => {
  it('removes the last ball', () => {
    const m = undo(play([run(4), run(6)]));
    expect(score(m).live.total).toBe(4);
  });

  it('reopens an innings closed by its last ball', () => {
    const m = undo(play(dots(12)));
    expect(score(m).phase).toBe('first');
    expect(score(m).live.legalBalls).toBe(11);
  });

  it('reopens a finished match', () => {
    const m = undo(play([run(1), ...dots(11), { t: 'next' }, run(6)]));
    expect(score(m).phase).toBe('second');
  });

  it('steps back from the second innings to the break', () => {
    const m = undo(play([...dots(12), { t: 'next' }]));
    expect(score(m).phase).toBe('break');
  });

  it('does nothing on an empty match', () => {
    expect(undo(play([])).events).toEqual([]);
  });
});

describe('sharing the score', () => {
  const firstInnings: MatchEvent[] = [run(6), run(4), ...dots(10)];

  it('shows the over in progress during the first innings', () => {
    expect(shareText(play([run(2), wide()]))).toBe(
      'Lions v Tigers\nLions 3/0 (0.1/2 ov)\nThis over: 2 Wd',
    );
  });

  it('shows the target at the innings break', () => {
    expect(shareText(play(firstInnings))).toBe(
      'Lions v Tigers\nLions 10/0 (2.0/2 ov)\nTigers need 11 to win',
    );
  });

  it('shows both innings and the equation during the chase', () => {
    expect(shareText(play([...firstInnings, { t: 'next' }, run(1)]))).toBe(
      'Lions v Tigers\nLions 10/0 (2.0/2 ov)\nTigers 1/0 (0.1/2 ov)\nNeed 10 from 11 balls\nThis over: 1',
    );
  });

  it('shows the result when the match is over', () => {
    expect(shareText(play([...firstInnings, { t: 'next' }, run(6), run(6)]))).toBe(
      'Lions v Tigers\nLions 10/0 (2.0/2 ov)\nTigers 12/0 (0.2/2 ov)\nTigers won by 10 wickets',
    );
  });
});

describe('display', () => {
  it.each([
    [run(0), '0'],
    [run(4), '4'],
    [out(), 'W'],
    [out(2), 'W+2'],
    [wide(), 'Wd'],
    [wide(2), 'Wd+2'],
    [noball(), 'Nb'],
    [noball(6), 'Nb+6'],
    [{ t: 'ball', kind: 'wide', runs: 0, wicket: true } as Ball, 'Wd+W'],
    [{ t: 'ball', kind: 'bye', runs: 2 } as Ball, '2b'],
    [{ t: 'ball', kind: 'legbye', runs: 1 } as Ball, '1lb'],
  ])('labels %j as %s', (ball, label) => {
    expect(entryLabel(ball)).toBe(label);
  });

  it('summarises extras', () => {
    const { live } = score(play([wide(1), noball(), { t: 'penalty' }]));
    expect(extrasText(live)).toBe('Extras 8 (wd 2, nb 1, b 0, lb 0, pen 5)');
  });

  it('calculates run rate per over', () => {
    expect(runRate(9, 6)).toBe('9.00');
    expect(runRate(10, 4)).toBe('15.00');
    expect(runRate(5, 0)).toBe('0.00');
  });
});
