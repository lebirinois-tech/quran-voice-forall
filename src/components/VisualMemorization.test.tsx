import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VisualMemorization } from './VisualMemorization';

describe('visual memorization interactions', () => {
  it('uses recording references for play and highlight without changing the native verse', () => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    const play = vi.fn();
    render(<VisualMemorization enabled verses={[{ surah: 1, verse: 1, audioVerses: [2], html: 'الحمد', theme: null }]}
      currentSurah={1} currentVerse={2} playing onPlay={play}><span>Page</span></VisualMemorization>);
    const card = screen.getByRole('button');
    expect(card).toHaveAttribute('aria-current', 'true');
    fireEvent.click(card);
    expect(play).toHaveBeenCalledWith(1, 2);
    expect(card).toHaveAttribute('data-visual-verse', '1:1');
  });
  it('does not let card scrolling trigger the parent page swipe', () => {
    const start = vi.fn();
    const end = vi.fn();
    render(<div onTouchStart={start} onTouchEnd={end}><VisualMemorization enabled
      verses={[{ surah: 1, verse: 1, audioVerses: [1], html: 'بسم الله', theme: null }]}
      currentSurah={1} onPlay={vi.fn()}><span>Central page</span></VisualMemorization></div>);
    fireEvent.touchStart(screen.getByRole('button'));
    fireEvent.touchEnd(screen.getByRole('button'));
    expect(start).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
    fireEvent.touchStart(screen.getByText('Central page'));
    expect(start).toHaveBeenCalledOnce();
  });
});