/**
 * The protected official video of a task, if its first media row is one (TL P5.10).
 * The server sends such a row as { kind: 'video', url: null, protected: true, mediaId }; the
 * video plays only through a playback link. Returns { mediaId } or null. A row with no mediaId
 * can't be played, so it counts as no video.
 */
export function protectedVideoOf(task) {
  const first = Array.isArray(task?.media) ? task.media[0] : null;
  if (first && first.kind === 'video' && first.protected === true && first.mediaId) {
    return { mediaId: first.mediaId };
  }
  return null;
}
