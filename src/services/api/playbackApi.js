/**
 * Playback links for protected official task videos (TL P5.10, TL-S37).
 *
 * POST /api/gamification/task-media/:mediaId/playback-link { programId? } -> { url, expiresAt }.
 * A link works for about 15 minutes. Links are held in memory only (never AsyncStorage, never
 * logged): a link that has more than REFRESH_MARGIN_MS left is reused, and two callers asking at
 * once share one request, so a session makes one request per protected task it shows.
 */

import apiClient from './apiClient';
import { REFRESH_MARGIN_MS } from '../../constants/playback';

const links = new Map(); // `${mediaId}|${programId}` -> { url, expiresAt }
const inFlight = new Map(); // same key -> Promise<{ url, expiresAt }>

const keyOf = (mediaId, programId) => `${mediaId}|${programId || ''}`;
const isFresh = (link) => Date.parse(link.expiresAt) - Date.now() > REFRESH_MARGIN_MS;

async function requestLink(mediaId, programId) {
  const response = await apiClient.post(
    `/api/gamification/task-media/${encodeURIComponent(mediaId)}/playback-link`,
    programId ? { programId } : {}
  );
  const data = response?.data?.data;
  if (!data || typeof data.url !== 'string' || !data.url) {
    throw new Error('The playback link answer had no url');
  }
  return { url: data.url, expiresAt: data.expiresAt };
}

/**
 * A usable link for the media. `force` skips the reuse and asks the API for a new one.
 * Rejects on 401, 404 or a network error; a failure is never remembered.
 */
export function getPlaybackLink(mediaId, programId, { force = false } = {}) {
  const key = keyOf(mediaId, programId);
  const kept = links.get(key);
  if (!force && kept && isFresh(kept)) return Promise.resolve(kept);
  if (!force && inFlight.has(key)) return inFlight.get(key);

  const pending = requestLink(mediaId, programId)
    .then((link) => {
      links.set(key, link);
      return link;
    })
    .finally(() => {
      if (inFlight.get(key) === pending) inFlight.delete(key);
    });
  inFlight.set(key, pending);
  return pending;
}

export function clearPlaybackLinkCache() {
  links.clear();
  inFlight.clear();
}

export default { getPlaybackLink, clearPlaybackLinkCache };
