import { useCallback, useEffect, useRef, useState } from 'react';
import { getPlaybackLink } from '../../services/api/playbackApi';
import { REFRESH_MARGIN_MS } from '../../constants/playback';

/**
 * The playback link for a protected official video (TL P5.10, TL-S37 AC-2, AC-11, AC-12).
 *
 *  - Gets a link when the media area mounts (the task becomes current), not when play is pressed.
 *  - Gets a new one before the old one is within 60 s of expiring, so the next play or replay
 *    never starts on a dying link. If the video is playing, the swap waits until it stops.
 *  - A load error gets one new link and retries; a second error, or any failure getting a link
 *    (404, 401, network), gives status 'failed' so the caller shows the instructions card.
 *
 * Returns { status: 'loading' | 'ready' | 'failed', url, linkId, onPlayerError, onPlayingChange }.
 * `linkId` changes with every new link, so the caller can rebuild the player.
 */
export default function useProtectedVideo(mediaId, programId) {
  const [state, setState] = useState({ status: 'loading', url: null, linkId: 0 });
  const aliveRef = useRef(true);
  const timerRef = useRef(null);
  const playingRef = useRef(false);
  const refreshPendingRef = useRef(false);
  const retriedRef = useRef(false);
  const loadRef = useRef(null);

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };

  // quiet: a background refresh. If it fails the current link still works for up to a minute, so
  // the player stays; a load error then takes the retry path.
  const load = useCallback(async ({ force = false, quiet = false } = {}) => {
    try {
      const link = await getPlaybackLink(mediaId, programId, { force });
      if (!aliveRef.current) return;
      setState((s) => ({ status: 'ready', url: link.url, linkId: s.linkId + 1 }));
      clearTimer();
      const wait = Math.max(0, Date.parse(link.expiresAt) - Date.now() - REFRESH_MARGIN_MS);
      timerRef.current = setTimeout(() => {
        if (playingRef.current) refreshPendingRef.current = true;
        else loadRef.current({ force: true, quiet: true });
      }, wait);
    } catch (error) {
      if (aliveRef.current && !quiet) setState((s) => ({ status: 'failed', url: null, linkId: s.linkId }));
    }
  }, [mediaId, programId]);
  loadRef.current = load;

  useEffect(() => {
    aliveRef.current = true;
    retriedRef.current = false;
    playingRef.current = false;
    refreshPendingRef.current = false;
    setState((s) => ({ status: 'loading', url: null, linkId: s.linkId }));
    load();
    return () => {
      aliveRef.current = false;
      clearTimer();
    };
  }, [load]);

  const onPlayerError = useCallback(() => {
    if (!aliveRef.current) return;
    if (retriedRef.current) {
      setState((s) => (s.status === 'failed' ? s : { status: 'failed', url: null, linkId: s.linkId }));
      return;
    }
    retriedRef.current = true;
    setState((s) => ({ status: 'loading', url: null, linkId: s.linkId }));
    load({ force: true });
  }, [load]);

  const onPlayingChange = useCallback((isPlaying) => {
    playingRef.current = !!isPlaying;
    if (!isPlaying && refreshPendingRef.current) {
      refreshPendingRef.current = false;
      load({ force: true, quiet: true });
    }
  }, [load]);

  return { ...state, onPlayerError, onPlayingChange };
}
