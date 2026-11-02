import { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OverEntry, entryLabel, entryRuns, overRuns } from '@/engine/match';
import { colors } from '@/theme';

const RUNS_PER_ROW = 4;

export function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.backdrop}
          onPress={onClose}
        />
        <View
          style={[
            styles.sheet,
            { paddingBottom: insets.bottom + 20, maxHeight: '85%' },
          ]}
        >
          <Text style={styles.sheetTitle}>{title}</Text>
          {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

export function RunPicker({
  values,
  onPick,
}: {
  values: number[];
  onPick: (runs: number) => void;
}) {
  const rows: number[][] = [];
  for (let i = 0; i < values.length; i += RUNS_PER_ROW) {
    rows.push(values.slice(i, i + RUNS_PER_ROW));
  }

  return (
    <View style={styles.runPicker}>
      {rows.map((row) => (
        <View key={row[0]} style={styles.runRow}>
          {row.map((runs) => (
            <Pressable
              key={runs}
              accessibilityRole="button"
              accessibilityLabel={`${runs} run${runs === 1 ? '' : 's'}`}
              onPress={() => onPick(runs)}
              style={({ pressed }) => [styles.runOption, pressed && styles.runOptionPressed]}
            >
              <Text style={styles.runOptionText}>{runs}</Text>
            </Pressable>
          ))}
          {Array.from({ length: RUNS_PER_ROW - row.length }, (_, i) => (
            <View key={i} style={styles.runSpacer} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceOn]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextOn]}>{label}</Text>
    </Pressable>
  );
}

export function SheetButton({
  label,
  tone = 'plain',
  onPress,
}: {
  label: string;
  tone?: 'plain' | 'primary' | 'danger';
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.sheetButton,
        tone === 'danger' && styles.sheetButtonDanger,
        tone === 'primary' && styles.sheetButtonPrimary,
        pressed && styles.dimmed,
      ]}
    >
      <Text style={[styles.sheetButtonText, tone !== 'plain' && styles.sheetButtonTextOnFill]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function BallChip({ entry, onTeam = false }: { entry: OverEntry; onTeam?: boolean }) {
  const label = entryLabel(entry);
  const isWicket = entry.t === 'ball' && !!entry.wicket;
  const isBoundary =
    entry.t === 'ball' && entry.kind === 'run' && !entry.wicket && entry.runs >= 4;
  const isExtra = entry.t === 'penalty' || (entry.kind !== 'run' && !entry.wicket);

  return (
    <View
      accessibilityLabel={`${label}, ${entryRuns(entry)} runs`}
      style={[
        styles.chip,
        onTeam ? styles.chipOnTeam : styles.chipOnSheet,
        isExtra && (onTeam ? styles.chipExtraOnTeam : styles.chipExtraOnSheet),
        isBoundary && styles.chipBoundary,
        isWicket && styles.chipWicket,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          (isBoundary || isWicket) && { color: colors.white },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function OverRow({ number, entries }: { number: number; entries: OverEntry[] }) {
  return (
    <View style={styles.overRow}>
      <Text style={styles.overRowLabel}>Ov {number}</Text>
      <View style={styles.overRowChips}>
        {entries.map((entry, i) => (
          <BallChip key={i} entry={entry} onTeam />
        ))}
      </View>
      <Text style={styles.overRowRuns}>{overRuns(entries)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 12,
  },
  sheetTitle: { fontSize: 24, fontWeight: '800', color: colors.ink },
  sheetSubtitle: { fontSize: 15, color: colors.muted, marginTop: -6 },
  runPicker: { gap: 8 },
  runRow: { flexDirection: 'row', gap: 8 },
  runSpacer: { flex: 1 },
  runOption: {
    flex: 1,
    height: 64,
    borderRadius: 14,
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  runOptionPressed: { backgroundColor: colors.line },
  runOptionText: { fontSize: 26, fontWeight: '800', color: colors.ink },
  dimmed: { opacity: 0.35 },
  choice: {
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceOn: { backgroundColor: colors.ink },
  choiceText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  choiceTextOn: { color: colors.white },
  sheetButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.page,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetButtonDanger: { backgroundColor: colors.danger },
  sheetButtonPrimary: { backgroundColor: colors.ink },
  sheetButtonText: { fontSize: 17, fontWeight: '700', color: colors.ink },
  sheetButtonTextOnFill: { color: colors.white },
  chip: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 8,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOnTeam: { backgroundColor: colors.onTeamKey },
  chipOnSheet: { backgroundColor: colors.page },
  chipExtraOnTeam: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.onTeamMuted,
  },
  chipExtraOnSheet: { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: colors.line },
  chipBoundary: { backgroundColor: colors.ink },
  chipWicket: { backgroundColor: colors.danger },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  overRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  overRowLabel: { width: 40, color: colors.onTeamMuted, fontSize: 13, fontWeight: '700' },
  overRowChips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  overRowRuns: {
    minWidth: 24,
    textAlign: 'right',
    color: colors.ink,
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
