import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VersePlaybackDialog } from './VersePlaybackDialog';

describe('verse playback choices', () => {
  it.each([3, 0])('waits for confirmation and passes repetition %s and speed', count => {
    const start = vi.fn();
    render(<VersePlaybackDialog request={{ surah: 2, verse: 3 }} speed={1} onClose={vi.fn()} onStart={start} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Nombre de répétitions' }), { target: { value: String(count) } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Vitesse de lecture' }), { target: { value: '0.75' } });
    expect(start).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Lire' }));
    expect(start).toHaveBeenCalledWith(count, 0.75);
  });
  it('cancels without starting playback', () => {
    const start = vi.fn(); const close = vi.fn();
    render(<VersePlaybackDialog request={{ surah: 1, verse: 1 }} speed={1.5} onClose={close} onStart={start} />);
    expect(screen.getByRole('combobox', { name: 'Vitesse de lecture' })).toHaveValue('1.5');
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(close).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });
});