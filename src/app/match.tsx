import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  ConfirmSheet,
  ExtraKind,
  ExtraSheet,
  MoreSheet,
  OversSheet,
  ShareSheet,
  WicketSheet,
} from '@/components/sheets';
import { BallChip, OverRow } from '@/components/ui';
import {
  BALLS_PER_OVER,
  Ball,
  ClosedReason,
  Innings,
  Match,
  OverEntry,
  chaseText,
  entryRuns,
  extrasText,
  formatOvers,
  overRuns,
  record,
  runRate,
  score,
  undo,
} from '@/engine/match';
import { newLiveId } from '@/live/relay';
import { useLivePublisher } from '@/live/useLivePublisher';
import { useMatch } from '@/state/MatchContext';
import { GREEN, TEAM_COLORS, colors } from '@/theme';

type SheetName = ExtraKind | 'wicket' | 'overs' | 'share' | 'more' | 'confirmEnd' | 'confirmNew';
type Flash = { id: number; text: string };

const EXTRA_KEYS: { kind: ExtraKind; label: string }[] = [
  { kind: 'wide', label: 'Wide' },
  { kind: 'noball', label: 'No ball' },
  { kind: 'bye', label: 'Bye' },
  { kind: 'legbye', label: 'Leg bye' },
];

const COMPACT_HEIGHT = 700;

const CLOSED_TEXT: Record<ClosedReason, string> = {
  overs: 'Overs complete',
  allout: 'All out',
  target: 'Target reached',
  ended: 'Innings ended',
};

function buzz(heavy: boolean) {
  const done =
    Platform.OS === 'android'
      ? Haptics.performAndroidHapticsAsync(
          heavy ? Haptics.AndroidHaptics.Long_Press : Haptics.AndroidHaptics.Keyboard_Tap,
        )
      : Haptics.impactAsync(
          heavy ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light,
        );
  done.catch(() => {});
}

function flashText(entry: OverEntry): string {
  if (entry.t === 'ball' && entry.wicket) return 'OUT';
  if (entry.t === 'ball' && entry.kind === 'run') {
    if (entry.runs === 0) return 'Dot ball';
    if (entry.runs === 4) return 'FOUR';
    if (entry.runs === 6) return 'SIX';
  }
  return `+${entryRuns(entry)}`;
}

export default function MatchRoute() {
  const { hydrated, match, updateMatch, clearMatch } = useMatch();
  useKeepAwake();
  if (!hydrated) return null;
  if (!match) return <Redirect href="/" />;
  return <MatchScreen match={match} onChange={updateMatch} onNewMatch={clearMatch} />;
}

