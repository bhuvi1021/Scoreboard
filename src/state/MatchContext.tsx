import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { HistoryEntry, recordAbandoned, syncHistory } from '@/engine/history';
import { Match } from '@/engine/match';

const STORAGE_KEY = 'scoreboard/v1';
// Kept apart from the match in play, which is rewritten after every ball.
const HISTORY_KEY = 'scoreboard/history/v1';

export type MatchSetup = Pick<Match, 'teams' | 'overs' | 'players'>;

export const DEFAULT_SETUP: MatchSetup = { teams: ['', ''], overs: 10, players: 11 };

type Saved = { match: Match | null; setup: MatchSetup };

type MatchContextValue = Saved & {
  hydrated: boolean;
  history: HistoryEntry[];
  startMatch: (setup: MatchSetup) => void;
  updateMatch: (match: Match) => void;
  clearMatch: () => void;
};

const MatchContext = createContext<MatchContextValue | null>(null);

/** Matches saved by earlier versions of the app have no id or start time. */
function upgrade(match: Match | null): Match | null {
  if (!match) return null;
  return { ...match, id: match.id ?? Crypto.randomUUID(), startedAt: match.startedAt ?? Date.now() };
}

// The match is saved after every ball so a dead battery or closed app loses nothing.
export function MatchProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<Saved>({ match: null, setup: DEFAULT_SETUP });
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([STORAGE_KEY, HISTORY_KEY])
      .then(([[, rawSaved], [, rawHistory]]) => {
        if (rawSaved) {
          const parsed = JSON.parse(rawSaved) as Saved;
          setSaved({ ...parsed, match: upgrade(parsed.match) });
        }
        if (rawHistory) setHistory(JSON.parse(rawHistory) as HistoryEntry[]);
      })
      .catch(() => {})
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (hydrated) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(saved)).catch(() => {});
  }, [saved, hydrated]);

  useEffect(() => {
    if (hydrated) AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(history)).catch(() => {});
  }, [history, hydrated]);

  const startMatch = useCallback((setup: MatchSetup) => {
    const match = { ...setup, id: Crypto.randomUUID(), startedAt: Date.now(), events: [] };
    setSaved({ setup, match });
  }, []);
  const updateMatch = useCallback((match: Match) => {
    setSaved((s) => ({ ...s, match }));
    setHistory((h) => syncHistory(h, match, Date.now()));
  }, []);
  const clearMatch = useCallback(() => {
    if (saved.match) {
      const match = saved.match;
      setHistory((h) => recordAbandoned(h, match, Date.now()));
    }
    setSaved((s) => ({ ...s, match: null }));
  }, [saved.match]);

  const value = useMemo(
    () => ({ ...saved, hydrated, history, startMatch, updateMatch, clearMatch }),
    [saved, hydrated, history, startMatch, updateMatch, clearMatch],
  );
  return <MatchContext.Provider value={value}>{children}</MatchContext.Provider>;
}

export function useMatch() {
  const value = useContext(MatchContext);
  if (!value) throw new Error('useMatch must be used inside MatchProvider');
  return value;
}
