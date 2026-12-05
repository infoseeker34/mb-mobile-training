import React, { useEffect, useRef } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';

// Plays a direct https video file with native controls. It never autoplays. Playback is paused
// when the component unmounts (next task, previous task, leaving the session). A load failure
// is reported through onError so the caller can swap in a fallback.
export default function DirectVideoPlayer({ url, label, style, onError }) {
  const player = useVideoPlayer(url);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error' && onErrorRef.current) onErrorRef.current(error);
    });
    return () => {
      sub.remove();
      player.pause();
    };
  }, [player]);

  return (
    <VideoView
      player={player}
      style={style}
      nativeControls
      contentFit="contain"
      accessible
      accessibilityLabel={label}
    />
  );
}
