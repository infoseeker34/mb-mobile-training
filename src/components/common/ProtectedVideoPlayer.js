import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import DirectVideoPlayer from './DirectVideoPlayer';
import useProtectedVideo from './useProtectedVideo';
import Colors from '../../constants/Colors';

// Plays a protected official video through a short-lived playback link (TL P5.10). While the
// link is on its way it shows a spinner in the video's place; if a link can't be had, or the
// video won't load even on a fresh link, it shows `fallback` (the instructions card), never an
// empty or broken player.
export default function ProtectedVideoPlayer({ mediaId, programId, label, style, containerStyle, fallback }) {
  const { status, url, linkId, onPlayerError, onPlayingChange } = useProtectedVideo(mediaId, programId);

  if (status === 'failed') return fallback;
  return (
    <View style={containerStyle}>
      {status === 'ready' ? (
        <DirectVideoPlayer
          key={linkId}
          url={url}
          label={label}
          style={style}
          onError={onPlayerError}
          onPlayingChange={onPlayingChange}
        />
      ) : (
        <View testID="protected-video-loading" style={[style, { justifyContent: 'center' }]}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      )}
    </View>
  );
}