function MatchScreen({
  match,
  onChange,
  onNewMatch,
}: {
  match: Match;
  onChange: (match: Match) => void;
  onNewMatch: () => void;
}) {
  const insets = useSafeAreaInsets();
  const scored = score(match);
  const { phase, first, second, live, target, result } = scored;
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [pulse] = useState(() => new Animated.Value(1));
  const liveStatus = useLivePublisher(match);

  const colorIndex =
    phase === 'result' ? (result?.winner ?? 1) : phase === 'second' ? 1 : 0;
  const [teamColor] = useState(() => new Animated.Value(colorIndex));
  useEffect(() => {
    Animated.timing(teamColor, {
      toValue: colorIndex,
      duration: 450,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [colorIndex, teamColor]);

  const addEntry = (entry: OverEntry) => {
    onChange(record(match, entry));
    setSheet(null);
    const heavy = entry.t === 'ball' && !!entry.wicket;
    buzz(heavy);
    setFlash({ id: match.events.length, text: flashText(entry) });
    pulse.setValue(1.12);
    Animated.spring(pulse, { toValue: 1, friction: 5, useNativeDriver: true }).start();
  };
  const ball = (kind: Ball['kind'], runs: number) => addEntry({ t: 'ball', kind, runs });
  const stepBack = () => {
    setFlash(null);
    onChange(undo(match));
  };

  const inningsPlayed = second ? [first, second] : [first];
  const canUndo = match.events.length > 0;
  const showShare = () => setSheet('share');

  return (
    <Animated.View
      style={[
        styles.screen,
        {
          paddingTop: insets.top + 8,
          backgroundColor: teamColor.interpolate({
            inputRange: [0, 1],
            outputRange: [...TEAM_COLORS],
          }),
        },
      ]}
    >
      <StatusBar style="dark" />
      <View style={styles.column}>
        {phase === 'first' || phase === 'second' ? (
          <>
            <LiveScore
              match={match}
              innings={live}
              target={target}
              isChase={phase === 'second'}
              pulse={pulse}
              flash={flash}
            />
            <ThisOver innings={live} />
            <OversHistory match={match} live={live} earlier={second ? first : null} />
            <View style={[styles.deck, { paddingBottom: insets.bottom + 6 }]}>
              <ScoringPad
                accent={TEAM_COLORS[live.batting]}
                onRuns={(runs) => ball('run', runs)}
                onWicket={() => setSheet('wicket')}
                onExtra={setSheet}
              />
              <View style={styles.toolbar}>
                <ToolButton label="Undo" onDeck disabled={!canUndo} onPress={stepBack} />
                <ToolButton label="Share" onDeck onPress={showShare} />
                <ToolButton label="More" onDeck onPress={() => setSheet('more')} />
              </View>
            </View>
          </>
        ) : (
          <SummaryScreen
            match={match}
            innings={inningsPlayed}
            heading={phase === 'result' ? (result?.text ?? '') : 'Innings break'}
            detail={
              phase === 'break'
                ? `${match.teams[1]} need ${target} to win from ${match.overs * BALLS_PER_OVER} balls`
                : null
            }
            primaryLabel={phase === 'break' ? 'Start 2nd innings' : 'New match'}
            onPrimary={() =>
              phase === 'break' ? onChange(record(match, { t: 'next' })) : onNewMatch()
            }
            onUndo={stepBack}
            onShowOvers={() => setSheet('overs')}
            onShare={showShare}
          />
        )}
      </View>

      {sheet === 'wide' || sheet === 'noball' || sheet === 'bye' || sheet === 'legbye' ? (
        <ExtraSheet kind={sheet} onPick={addEntry} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'wicket' ? <WicketSheet onPick={addEntry} onClose={() => setSheet(null)} /> : null}
      {sheet === 'overs' ? (
        <OversSheet match={match} innings={inningsPlayed} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'share' ? (
        <ShareSheet
          match={match}
          liveStatus={liveStatus}
          onStartLive={() => onChange({ ...match, liveId: newLiveId() })}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'more' ? (
        <MoreSheet
          onPenalty={() => addEntry({ t: 'penalty' })}
          onEndInnings={() => setSheet('confirmEnd')}
          onNewMatch={() => setSheet('confirmNew')}
          onHistory={() => {
            setSheet(null);
            router.push('/history');
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'confirmEnd' ? (
        <ConfirmSheet
          title="End this innings?"
          subtitle={`${match.teams[live.batting]} finish on ${live.total}/${live.wickets}. Undo brings the innings back.`}
          confirmLabel="End innings"
          onConfirm={() => {
            onChange(record(match, { t: 'end' }));
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      ) : null}
      {sheet === 'confirmNew' ? (
        <ConfirmSheet
          title="Abandon this match?"
          subtitle="The current scores will be deleted. This can't be undone."
          confirmLabel="Abandon match"
          onConfirm={onNewMatch}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </Animated.View>
  );
}

function LiveScore({
  match,
  innings,
  target,
  isChase,
  pulse,
  flash,
}: {
  match: Match;
  innings: Innings;
  target: number | null;
  isChase: boolean;
  pulse: Animated.Value;
  flash: Flash | null;
}) {
  const { width, height } = useWindowDimensions();
  const fontSize = Math.min(width * 0.22, height * 0.1, 96);
  const ballsLeft = match.overs * BALLS_PER_OVER - innings.legalBalls;

  return (
    <View style={styles.live}>
      <View style={styles.flashSlot}>
        {flash ? <FlashText key={flash.id} text={flash.text} /> : null}
      </View>
      <Text numberOfLines={1} style={styles.team}>
        {match.teams[innings.batting]}
      </Text>
      <Text style={styles.inningsLabel}>{isChase ? '2nd innings' : '1st innings'}</Text>
      <Animated.Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${innings.total} for ${innings.wickets}`}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[
          styles.score,
          { fontSize, lineHeight: fontSize * 1.2, transform: [{ scale: pulse }] },
        ]}
      >
        {innings.total}/{innings.wickets}
      </Animated.Text>
      <Text style={styles.overs}>
        Overs {formatOvers(innings.legalBalls)} / {match.overs}
      </Text>
      <Text style={styles.rate}>
        {isChase && target !== null
          ? `${chaseText(match, innings, target)} · Req. rate ${runRate(target - innings.total, ballsLeft)}`
          : `Run rate ${runRate(innings.total, innings.legalBalls)}`}
      </Text>
    </View>
  );
}

function FlashText({ text }: { text: string }) {
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [progress]);

  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        styles.flash,
        {
          opacity: progress.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
          transform: [
            { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [4, -8] }) },
          ],
        },
      ]}
    >
      {text}
    </Animated.Text>
  );
}

function ThisOver({ innings }: { innings: Innings }) {
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const justFinished = innings.current.length === 0 && innings.overs.length > 0;
  const entries = justFinished ? innings.overs[innings.overs.length - 1] : innings.current;
  const label = justFinished
    ? `Over ${innings.overs.length} complete · ${overRuns(entries)} runs`
    : `This over · Over ${innings.overs.length + 1}`;

  return (
    <View style={styles.thisOver}>
      <Text style={styles.thisOverLabel}>{label}</Text>
      <ScrollView
        ref={strip}
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={() => strip.current?.scrollToEnd({ animated: false })}
        contentContainerStyle={styles.chips}
        style={styles.chipStrip}
      >
        {entries.map((entry, i) => (
          <BallChip key={i} entry={entry} onTeam />
        ))}
      </ScrollView>
    </View>
  );
}

function InningsHistory({
  innings,
  hideLatest = false,
}: {
  innings: Innings;
  hideLatest?: boolean;
}) {
  const overs = hideLatest ? innings.overs.slice(0, -1) : innings.overs;
  return (
    <>
      {overs
        .map((entries, index) => <OverRow key={index} number={index + 1} entries={entries} />)
        .reverse()}
    </>
  );
}

function OversHistory({
  match,
  live,
  earlier,
}: {
  match: Match;
  live: Innings;
  earlier: Innings | null;
}) {
  // A just-finished over is already on show in the strip above.
  const hideLatest = live.current.length === 0;

  return (
    <ScrollView style={styles.history} contentContainerStyle={styles.historyContent}>
      <Text style={styles.historyNote}>{extrasText(live)}</Text>
      <InningsHistory innings={live} hideLatest={hideLatest} />
      {earlier ? (
        <>
          <Text style={styles.historyHeading}>
            {match.teams[earlier.batting]} {earlier.total}/{earlier.wickets} (
            {formatOvers(earlier.legalBalls)}) · {extrasText(earlier)}
          </Text>
          <InningsHistory innings={earlier} />
          {earlier.current.length > 0 ? (
            <OverRow number={earlier.overs.length + 1} entries={earlier.current} />
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function ScoringPad({
  accent,
  onRuns,
  onWicket,
  onExtra,
}: {
  accent: string;
  onRuns: (runs: number) => void;
  onWicket: () => void;
  onExtra: (kind: ExtraKind) => void;
}) {
  const compact = useWindowDimensions().height < COMPACT_HEIGHT;
  return (
    <View style={styles.pad}>
      <View style={styles.padRow}>
        {[0, 1, 2, 3].map((runs) => (
          <RunKey key={runs} runs={runs} compact={compact} onPress={onRuns} />
        ))}
      </View>
      <View style={styles.padRow}>
        {[4, 5, 6].map((runs) => (
          <RunKey
            key={runs}
            runs={runs}
            accent={runs === 5 ? undefined : accent}
            compact={compact}
            onPress={onRuns}
          />
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Wicket"
          onPress={onWicket}
          style={({ pressed }) => [
            styles.key,
            compact && styles.keyCompact,
            styles.keyWicket,
            pressed && styles.keyPressedSolid,
          ]}
        >
          <Text style={styles.keyWicketText}>W</Text>
        </Pressable>
      </View>
      <View style={styles.padRow}>
        {EXTRA_KEYS.map(({ kind, label }) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            onPress={() => onExtra(kind)}
            style={({ pressed }) => [
              styles.key,
              styles.keyExtra,
              compact && styles.keyExtraCompact,
              pressed && styles.keyPressed,
            ]}
          >
            <Text maxFontSizeMultiplier={1.2} style={styles.keyExtraText}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function RunKey({
  runs,
  accent,
  compact,
  onPress,
}: {
  runs: number;
  /** Fills the key with the batting side's colour, used for boundaries. */
  accent?: string;
  compact: boolean;
  onPress: (runs: number) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${runs} run${runs === 1 ? '' : 's'}`}
      onPress={() => onPress(runs)}
      style={({ pressed }) => [
        styles.key,
        compact && styles.keyCompact,
        accent ? { backgroundColor: accent } : null,
        pressed && (accent ? styles.keyPressedSolid : styles.keyPressed),
      ]}
    >
      <Text maxFontSizeMultiplier={1.2} style={[styles.keyText, accent ? styles.keyStrongText : null]}>
        {runs}
      </Text>
    </Pressable>
  );
}

function ToolButton({
  label,
  onDeck = false,
  disabled = false,
  onPress,
}: {
  label: string;
  onDeck?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tool,
        pressed && (onDeck ? styles.keyPressed : styles.toolPressedOnTeam),
        disabled && styles.toolDisabled,
      ]}
    >
      <Text maxFontSizeMultiplier={1.2} style={[styles.toolText, onDeck && styles.toolTextOnDeck]}>
        {label}
      </Text>
    </Pressable>
  );
}

function SummaryScreen({
  match,
  innings,
  heading,
  detail,
  primaryLabel,
  onPrimary,
  onUndo,
  onShowOvers,
  onShare,
}: {
  match: Match;
  innings: Innings[];
  heading: string;
  detail: string | null;
  primaryLabel: string;
  onPrimary: () => void;
  onUndo: () => void;
  onShowOvers: () => void;
  onShare: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.summary, { paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.summaryBody}>
        <Text style={styles.summaryHeading}>{heading}</Text>
        {detail ? <Text style={styles.summaryDetail}>{detail}</Text> : null}
        {innings.map((inn) => (
          <View key={inn.batting} style={styles.summaryRow}>
            <View style={styles.summaryTeam}>
              <Text numberOfLines={1} style={styles.summaryTeamName}>
                {match.teams[inn.batting]}
              </Text>
              <Text style={styles.summaryNote}>
                {formatOvers(inn.legalBalls)} overs · {inn.closed ? CLOSED_TEXT[inn.closed] : ''}
              </Text>
            </View>
            <Text style={styles.summaryScore}>
              {inn.total}/{inn.wickets}
            </Text>
          </View>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onPrimary}
        style={({ pressed }) => [styles.primary, pressed && styles.keyPressedSolid]}
      >
        <Text numberOfLines={1} style={styles.primaryText}>
          {primaryLabel}
        </Text>
      </Pressable>
      <View style={styles.toolbar}>
        <ToolButton label="Undo" onPress={onUndo} />
        <ToolButton label="Overs" onPress={onShowOvers} />
        <ToolButton label="Share" onPress={onShare} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 16,
  },
  live: { alignItems: 'center' },
  team: { color: colors.ink, fontSize: 24, fontWeight: '800' },
  inningsLabel: { color: colors.onTeamMuted, fontSize: 14, fontWeight: '600', marginTop: 2 },
  score: {
    color: colors.ink,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  flashSlot: { height: 28, justifyContent: 'center' },
  flash: { color: colors.ink, fontSize: 18, fontWeight: '900' },
  overs: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rate: { color: colors.onTeamMuted, fontSize: 14, fontWeight: '600', marginTop: 4 },
  thisOver: { paddingTop: 10, paddingBottom: 8, gap: 6 },
  thisOverLabel: { color: colors.onTeamMuted, fontSize: 13, fontWeight: '700' },
  chipStrip: { height: 36, flexGrow: 0 },
  chips: { flexDirection: 'row', gap: 6 },
  history: { flex: 1, marginBottom: 10 },
  historyContent: { gap: 8 },
  historyNote: { color: colors.onTeamMuted, fontSize: 13, fontWeight: '600' },
  historyHeading: { color: colors.ink, fontSize: 13, fontWeight: '700', marginTop: 8 },
  deck: {
    marginHorizontal: -16,
    paddingHorizontal: 14,
    paddingTop: 14,
    backgroundColor: colors.ink,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  pad: { gap: 8 },
  padRow: { flexDirection: 'row', gap: 8 },
  key: {
    flex: 1,
    height: 64,
    borderRadius: 18,
    backgroundColor: colors.deckKey,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyCompact: { height: 48 },
  keyExtraCompact: { height: 42 },
  keyPressed: { backgroundColor: colors.deckKeyPressed },
  keyPressedSolid: { opacity: 0.75 },
  keyText: { color: colors.white, fontSize: 30, fontWeight: '800' },
  keyStrongText: { color: colors.ink },
  keyWicket: { backgroundColor: colors.danger },
  keyWicketText: { color: colors.white, fontSize: 30, fontWeight: '800' },
  keyExtra: { height: 52, paddingHorizontal: 2 },
  keyExtraText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  toolbar: { flexDirection: 'row', gap: 8, marginTop: 8 },
  tool: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolPressedOnTeam: { backgroundColor: colors.onTeamKeyPressed },
  toolDisabled: { opacity: 0.4 },
  toolText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  toolTextOnDeck: { color: colors.white },
  summary: { flex: 1 },
  summaryBody: { flex: 1, justifyContent: 'center', gap: 16 },
  summaryHeading: { color: colors.ink, fontSize: 36, fontWeight: '900' },
  summaryDetail: { color: colors.ink, fontSize: 18, fontWeight: '600' },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.onTeamKey,
    borderRadius: 22,
    padding: 16,
  },
  summaryTeam: { flex: 1 },
  summaryTeamName: { color: colors.ink, fontSize: 20, fontWeight: '800' },
  summaryNote: { color: colors.onTeamMuted, fontSize: 14, marginTop: 2 },
  summaryScore: {
    color: colors.ink,
    fontSize: 32,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  primary: {
    height: 62,
    borderRadius: 22,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryText: { color: GREEN, fontSize: 18, fontWeight: '800' },
});
