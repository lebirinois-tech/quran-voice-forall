/**
 * iPhone / iPad detection.
 * Safari on iOS exposes no speech-recognition engine, so a recitation can only be entered
 * through the keyboard's own dictation microphone.
 */
export function isAppleTouchDevice(
  userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '',
  maxTouchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0,
): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true;
  // iPadOS 13+ Safari reports a Macintosh user agent; a touchscreen Mac does not exist.
  return /macintosh/i.test(userAgent) && maxTouchPoints > 1;
}
