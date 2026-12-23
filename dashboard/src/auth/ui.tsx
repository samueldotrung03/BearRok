// The shared look of the sign-in, create-account and forgot-password pages: a paper card
// on the scene, and the same fields, messages and buttons in each.
import '../pages/signin.css';
import { ArrowRight, Eye, EyeSlash, Lock } from '@phosphor-icons/react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { BrandMark } from '../components/Brand.tsx';
import { ThemePicker } from '../components/ThemePicker.tsx';

/** The account pages have no dock. The scene is the one already mounted for the app. */
export function AuthShell({ below, children }: { /** Shown under the card. */ below?: ReactNode; children: ReactNode }) {
  return (
    <div className="signin-page relative flex min-h-dvh flex-col items-center px-4 pb-16">
      <main className="flex w-full max-w-md flex-1 flex-col justify-center">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-ink">
            <BrandMark />
            <span className="text-[19px] font-semibold tracking-tight">BearRok</span>
          </div>
          <ThemePicker compact />
        </div>
        <div className="signin-card rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8">{children}</div>
        {below && <div className="mt-4 flex justify-center">{below}</div>}
      </main>
    </div>
  );
}

export function CardTitle({ title, sub }: { title: string; sub: ReactNode }) {
  return (
    <>
      <h2 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-ink">{title}</h2>
      <p className="mt-1.5 text-[15px] leading-snug text-ink-2">{sub}</p>
    </>
  );
}

const inputClass = 'signin-input h-11 w-full rounded-xl border border-line bg-surface text-base text-ink';

type FieldProps = Omit<ComponentProps<'input'>, 'className'> & {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Shown under the field in the danger colour, and marks the field invalid. */
  error?: string | null;
  hint?: string;
};

export function TextField({ id, label, icon, error, hint, ...input }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative mt-1.5">
        {icon && (
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3 [&>svg]:size-[18px]" aria-hidden="true">
            {icon}
          </span>
        )}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`${inputClass} ${icon ? 'pl-10' : 'pl-3.5'} pr-3.5 ${error ? 'border-[var(--danger)]' : ''}`}
          {...input}
        />
      </div>
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-[13px] ${error ? 'font-medium text-[var(--danger)]' : 'text-ink-3'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function PasswordField({ id, label, error, hint, ...input }: Omit<FieldProps, 'icon' | 'type'>) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className={`${inputClass} pr-12 pl-10 ${error ? 'border-[var(--danger)]' : ''}`}
          {...input}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-ink-2 hover:text-ink"
        >
          {shown ? <EyeSlash className="size-[18px]" aria-hidden="true" /> : <Eye className="size-[18px]" aria-hidden="true" />}
        </button>
      </div>
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-[13px] ${error ? 'font-medium text-[var(--danger)]' : 'text-ink-3'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Message({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const tone = {
    error: 'bg-[var(--danger-soft)] text-[var(--danger)]',
    success: 'bg-surface-2 text-ink',
    info: 'bg-brand-soft text-ink-2',
  }[kind];
  return <p className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${tone}`}>{children}</p>;
}

export function SubmitButton({ busy, children, arrow = true, ...button }: ComponentProps<'button'> & { busy?: boolean; arrow?: boolean }) {
  return (
    <button
      type="submit"
      disabled={busy || button.disabled}
      className="btn-primary signin-submit flex h-11 w-full items-center justify-center gap-2 text-[15px] disabled:opacity-70"
      {...button}
    >
      {busy ? 'One moment…' : children}
      {!busy && arrow && <ArrowRight className="signin-arrow size-4" weight="bold" aria-hidden="true" />}
    </button>
  );
}

/** A quiet second button, for Back and Skip. */
export function QuietButton({ children, ...button }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className="signin-provider flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface text-[15px] font-semibold text-ink disabled:opacity-60"
      {...button}
    >
      {children}
    </button>
  );
}

export const linkClass = 'signin-link inline-flex min-h-11 items-center text-sm font-semibold text-brand';
