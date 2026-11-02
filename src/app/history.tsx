import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OversSheet } from '@/components/sheets';
import { HistoryEntry, MAX_HISTORY, historyOutcome } from '@/engine/history';
import { Match, formatOvers, score } from '@/engine/match';
import { useMatch } from '@/state/MatchContext';
import { TEAM_COLORS, colors } from '@/theme';

function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function HistoryRoute() {
  const { history } = useMatch();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<Match | null>(null);
  const openScore = open ? score(open) : null;

  return (
    <View style={styles.page}>
      <StatusBar style="dark" />
      <FlatList
        data={history}
        keyExtractor={(entry) => entry.match.id}
        renderItem={({ item }) => <Row entry={item} onPress={() => setOpen(item.match)} />}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
        ]}
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={goBack} style={styles.back}>
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.title}>Match history</Text>
            <Text style={styles.subtitle}>Your last {MAX_HISTORY} matches. Tap one to see its overs.</Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>Finished matches will appear here.</Text>
        }
      />
      {open && openScore ? (
        <OversSheet
          match={open}
          innings={openScore.second ? [openScore.first, openScore.second] : [openScore.first]}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </View>
  );
}

function Row({ entry, onPress }: { entry: HistoryEntry; onPress: () => void }) {
  const { match } = entry;
  const { first, second } = score(match);
  const innings = second ? [first, second] : [first];

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Text style={styles.date}>{formatDateTime(match.startedAt)}</Text>
      {innings.map((inn) => (
        <View key={inn.batting} style={styles.teamRow}>
          <View style={[styles.dot, { backgroundColor: TEAM_COLORS[inn.batting] }]} />
          <Text numberOfLines={1} style={styles.team}>
            {match.teams[inn.batting]}
          </Text>
          <Text style={styles.teamScore}>
            {inn.total}/{inn.wickets}
          </Text>
          <Text style={styles.teamOvers}>({formatOvers(inn.legalBalls)})</Text>
        </View>
      ))}
      <Text style={styles.outcome}>{historyOutcome(entry)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  header: { gap: 4, marginBottom: 8 },
  back: { alignSelf: 'flex-start', height: 44, justifyContent: 'center', paddingRight: 16 },
  backText: { fontSize: 16, fontWeight: '700', color: colors.ink },
  title: { fontSize: 34, fontWeight: '900', color: colors.ink },
  subtitle: { fontSize: 15, color: colors.muted },
  empty: { fontSize: 16, color: colors.muted, marginTop: 16 },
  row: {
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 6,
  },
  pressed: { opacity: 0.7 },
  date: { fontSize: 13, fontWeight: '700', color: colors.muted, marginBottom: 2 },
  teamRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  team: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.ink },
  teamScore: { fontSize: 18, fontWeight: '900', color: colors.ink, fontVariant: ['tabular-nums'] },
  teamOvers: { fontSize: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  outcome: { fontSize: 15, fontWeight: '600', color: colors.ink, marginTop: 4 },
});
