import { type LocalMonth, monthStart, type TodoDto, todoTitleSchema } from '@notch/shared';
import { MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { issueMessage } from '@/lib/forms';
import { cn } from '@/lib/utils';
import { useAddTodo, useDeleteTodo, useRenameTodo, useTodos, useToggleTodo } from './hooks';

const monthName = (month: LocalMonth) =>
  new Date(`${monthStart(month)}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'long',
    timeZone: 'UTC',
  });

const fieldClass =
  'h-8 w-full min-w-0 rounded-md bg-input px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50';

/**
 * A month's whole to-do list on Logs: tick, add, rename and delete. Done items stay in place,
 * struck through.
 */
export function TodoList({ month }: { month: LocalMonth }) {
  const titleId = useId();
  const todos = useTodos(month);
  const [adding, setAdding] = useState(false);

  return (
    <section aria-labelledby={titleId} className="rounded-3xl bg-card p-5">
      <h2 id={titleId} className="mb-3 text-[0.9375rem] font-semibold">
        To do in {monthName(month)}
      </h2>
      {todos.isPending ? (
        <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading to-dos">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-5 w-2/3" />
        </div>
      ) : todos.isError ? (
        <p className="text-sm text-muted-foreground">Couldn’t load the list.</p>
      ) : (
        <>
          {todos.data.length === 0 && !adding && (
            <p className="mb-2 text-sm text-muted-foreground">Nothing on the list yet.</p>
          )}
          <ul className="flex flex-col gap-1.5">
            {todos.data.map((todo) => (
              <TodoItem key={todo.id} todo={todo} />
            ))}
          </ul>
          <div className="mt-3 border-t pt-3">
            {adding ? (
              <AddField month={month} onDone={() => setAdding(false)} />
            ) : (
              <Button
                variant="ghost"
                size="sm"
                className="-ml-2 text-muted-foreground"
                onClick={() => setAdding(true)}
              >
                <Plus />
                Add item
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function TodoItem({ todo }: { todo: TodoDto }) {
  const toggle = useToggleTodo();
  const rename = useRenameTodo();
  const remove = useDeleteTodo();
  const [title, setTitle] = useState<string | null>(null);

  if (title !== null) {
    const save = () => {
      const parsed = todoTitleSchema.safeParse(title);
      if (parsed.success && parsed.data !== todo.title) {
        rename.mutate({ todo, title: parsed.data });
      }
      setTitle(null);
    };
    return (
      <li>
        <input
          autoFocus
          aria-label={`Rename ${todo.title}`}
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.currentTarget.blur();
            } else if (event.key === 'Escape') {
              setTitle(null);
            }
          }}
          className={fieldClass}
        />
      </li>
    );
  }

  return (
    <li className="group/todo flex items-center gap-2">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-0.5 text-sm">
        <Checkbox
          checked={todo.done}
          className="mt-0.5"
          onCheckedChange={(checked) => toggle.mutate({ todo, done: checked === true })}
        />
        <span
          className={cn(
            'min-w-0 wrap-break-word',
            todo.done && 'text-muted-foreground line-through',
          )}
        >
          {todo.title}
        </span>
      </label>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`${todo.title} actions`}
            className="shrink-0 opacity-60 group-hover/todo:opacity-100 focus-visible:opacity-100"
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36">
          <DropdownMenuItem onSelect={() => setTitle(todo.title)}>
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => remove.mutate(todo)}>
            <Trash2 />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** Enter adds and leaves the field open for the next; Escape, or leaving it empty, closes it. */
function AddField({ month, onDone }: { month: LocalMonth; onDone: () => void }) {
  const add = useAddTodo();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const parsed = todoTitleSchema.safeParse(title);
    if (!parsed.success) {
      onDone();
      return;
    }
    add.mutate(
      { month, title: parsed.data },
      {
        onSuccess: () => {
          setTitle('');
          setError(null);
        },
        onError: (failure) => setError(issueMessage(failure)),
      },
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <input
        autoFocus
        aria-label="New to-do"
        placeholder="Add an item…"
        value={title}
        maxLength={120}
        disabled={add.isPending}
        aria-invalid={error !== null}
        onChange={(event) => setTitle(event.target.value)}
        onBlur={() => {
          if (!title.trim()) {
            onDone();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            submit();
          } else if (event.key === 'Escape') {
            onDone();
          }
        }}
        className={fieldClass}
      />
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
