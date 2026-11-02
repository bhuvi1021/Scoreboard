import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { QrCode } from '@/components/QrCode';
import { BallChip, Choice, RunPicker, Sheet, SheetButton } from '@/components/ui';
import {
  Ball,
  Innings,
  Match,
  OverEntry,
  PENALTY_RUNS,
  extrasText,
  formatOvers,
  overRuns,
  shareText,
} from '@/engine/match';
import { liveGapSeconds } from '@/engine/live';
import { viewerLink } from '@/live/relay';
import { LiveStatus } from '@/live/useLivePublisher';
import { colors } from '@/theme';

const RUNS = [0, 1, 2, 3, 4, 5, 6];

export type ExtraKind = 'wide' | 'noball' | 'bye' | 'legbye';

const EXTRA_SHEETS: Record<ExtraKind, { title: string; subtitle: string; values: number[] }> = {
  wide: {
    title: 'Wide',
    subtitle: '1 run is added and the ball is bowled again. Any runs taken as well?',
    values: [0, 1, 2, 3, 4, 5],
  },
  noball: {
    title: 'No ball',
    subtitle: '1 run is added and the ball is bowled again. Runs scored off it?',
    values: RUNS,
  },
  bye: {
    title: 'Bye',
    subtitle: 'The ball counts. How many byes were taken?',
    values: [1, 2, 3, 4, 5, 6],
  },
  legbye: {
    title: 'Leg bye',
    subtitle: 'The ball counts. How many leg byes were taken?',
    values: [1, 2, 3, 4, 5, 6],
  },
};

export function ExtraSheet({
  kind,
  onPick,
  onClose,
}: {
  kind: ExtraKind;
  onPick: (ball: Ball) => void;
  onClose: () => void;
}) {
  const { title, subtitle, values } = EXTRA_SHEETS[kind];
  return (
    <Sheet title={title} subtitle={subtitle} onClose={onClose}>
      <RunPicker values={values} onPick={(runs) => onPick({ t: 'ball', kind, runs })} />
    </Sheet>
  );
}

type Delivery = 'run' | 'wide' | 'noball';
const DELIVERIES: { kind: Delivery; label: string }[] = [
  { kind: 'run', label: 'Normal ball' },
  { kind: 'wide', label: 'Wide' },
  { kind: 'noball', label: 'No ball' },
];

export function WicketSheet({
  onPick,
  onClose,
}: {
  onPick: (ball: Ball) => void;
  onClose: () => void;
}) {
  const [delivery, setDelivery] = useState<Delivery>('run');

  return (
    <Sheet title="Wicket" subtitle="Tap the runs completed to record it." onClose={onClose}>
      <Text style={styles.heading}>Delivery</Text>
      <View style={styles.choices}>
        {DELIVERIES.map(({ kind, label }) => (
          <Choice
            key={kind}
            label={label}
            selected={delivery === kind}
            onPress={() => setDelivery(kind)}
          />
        ))}
      </View>
      <Text style={styles.heading}>Runs completed</Text>
      <RunPicker
        values={RUNS}
        onPick={(runs) => onPick({ t: 'ball', kind: delivery, runs, wicket: true })}
      />
    </Sheet>
  );
}

export function MoreSheet({
  onPenalty,
  onEndInnings,
  onNewMatch,
  onHistory,
  onClose,
}: {
  onPenalty: () => void;
  onEndInnings: () => void;
  onNewMatch: () => void;
  onHistory: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="More" onClose={onClose}>
      <SheetButton label={`Penalty runs (+${PENALTY_RUNS})`} onPress={onPenalty} />
      <SheetButton label="End innings" onPress={onEndInnings} />
      <SheetButton label="Match history" onPress={onHistory} />
      <SheetButton label="New match" onPress={onNewMatch} />
    </Sheet>
  );
}

export function ConfirmSheet({
  title,
  subtitle,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  subtitle: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} subtitle={subtitle} onClose={onClose}>
      <SheetButton label={confirmLabel} tone="danger" onPress={onConfirm} />
      <SheetButton label="Cancel" onPress={onClose} />
    </Sheet>
  );
}

