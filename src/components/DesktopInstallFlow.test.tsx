import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PwaInstallProvider, usePwaInstall } from '@/contexts/PwaInstallContext';

function InstallButton() {
  const { install, deferredPrompt } = usePwaInstall();
  return <button onClick={() => void install()}>{deferredPrompt ? 'Installer disponible' : 'Installer'}</button>;
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('ouvre le guide Mac au clic si aucune invite native n’est disponible', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Macintosh; Version/17 Safari/605');
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  render(<PwaInstallProvider><InstallButton /></PwaInstallProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Installer', exact: true }));
  expect(screen.getByRole('dialog')).toBeVisible();
});
it('ne consomme pas l’invite avant le clic et ne la réutilise pas après annulation', async () => {
  render(<PwaInstallProvider><InstallButton /></PwaInstallProvider>);
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'dismissed' }) });
  fireEvent(window, event);
  expect(prompt).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Installer disponible', exact: true }));
  await screen.findByRole('button', { name: 'Installer', exact: true });
  expect(prompt).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Installer', exact: true }));
  expect(prompt).toHaveBeenCalledTimes(1);
});
