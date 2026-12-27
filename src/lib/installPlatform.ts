export type InstallPlatform = 'ios' | 'android' | 'chromeos' | 'macos' | 'desktop';

export function detectInstallPlatform(ua: string, platform: string, touchPoints: number): InstallPlatform {
  if (/iphone|ipad|ipod/i.test(ua) || (platform === 'MacIntel' && touchPoints > 1)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  if (/cros/i.test(ua)) return 'chromeos';
  if (/macintosh|mac os x/i.test(ua)) return 'macos';
  return 'desktop';
}

export function isMacSafari(ua: string, platform: InstallPlatform): boolean {
  return platform === 'macos' && /safari/i.test(ua) && !/chrome|chromium|edg|opr/i.test(ua);
}
