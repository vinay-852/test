import type { ReactNode } from 'react';
import { CheckCircle2, Clock3, Plane, ShieldCheck } from 'lucide-react';

const HIGHLIGHTS = [
  { icon: Plane, text: 'Raise a request in a minute' },
  { icon: ShieldCheck, text: 'See exactly who approves next' },
  { icon: Clock3, text: 'Every action stays on the record' },
];

export function AuthTemplate({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-surface lg:grid-cols-2">
      <section
        aria-labelledby="brand-heading"
        className="relative hidden overflow-hidden bg-gradient-to-br from-[#f6f4ff] via-[#f3f6ff] to-[#fbf7ff] p-10 lg:flex lg:flex-col dark:from-[#171922] dark:via-[#161b28] dark:to-[#151b1e]"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <span className="absolute top-10 right-10 size-44 rounded-full bg-[#e9e4ff] opacity-70 blur-sm dark:bg-[#2f3160] dark:opacity-60" />
          <span className="absolute right-28 bottom-16 size-28 rounded-full bg-[#fbe4ea] opacity-70 blur-sm dark:bg-[#3f2432] dark:opacity-60" />
          <span className="absolute bottom-28 left-16 size-20 rounded-full bg-[#e2f6ee] opacity-80 blur-sm dark:bg-[#1f4231] dark:opacity-70" />
        </div>

        <div className="relative flex items-center gap-2 text-title font-extrabold text-ink">
          <span className="grid size-9 place-items-center rounded-lg bg-primary-500 text-white dark:text-[#0f1013]" aria-hidden="true">
            <CheckCircle2 className="size-5" />
          </span>
          Approvelt
        </div>

        <div className="relative mt-auto max-w-sm">
          <h1 id="brand-heading" className="text-display leading-tight font-extrabold tracking-tight text-ink">
            Approvals that never get lost
          </h1>
          <p className="mt-3 text-body text-muted">
            Leave, work from home and expense requests, routed to the right people with clear deadlines.
          </p>
          <ul className="mt-6 space-y-3 text-body text-ink-2">
            {HIGHLIGHTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5">
                <span className="grid size-7 place-items-center rounded-full bg-surface shadow-e1" aria-hidden="true">
                  <Icon className="size-3.5 text-primary-500" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-label="Account" className="flex items-center justify-center bg-surface-50 px-5 py-10">
        <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-e2 sm:p-7">
          <div className="mb-6 flex items-center gap-2 text-title font-extrabold text-ink lg:hidden">
            <span className="grid size-7 place-items-center rounded-lg bg-primary-500 text-white dark:text-[#0f1013]" aria-hidden="true">
              <CheckCircle2 className="size-4" />
            </span>
            Approvelt
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
