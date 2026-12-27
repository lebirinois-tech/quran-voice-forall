import { expect, it } from 'vitest';
import { detectInstallPlatform, isMacSafari } from './installPlatform';

it('détecte ChromeOS indépendamment de Linux', () => {
  expect(detectInstallPlatform('Mozilla/5.0 (X11; CrOS x86_64 16093.0.0) Chrome/131.0 Safari/537.36', 'Linux x86_64', 0)).toBe('chromeos');
});
it('distingue Mac et iPad sans changer Android ou Windows', () => {
  expect(detectInstallPlatform('Macintosh; Intel Mac OS X', 'MacIntel', 0)).toBe('macos');
  expect(detectInstallPlatform('Macintosh; Intel Mac OS X', 'MacIntel', 5)).toBe('ios');
  expect(detectInstallPlatform('iPhone', 'iPhone', 1)).toBe('ios');
  expect(detectInstallPlatform('Linux; Android 14', 'Linux', 5)).toBe('android');
  expect(detectInstallPlatform('Windows NT 10.0', 'Win32', 0)).toBe('desktop');
});
it('réserve le guide Dock à Safari sur Mac', () => {
  expect(isMacSafari('Version/17.0 Safari/605.1.15', 'macos')).toBe(true);
  expect(isMacSafari('Chrome/131 Safari/537.36', 'macos')).toBe(false);
  expect(isMacSafari('Edg/131 Safari/537.36', 'macos')).toBe(false);
  expect(isMacSafari('Safari/605.1.15', 'ios')).toBe(false);
});
