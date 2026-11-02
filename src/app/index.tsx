import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LiveViewer } from '@/components/LiveViewer';
import { isValidLiveId } from '@/live/relay';
import { MatchSetup, useMatch } from '@/state/MatchContext';
import { GREEN, TEAM_COLORS, colors } from '@/theme';

const OVER_PRESETS = [5, 10, 20, 50];
const MAX_OVERS = 50;
const MAX_PLAYERS = 15;

export default function SetupRoute() {
  const { hydrated, match, setup, startMatch } = useMatch();
  const { m } = useLocalSearchParams<{ m?: string }>();
  // Pre-built web pages know nothing about saved data or the link, so wait for the browser.
  if (!hydrated) return null;
  if (m !== undefined) return <LiveViewer liveId={isValidLiveId(m) ? m : null} />;
  if (match) return <Redirect href="/match" />;
  return <SetupScreen initial={setup} onStart={startMatch} />;
}

function SetupScreen({
  initial,
  onStart,
}: {
  initial: MatchSetup;
  onStart: (setup: MatchSetup) => void;
}) {
  const insets = useSafeAreaInsets();
  const [teams, setTeams] = useState(initial.teams);
  const [overs, setOvers] = useState(initial.overs);
  const [players, setPlayers] = useState(initial.players);

  const setTeam = (index: 0 | 1, name: string) => {
    setTeams((t) => (index === 0 ? [name, t[1]] : [t[0], name]));
  };

  const start = () => {
    onStart({
      teams: [teams[0].trim() || 'Team 1', teams[1].trim() || 'Team 2'],
      overs,
      players,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <View style={styles.mark}>
          <View style={[styles.markDot, { backgroundColor: TEAM_COLORS[0] }]} />
          <View style={[styles.markDot, styles.markDotOverlap, { backgroundColor: TEAM_COLORS[1] }]} />
        </View>
        <Text style={styles.title}>New match</Text>

        <TeamInput
          index={0}
          caption="Bats first"
          value={teams[0]}
          onChange={(name) => setTeam(0, name)}
        />
        <TeamInput
          index={1}
          caption="Bats second"
          value={teams[1]}
          onChange={(name) => setTeam(1, name)}
        />

        <View style={styles.section}>
          <Stepper label="Overs per side" value={overs} min={1} max={MAX_OVERS} onChange={setOvers} />
          <View style={styles.presets}>
            {OVER_PRESETS.map((preset) => (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityLabel={`${preset} overs`}
                accessibilityState={{ selected: overs === preset }}
                onPress={() => setOvers(preset)}
                style={[styles.preset, overs === preset && styles.presetOn]}
              >
                <Text style={[styles.presetText, overs === preset && styles.presetTextOn]}>
                  {preset}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Stepper
            label="Players per side"
            value={players}
            min={2}
            max={MAX_PLAYERS}
            onChange={setPlayers}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={start}
          style={({ pressed }) => [styles.start, pressed && styles.pressed]}
        >
          <Text style={styles.startText}>Start match</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/history')}
          style={({ pressed }) => [styles.historyLink, pressed && styles.pressed]}
        >
          <Text style={styles.historyLinkText}>Match history</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TeamInput({
  index,
  caption,
  value,
  onChange,
}: {
  index: 0 | 1;
  caption: string;
  value: string;
  onChange: (name: string) => void;
}) {
  return (
    <View style={[styles.team, { backgroundColor: TEAM_COLORS[index] }]}>
      <Text style={styles.teamCaption}>{caption}</Text>
      <TextInput
        accessibilityLabel={`Team ${index + 1} name`}
        value={value}
        onChangeText={onChange}
        placeholder={`Team ${index + 1}`}
        placeholderTextColor={colors.onTeamMuted}
        maxLength={20}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        style={styles.teamInput}
      />
    </View>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <View style={styles.stepperControls}>
        <StepButton
          symbol="−"
          label={`Fewer ${label.toLowerCase()}`}
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
        />
        <Text style={styles.stepperValue}>{value}</Text>
        <StepButton
          symbol="+"
          label={`More ${label.toLowerCase()}`}
          disabled={value >= max}
          onPress={() => onChange(value + 1)}
        />
      </View>
    </View>
  );
}

function StepButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.stepButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.stepSymbol}>{symbol}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, gap: 12 },
  mark: { flexDirection: 'row' },
  markDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.ink },
  markDotOverlap: { marginLeft: -10 },
  title: { fontSize: 38, fontWeight: '900', color: colors.ink, marginBottom: 8 },
  team: { borderRadius: 22, paddingHorizontal: 20, paddingVertical: 14 },
  teamCaption: { color: colors.onTeamMuted, fontSize: 13, fontWeight: '700' },
  teamInput: { color: colors.ink, fontSize: 26, fontWeight: '800', paddingVertical: 4 },
  section: {
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 14,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperLabel: { fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 1 },
  stepperControls: { flexDirection: 'row', alignItems: 'center' },
  stepperValue: {
    width: 56,
    textAlign: 'center',
    fontSize: 26,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepSymbol: { fontSize: 24, fontWeight: '600', color: colors.ink, lineHeight: 28 },
  presets: { flexDirection: 'row', gap: 8 },
  preset: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetOn: { backgroundColor: colors.ink },
  presetText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  presetTextOn: { color: colors.white },
  start: {
    height: 62,
    borderRadius: 22,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  startText: { color: GREEN, fontSize: 18, fontWeight: '800' },
  historyLink: { height: 52, alignItems: 'center', justifyContent: 'center' },
  historyLinkText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
});
