import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Mark, MarkLegend } from './Mark';

describe('marks', () => {
  it('is an image named by its label, or hidden decoration without one', () => {
    const { container } = render(
      <>
        <Mark kind="done" label="Tue, Dec 22: done" />
        <Mark kind="partly" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'Tue, Dec 22: done' })).toHaveAttribute(
      'data-mark',
      'done',
    );
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(container.querySelector('[data-mark="partly"]')).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws nothing for a blank day, but keeps its room', () => {
    const { container } = render(<Mark kind="blank" label="Mon, Dec 21: not scheduled" />);
    const mark = screen.getByRole('img', { name: 'Mon, Dec 21: not scheduled' });
    expect(mark).toHaveClass('size-4');
    expect(container.querySelector('svg')).toBeNull();
  });

  it('mutes the marks for what is still to do', () => {
    render(
      <>
        <Mark kind="missed" label="missed" />
        <Mark kind="open" label="open" />
        <Mark kind="bonus" label="bonus" />
      </>,
    );
    expect(screen.getByRole('img', { name: 'missed' })).toHaveClass('text-muted-foreground');
    expect(screen.getByRole('img', { name: 'open' })).toHaveClass('text-muted-foreground');
    expect(screen.getByRole('img', { name: 'bonus' })).toHaveClass('text-foreground');
  });

  it('explains every mark in the legend, in order', () => {
    const { container } = render(<MarkLegend />);
    expect([...container.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
      'Done',
      'Partly',
      'Missed',
      'Still open today',
      'Bonus',
      'Blank = not due',
    ]);
  });
});
