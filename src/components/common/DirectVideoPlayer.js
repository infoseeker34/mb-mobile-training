import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';

// Plays a direct https video file with native controls. It never autoplays. Playback is paused
// when the component unmounts: useVideoPlayer releases the native player then, which stops
// playback (calling pause() afterwards would hit a released object and throw). A load failure
// is reported through onError so the caller can swap in a fallback.
export default function DirectVideoPlayer({ url, label, style, onError, onPlayingChange }) {
  const player = useVideoPlayer(url);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onPlayingChangeRef = useRef(onPlayingChange);
  onPlayingChangeRef.current = onPlayingChange;

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error' && onErrorRef.current) onErrorRef.current(error);
    });
    // Lets a caller wait for the video to stop before swapping the playback link.
    const playing = player.addListener('playingChange', ({ isPlaying }) => {
      if (onPlayingChangeRef.current) onPlayingChangeRef.current(isPlaying);
    });
    return () => {
      sub.remove();
      playing.remove();
    };
  }, [player]);

  return (
    // The wrapper carries the label so web gets an aria-label too (VideoView drops it there).
    <View accessible accessibilityLabel={label} style={style}>
      <VideoView player={player} style={styles.fill} nativeControls contentFit="contain" />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { width: '100%', height: '100%' } });
