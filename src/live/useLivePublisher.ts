import { useEffect, useRef, useState } from 'react';

import { liveGapSeconds, toSnapshot } from '@/engine/live';
import { Match, score } from '@/engine/match';
import { publish } from '@/live/relay';

export type LiveStatus = 'starting' | 'live' | 'offline' | 'limit';

const RETRY_OFFLINE_MS = 30_000;
const RETRY_LIMIT_MS = 5 * 60_000;

/**
 * Sends the score to viewers while live sharing is on. Updates are spaced out so a whole match
 * fits the relay's daily limit, except a new innings or the result, which go out at once. The
 * latest score is always what gets sent, so a skipped update is never missed for long.
 */
export function useLivePublisher(match: Match): LiveStatus {
  const [status, setStatus] = useState<LiveStatus>('starting');
  const [attempt, setAttempt] = useState(0);
  const lastSent = useRef<{ key: string; at: number; phase: string } | null>(null);
  const notBefore = useRef(0);
  const { liveId } = match;

  useEffect(() => {
    if (!liveId) return;

    const now = Date.now();
    const key = JSON.stringify(toSnapshot(match, 0));
    const previous = lastSent.current;
    if (previous?.key === key) return;

    const { phase } = score(match);
    const gapMs = liveGapSeconds(match.overs) * 1000;
    const dueAt = !previous || previous.phase !== phase ? now : previous.at + gapMs;
    const wait = Math.max(0, dueAt - now, notBefore.current - now);

    let cancelled = false;
    const timer = setTimeout(async () => {
      const sentAt = Date.now();
      const result = await publish(liveId, JSON.stringify(toSnapshot(match, sentAt)));
      if (cancelled && result !== 'sent') return;
      if (result === 'sent') {
        lastSent.current = { key, at: sentAt, phase };
        notBefore.current = 0;
        setStatus('live');
        return;
      }
      notBefore.current = sentAt + (result === 'limit' ? RETRY_LIMIT_MS : RETRY_OFFLINE_MS);
      setStatus(result === 'limit' ? 'limit' : 'offline');
      setAttempt((a) => a + 1);
    }, wait);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [match, liveId, attempt]);

  return status;
}
