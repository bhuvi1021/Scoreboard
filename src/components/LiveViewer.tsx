import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BallChip, OverRow } from '@/components/ui';
import { LiveInningsScore, LiveSnapshot, parseRelayEvent } from '@/engine/live';
import { formatOvers, runRate } from '@/engine/match';
import { subscribeUrl } from '@/live/relay';
import { TEAM_COLORS, colors } from '@/theme';

const CLOCK_TICK_MS = 5000;

function ageText(seconds: number): string {
  if (seconds < 10) return 'Updated just now';
  if (seconds < 60) return `Updated ${seconds}s ago`;
  return `Updated ${Math.floor(seconds / 60)} min ago`;
}

/** Read-only score page that opens when someone scans the live QR code. */
export function LiveViewer({ liveId }: { liveId: string | null }) {
  const insets = useSafeAreaInsets();
  const [snapshot, setSnapshot] = useState<LiveSnapshot | null>(null);
  const [connected, setConnected] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!liveId || typeof EventSource === 'undefined') return;
    const source = new EventSource(subscribeUrl(liveId));
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => {
      const update = parseRelayEvent(event.data);
      if (!update) return;
      setConnected(true);
      setNow(Date.now());
      setSnapshot((current) => (current && current.at > update.at ? current : update));
    };
    return () => source.close();
  }, [liveId]);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(clock);
  }, []);

  if (!snapshot) {
    return (
      <View style={[styles.waiting, { paddingTop: insets.top + 24 }]}>
        <StatusBar style="dark" />
        <Text style={styles.waitingTitle}>{liveId ? 'Waiting for the score' : 'Link not valid'}</Text>
        <Text style={styles.waitingText}>
          {liveId
            ? 'The score appears here as soon as the scorer sends an update. Scores stay available for 12 hours.'
            : 'Scan the QR code on the scorer’s phone again.'}
        </Text>
      </View>
    );
  }

  const background = TEAM_COLORS[snapshot.winner ?? snapshot.batting];
  const ageSeconds = Math.max(0, Math.round((now - snapshot.at) / 1000));

  return (
    <ScrollView
      style={{ backgroundColor: background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <StatusBar style="dark" />
      <View style={styles.statusRow}>
        <View
          style={[styles.statusDot, snapshot.result || !connected ? styles.statusDotOff : null]}
        />
        <Text style={styles.statusText}>
          {snapshot.result
            ? 'Final score'
            : connected
              ? `Live · ${ageText(ageSeconds)}`
              : 'Reconnecting…'}
        </Text>
      </View>

      <LiveBody snapshot={snapshot} />
    </ScrollView>
  );
}

function InningsLine({ snapshot, team, score }: {
  snapshot: LiveSnapshot;
  team: 0 | 1;
  score: LiveInningsScore;
}) {
  return (
    <View style={styles.inningsRow}>
      <Text numberOfLines={1} style={styles.inningsTeam}>
        {snapshot.teams[team]}
      </Text>
      <Text style={styles.inningsScore}>
        {score.total}/{score.wickets}
      </Text>
      <Text style={styles.inningsOvers}>({formatOvers(score.legalBalls)})</Text>
    </View>
  );
}

function headline(snapshot: LiveSnapshot, live: LiveInningsScore): string {
  const { phase, target, teams, overs, result } = snapshot;
  if (result) return result;
  if (phase === 'break') return `Innings break · ${teams[1]} need ${target} to win`;
  if (phase === 'second' && target !== null) {
    const runs = target - live.total;
    const balls = overs * 6 - live.legalBalls;
    return `Need ${runs} from ${balls} ball${balls === 1 ? '' : 's'} · Req. rate ${runRate(runs, balls)}`;
  }
  return `Run rate ${runRate(live.total, live.legalBalls)}`;
}

function LiveBody({ snapshot }: { snapshot: LiveSnapshot }) {
  const { teams, batting, overs, first, second, thisOver, recent } = snapshot;
  const live = second ?? first;

  return (
    <>
      <View style={styles.main}>
        <Text numberOfLines={1} style={styles.team}>
          {teams[batting]}
        </Text>
        <Text style={styles.score}>
          {live.total}/{live.wickets}
        </Text>
        <Text style={styles.overs}>
          Overs {formatOvers(live.legalBalls)} / {overs}
        </Text>
        <Text style={styles.headline}>{headline(snapshot, live)}</Text>
      </View>

      {second ? <InningsLine snapshot={snapshot} team={0} score={first} /> : null}

      {thisOver.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>This over</Text>
          <View style={styles.chips}>
            {thisOver.map((entry, i) => (
              <BallChip key={i} entry={entry} onTeam />
            ))}
          </View>
        </View>
      ) : null}

      {recent.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Recent overs</Text>
          {recent.map((over) => (
            <OverRow key={over.number} number={over.number} entries={over.entries} />
          ))}
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  waiting: { flex: 1, backgroundColor: colors.page, padding: 24, gap: 8 },
  waitingTitle: { fontSize: 28, fontWeight: '900', color: colors.ink },
  waitingText: { fontSize: 16, color: colors.muted },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 16,
    gap: 16,
  },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger },
  statusDotOff: { backgroundColor: colors.onTeamMuted },
  statusText: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  main: { alignItems: 'center' },
  team: { color: colors.ink, fontSize: 26, fontWeight: '800' },
  score: {
    color: colors.ink,
    fontSize: 88,
    lineHeight: 104,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  overs: { color: colors.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  headline: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
  },
  inningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.onTeamKey,
    borderRadius: 18,
    padding: 14,
  },
  inningsTeam: { flex: 1, color: colors.ink, fontSize: 16, fontWeight: '700' },
  inningsScore: { color: colors.ink, fontSize: 20, fontWeight: '900' },
  inningsOvers: { color: colors.onTeamMuted, fontSize: 14, fontWeight: '600' },
  section: { gap: 8 },
  sectionLabel: { color: colors.onTeamMuted, fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
