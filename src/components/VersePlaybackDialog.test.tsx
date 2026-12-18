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
    expect(start).toHaveBeenCalledWith(count, 0.75, { surah: 2, verse: 3 }, { surah: 2, verse: 3 });
  });
  it.each([3, 0])('repeats the selected range as a whole, including across surahs (%s)', count => {
    const start = vi.fn();
    render(<VersePlaybackDialog request={{ surah: 53, verse: 45 }} speed={1} onClose={vi.fn()} onStart={start} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Que souhaitez-vous lire ?' }), { target: { value: 'range' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Sourate d’arrêt' }), { target: { value: '54' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Verset d’arrêt' }), { target: { value: '6' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Nombre de répétitions' }), { target: { value: String(count) } });
    fireEvent.click(screen.getByRole('button', { name: 'Lire' }));
    expect(start).toHaveBeenCalledWith(count, 1, { surah: 53, verse: 45 }, { surah: 54, verse: 6 });
  });
  it('blocks reversed and out-of-bounds ranges', () => {
    const start = vi.fn();
    render(<VersePlaybackDialog request={{ surah: 53, verse: 45 }} speed={1} onClose={vi.fn()} onStart={start} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Que souhaitez-vous lire ?' }), { target: { value: 'range' } });
    for (const value of ['44', '63', '0', '45.5']) {
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Verset d’arrêt' }), { target: { value } });
      expect(screen.getByRole('button', { name: 'Lire' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Lire' }));
    }
    expect(start).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Verset d’arrêt' }), { target: { value: '50' } });
    expect(screen.getByRole('button', { name: 'Lire' })).toBeEnabled();
  });
  it('keeps a single displayed verse mapped to multiple recording verses intact', () => {
    const start = vi.fn();
    render(<VersePlaybackDialog request={{ surah: 1, verse: 6, endVerse: 7 }} speed={1} onClose={vi.fn()} onStart={start} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lire' }));
    expect(start).toHaveBeenCalledWith(1, 1, { surah: 1, verse: 6 }, { surah: 1, verse: 7 });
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