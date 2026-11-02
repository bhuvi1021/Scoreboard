import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

// ntfy.sh passes messages between phones with no account. Anyone who has a channel's name can
// read it, so names are random and only shared through the QR code.
const RELAY_URL = 'https://ntfy.sh';

export type PublishResult = 'sent' | 'limit' | 'failed';

export function newLiveId(): string {
  return `scoreboard-${Crypto.randomUUID().replace(/-/g, '')}`;
}

export function isValidLiveId(id: string): boolean {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id);
}

export async function publish(liveId: string, body: string): Promise<PublishResult> {
  try {
    const response = await fetch(`${RELAY_URL}/${liveId}`, { method: 'POST', body });
    if (response.status === 429) return 'limit';
    return response.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Sends the latest update straight away, then each new one as it arrives. */
export function subscribeUrl(liveId: string): string {
  return `${RELAY_URL}/${liveId}/sse?since=latest`;
}

export type ViewerLink = {
  url: string | null;
  /** False when the address only works on this device, such as localhost. */
  reachable: boolean;
};

export function viewerLink(liveId: string): ViewerLink {
  const configured = process.env.EXPO_PUBLIC_VIEWER_URL;
  const origin = Platform.OS === 'web' ? window.location.origin : null;
  const base = configured || origin;
  if (!base) return { url: null, reachable: false };
  const hostname = new URL(base).hostname;
  const reachable = hostname !== 'localhost' && hostname !== '127.0.0.1';
  // The site's home address works on any host, so the viewer opens from there.
  return { url: `${base.replace(/\/$/, '')}/?m=${liveId}`, reachable };
}
