import type { LocalMonth } from '@notch/shared';
import { ArrowRight } from 'lucide-react';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useTodos, useToggleTodo } from './hooks';

/** How many open items the card lists; the rest are a tap away on Logs. */
const SHOWN = 5;

/**
 * This month's open to-dos with their checkboxes, and a way to the full list on Logs. An item ticked
 * here stays, struck through, until the page is left, so a slip is easy to take back.
 */
export function TodoCard({ month }: { month: LocalMonth }) {
  const titleId = useId();
  const todos = useTodos(month);
  const toggle = useToggleTodo();
  const [tickedHere, setTickedHere] = useState<ReadonlySet<string>>(new Set());

  if (todos.isPending) {
    return <Skeleton className="h-40 rounded-3xl" aria-busy="true" aria-label="Loading to-dos" />;
  }
  if (todos.isError) {
    return null;
  }
  const all = todos.data;
  const shown = all.filter((todo) => !todo.done || tickedHere.has(todo.id)).slice(0, SHOWN);
  const logs = `/logs?month=${month}`;

  return (
    <section aria-labelledby={titleId} className="rounded-3xl bg-card p-5">
      <h2 id={titleId} className="mb-3 text-[0.9375rem] font-semibold">
        To do this month
      </h2>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {all.length === 0 ? 'Nothing to do this month.' : 'All done for this month.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {shown.map((todo) => (
            <li key={todo.id}>
              <label className="flex cursor-pointer items-start gap-3 text-sm">
                <Checkbox
                  checked={todo.done}
                  className="mt-0.5"
                  onCheckedChange={(checked) => {
                    const done = checked === true;
                    if (done) {
                      setTickedHere((ids) => new Set(ids).add(todo.id));
                    }
                    toggle.mutate({ todo, done });
                  }}
                />
                <span className={cn(todo.done && 'text-muted-foreground line-through')}>
                  {todo.title}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      <Link
        to={logs}
        className="mt-4 inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {all.length === 0
          ? 'Add one in Logs'
          : `All ${all.length} ${all.length === 1 ? 'item' : 'items'}`}
        <ArrowRight className="size-3" aria-hidden="true" />
      </Link>
    </section>
  );
}
