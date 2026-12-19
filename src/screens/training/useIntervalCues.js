/**
 * Sound, voice and buzz cues for interval tasks (IT P3.5, design §6 "Cues").
 *
 * The screen hands its sound players in (tick, go, rest, and complete, which is only primed) and plugs the returned callbacks into
 * `useIntervalClock`:
 *  - `onSecondChange(clock)`: a tick at 3, 2 and 1 s left in any phase;
 *  - `onPhaseChange(clock)`: "go" at a work start, "rest" at a rest start, then (voice on) the
 *    spoken cue, and a buzz. Get ready and a zero-length phase are silent;
 *  - `onDone()`: cancels a spoken cue still waiting. The task-complete sound is the screen's own
 *    (`handleTaskComplete`), and there is no rest after the last round, so the rest sound never
 *    plays at the end.
 * `prime()` runs inside the Start tap so iPhone Safari lets sounds and speech play later.
 * Voice is stored per device under `training.voiceCues` (default on). Every platform call is
 * wrapped, so a missing speechSynthesis, vibrate or player never throws.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { vibrate } from './vibrate';

export const VOICE_KEY = 'training.voiceCues';
export const TICK_FROM_SECONDS = 3;
// Length of the go and rest sounds. The words start after them so the two never overlap.
const CUE_MS = { work: 300, rest: 400 };
// An utterance must start at least this long before the next tick.
const SPEECH_CLEAR_OF_TICK_MS = 1000;

const safely = (fn) => {
  try { return fn(); } catch (e) { return undefined; }
};

// expo-speech's web functions are async, so a missing speechSynthesis rejects instead of throwing:
// catch both. Speech is only touched where it was found to exist.
const speech = (isAvailable, fn) => {
  if (!isAvailable()) return;
  try {
    Promise.resolve(fn()).catch(() => {});
  } catch (e) {
    // no speech engine: the sounds still play
  }
};

const playFromStart = (player) => safely(() => {
  player.seekTo(0);
  player.play();
});

export async function detectSpeech() {
  try {
    if (Platform.OS === 'web') return typeof globalThis.speechSynthesis !== 'undefined';
    const voices = await Speech.getAvailableVoicesAsync();
    return Array.isArray(voices) && voices.length > 0;
  } catch (e) {
    return false;
  }
}

export default function useIntervalCues(players) {
  const [voiceOn, setVoiceOn] = useState(true);
  const [speechAvailable, setSpeechAvailable] = useState(false);
  const voiceRef = useRef(true);
  const speechRef = useRef(false);
  const playersRef = useRef(players);
  const pendingRef = useRef(null);
  playersRef.current = players;
  voiceRef.current = voiceOn;
  speechRef.current = speechAvailable;

  useEffect(() => {
    let alive = true;
    Promise.resolve(safely(() => AsyncStorage.getItem(VOICE_KEY)))
      .then((stored) => { if (alive && stored === 'false') setVoiceOn(false); })
      .catch(() => {});
    detectSpeech().then((ok) => { if (alive) setSpeechAvailable(ok); });
    return () => { alive = false; };
  }, []);

  const cancelPending = () => {
    if (pendingRef.current) clearTimeout(pendingRef.current);
    pendingRef.current = null;
  };

  const stopSpeech = useCallback(() => {
    cancelPending();
    speech(() => speechRef.current, () => Speech.stop());
  }, []);

  useEffect(() => stopSpeech, [stopSpeech]);

  const toggleVoice = useCallback(() => {
    const next = !voiceRef.current;
    voiceRef.current = next;
    setVoiceOn(next);
    if (!next) stopSpeech();
    Promise.resolve(safely(() => AsyncStorage.setItem(VOICE_KEY, String(next)))).catch(() => {});
  }, [stopSpeech]);

  const prime = useCallback(() => {
    Object.values(playersRef.current || {}).forEach((player) => safely(() => {
      player.volume = 0;
      player.play();
      player.pause();
      player.seekTo(0);
    }));
    Object.values(playersRef.current || {}).forEach((player) => safely(() => { player.volume = 1; }));
    speech(() => speechRef.current, () => Speech.speak('', { volume: 0 }));
  }, []);

  const onSecondChange = useCallback((clock) => {
    const left = Math.ceil(clock.remainingMs / 1000);
    if (left >= 1 && left <= TICK_FROM_SECONDS) playFromStart(playersRef.current.tick);
  }, []);

  const onPhaseChange = useCallback((clock) => {
    const { kind } = clock.phase;
    if (kind !== 'work' && kind !== 'rest') return;
    if (clock.remainingMs <= 0) return;
    cancelPending();
    playFromStart(playersRef.current[kind === 'work' ? 'go' : 'rest']);
    vibrate();
    if (!voiceRef.current || !speechRef.current) return;
    const delay = CUE_MS[kind];
    const untilTick = clock.remainingMs - delay - TICK_FROM_SECONDS * 1000;
    if (untilTick < SPEECH_CLEAR_OF_TICK_MS) return;
    const words = kind === 'work' ? `Round ${clock.round}, go` : 'Rest';
    pendingRef.current = setTimeout(() => {
      pendingRef.current = null;
      if (!voiceRef.current) return;
      speech(() => speechRef.current, () => Speech.stop());
      speech(() => speechRef.current, () => Speech.speak(words, { rate: 1.05 }));
    }, delay);
  }, []);

  const onDone = useCallback(() => {
    cancelPending();
  }, []);

  return { voiceOn, speechAvailable, toggleVoice, prime, stopSpeech, onSecondChange, onPhaseChange, onDone };
}
