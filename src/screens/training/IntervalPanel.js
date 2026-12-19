/**
 * The interval panel (IT P3.3): phase word, "Round X of Y", the countdown and what's next.
 * Colours are palette roles only (decided Q1 (a)); the words are always written out.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, AccessibilityInfo, Platform } from 'react-native';
import Colors from '../../constants/Colors';
import Layout from '../../constants/Layout';
import { PHASE_WORD, announcementFor, formatClock, nextLine } from './intervalDisplay';

const LOOK = {
  work: { backgroundColor: Colors.work, color: Colors.onWork, borderColor: Colors.work },
  rest: { backgroundColor: Colors.rest, color: Colors.onRest, borderColor: Colors.rest },
  getReady: { backgroundColor: Colors.getReady, color: Colors.onGetReady, borderColor: Colors.getReadyBorder },
};

const IntervalPanel = ({ clock, rounds, nextTaskName }) => {
  const kind = clock.phase.kind;
  const look = LOOK[kind];
  const announcement = announcementFor(kind, clock.round, rounds);

  // Announce a phase once, on iOS (Android and web use the live region on the phase line).
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility?.(announcement);
  }, [clock.phaseIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View
      testID="interval-panel"
      style={[styles.panel, { backgroundColor: look.backgroundColor, borderColor: look.borderColor }]}
    >
      <Text
        testID="interval-phase"
        accessibilityLiveRegion="polite"
        accessibilityLabel={announcement}
        style={[styles.phase, { color: look.color }]}
      >
        {PHASE_WORD[kind]}
      </Text>
      <Text style={[styles.round, { color: look.color }]}>
        {`Round ${clock.round} of ${rounds}`}
      </Text>
      <Text
        testID="interval-countdown"
        accessibilityRole="timer"
        style={[styles.countdown, { color: look.color }]}
      >
        {formatClock(Math.ceil(clock.remainingMs / 1000))}
      </Text>
      {clock.paused && <Text style={[styles.round, { color: look.color }]}>Paused</Text>}
      <Text style={[styles.next, { color: look.color }]}>{nextLine(clock.nextPhase, nextTaskName)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  panel: {
    flex: 1,
    borderWidth: 2,
    borderRadius: Layout.borderRadius?.md ?? 8,
    paddingVertical: Layout.spacing.sm,
    paddingHorizontal: Layout.spacing.md,
    alignItems: 'center',
  },
  phase: { fontSize: 22, fontWeight: '800', letterSpacing: 2 },
  round: { fontSize: Layout.fontSize.sm, fontWeight: '600' },
  countdown: { fontSize: 48, fontWeight: '800', fontVariant: ['tabular-nums'] },
  next: { fontSize: Layout.fontSize.sm, fontWeight: '600' },
});

export default IntervalPanel;