function liveStatusText(status: LiveStatus, overs: number): string {
  if (status === 'starting') return 'Connecting…';
  if (status === 'offline') return 'No internet. The score will send when you are back online.';
  if (status === 'limit') {
    return 'Daily limit for live updates reached. Retrying every 5 minutes. Scoring is not affected.';
  }
  return `Live. Viewers get updates within about ${liveGapSeconds(overs)} seconds.`;
}

export function ShareSheet({
  match,
  liveStatus,
  onStartLive,
  onClose,
}: {
  match: Match;
  liveStatus: LiveStatus;
  onStartLive: () => void;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [mode, setMode] = useState<'live' | 'offline'>('live');
  const qrSize = Math.min(width - 40, height * 0.42, 320);
  const link = match.liveId ? viewerLink(match.liveId) : null;
  const offlineText = shareText(match);

  return (
    <Sheet title="Share score" onClose={onClose}>
      <View style={styles.choices}>
        <Choice label="Live" selected={mode === 'live'} onPress={() => setMode('live')} />
        <Choice
          label="Without internet"
          selected={mode === 'offline'}
          onPress={() => setMode('offline')}
        />
      </View>

      {mode === 'offline' ? (
        <>
          <Text style={styles.shareNote}>
            Shows the score right now, with no internet on either phone. Scan again for the latest.
          </Text>
          <QrCode value={offlineText} size={qrSize} accessibilityLabel={offlineText} />
        </>
      ) : null}

      {mode === 'live' && !match.liveId ? (
        <>
          <Text style={styles.shareNote}>
            Anyone who scans the QR code can watch the score update in their browser, with no app.
            Your phone and theirs need internet. Team names and scores are sent through ntfy.sh, a
            free public service, and anyone with the code can see them.
          </Text>
          <SheetButton label="Start live score" tone="primary" onPress={onStartLive} />
        </>
      ) : null}

      {mode === 'live' && link ? (
        <>
          <Text style={styles.shareNote}>{liveStatusText(liveStatus, match.overs)}</Text>
          {link.url ? (
            <QrCode value={link.url} size={qrSize} accessibilityLabel="Live score QR code" />
          ) : null}
          {!link.reachable ? (
            <Text style={styles.shareWarning}>
              Other phones can’t open this QR code yet. Publish the app online first.
            </Text>
          ) : null}
        </>
      ) : null}

      <SheetButton label="Close" onPress={onClose} />
    </Sheet>
  );
}

function InningsLog({ match, innings }: { match: Match; innings: Innings }) {
  const overs: OverEntry[][] = [...innings.overs];
  if (innings.current.length > 0) overs.push(innings.current);

  return (
    <View style={styles.innings}>
      <Text style={styles.inningsTitle}>
        {match.teams[innings.batting]} {innings.total}/{innings.wickets} (
        {formatOvers(innings.legalBalls)})
      </Text>
      <Text style={styles.extras}>{extrasText(innings)}</Text>
      {overs.length === 0 ? <Text style={styles.extras}>No balls bowled yet</Text> : null}
      {overs
        .map((entries, index) => (
          <View key={index} style={styles.over}>
            <Text style={styles.overTitle}>
              Over {index + 1} · {overRuns(entries)} runs
            </Text>
            <View style={styles.chips}>
              {entries.map((entry, i) => (
                <BallChip key={i} entry={entry} />
              ))}
            </View>
          </View>
        ))
        .reverse()}
    </View>
  );
}

export function OversSheet({
  match,
  innings,
  onClose,
}: {
  match: Match;
  innings: Innings[];
  onClose: () => void;
}) {
  return (
    <Sheet title="Overs" onClose={onClose}>
      <ScrollView style={styles.log}>
        {[...innings].reverse().map((inn) => (
          <InningsLog key={inn.batting} match={match} innings={inn} />
        ))}
      </ScrollView>
      <SheetButton label="Close" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 13, fontWeight: '700', color: colors.muted, marginTop: 4 },
  shareNote: { fontSize: 15, color: colors.muted },
  shareWarning: { fontSize: 15, fontWeight: '700', color: colors.danger },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  log: { flexGrow: 0 },
  innings: { gap: 12, marginBottom: 20 },
  inningsTitle: { fontSize: 18, fontWeight: '800', color: colors.ink },
  extras: { fontSize: 14, color: colors.muted, marginTop: -6 },
  over: { gap: 6, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  overTitle: { fontSize: 14, fontWeight: '600', color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
