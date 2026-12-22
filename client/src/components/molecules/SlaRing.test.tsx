import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SlaRing } from './SlaRing';

const HOUR = 3_600_000;
const now = new Date('2026-12-16T12:00:00.000Z').getTime();
const dueIn = (hours: number) => new Date(now + hours * HOUR).toISOString();

describe('SlaRing', () => {
  it('labels the remaining time for assistive technology', () => {
    render(<SlaRing dueAt={dueIn(22)} timeoutHours={24} now={now} />);
    expect(screen.getByRole('img')).toHaveAccessibleName('22 hours left');
  });

  it('shows +Xh once the step is overdue', () => {
    render(<SlaRing dueAt={dueIn(-2)} timeoutHours={24} now={now} />);
    const ring = screen.getByRole('img');
    expect(ring).toHaveAccessibleName('Overdue by 2 hours');
    expect(ring).toHaveTextContent('+2h');
  });

  it('fills proportionally to the step timeout', () => {
    const { rerender } = render(<SlaRing dueAt={dueIn(22)} timeoutHours={24} now={now} />);
    // 22 of 24 hours left ≈ 92% fill.
    expect(screen.getByRole('img').getAttribute('style')).toContain('92%');

    rerender(<SlaRing dueAt={dueIn(10)} timeoutHours={24} now={now} />);
    expect(screen.getByRole('img').getAttribute('style')).toContain('42%');
  });

  it('renders a neutral ring when no step is due', () => {
    render(<SlaRing dueAt={null} timeoutHours={24} now={now} />);
    expect(screen.getByRole('img')).toHaveAccessibleName('Not started');
  });
});
