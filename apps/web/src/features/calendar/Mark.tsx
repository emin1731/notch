import { cn } from '@/lib/utils';
import { MARK_LEGEND, type MarkKind } from './mark-model';

/** The glyphs, on a 16 × 16 grid in the current text colour. */
function Glyph({ kind }: { kind: Exclude<MarkKind, 'blank'> }) {
  switch (kind) {
    case 'done':
      return <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />;
    case 'partly':
      return <path d="M5 13l6-10" />;
    case 'missed':
      return <circle cx="8" cy="8" r="1.5" fill="currentColor" stroke="none" />;
    case 'open':
      return <circle cx="8" cy="8" r="6" strokeWidth="1.25" strokeDasharray="1.75 2" />;
    case 'bonus':
      return (
        <>
          <circle cx="8" cy="8" r="7" strokeWidth="1.25" />
          <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" />
        </>
      );
  }
}

/**
 * One day of a habit: ✕ done, ╱ partly, • missed, a dashed ring for today while it's still open,
 * a circled ✕ for a bonus, nothing when it wasn't due. With a `label`, it's an image with that
 * name; without one, decoration.
 */
export function Mark({
  kind,
  label,
  className,
}: {
  kind: MarkKind;
  label?: string;
  className?: string;
}) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <span
      {...a11y}
      title={label}
      data-mark={kind}
      className={cn(
        'inline-flex size-4 shrink-0 items-center justify-center',
        kind === 'missed' || kind === 'open' ? 'text-muted-foreground' : 'text-foreground',
        className,
      )}
    >
      {kind !== 'blank' && (
        <svg
          viewBox="0 0 16 16"
          className="size-full"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <Glyph kind={kind} />
        </svg>
      )}
    </span>
  );
}

/** What each mark means, as on top of Logs. Screen readers get each mark's own label instead. */
export function MarkLegend({ className }: { className?: string }) {
  return (
    <ul
      aria-hidden="true"
      className={cn(
        'flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground',
        className,
      )}
    >
      {MARK_LEGEND.map(({ kind, label }) => (
        <li key={kind} className="flex items-center gap-1.5">
          <Mark kind={kind} />
          {label}
        </li>
      ))}
      <li>Blank = not due</li>
    </ul>
  );
}
