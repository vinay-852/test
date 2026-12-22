import { Check, Eye, EyeOff, Lock } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';

const RULES: { test: (value: string) => boolean; label: string }[] = [
  { test: (value) => value.length >= 8, label: '8+ characters' },
  { test: (value) => /[a-z]/.test(value) && /[A-Z]/.test(value), label: 'Upper and lower case' },
  { test: (value) => /\d/.test(value), label: 'A number' },
  { test: (value) => /[^\w\s]/.test(value), label: 'A symbol' },
];

export const passwordScore = (value: string) => RULES.filter((rule) => rule.test(value)).length;

/** Four-bar strength meter with words, never colour alone. */
export function PasswordStrength({ value, id }: { value: string; id?: string }) {
  const passed = passwordScore(value);
  const label = passed === 0 ? 'Use 8+ characters with a number and a symbol' : passed <= 2 ? 'Weak password' : passed === 3 ? 'Good password' : 'Strong password';
  const tone = passed <= 2 ? 'bg-rejected' : passed === 3 ? 'bg-pending' : 'bg-approved';

  return (
    <div id={id} aria-live="polite" className="grid gap-1.5">
      <div className="flex gap-1.5" aria-hidden="true">
        {RULES.map((_, index) => (
          <span
            key={index}
            className={cn('h-1 flex-1 rounded-full transition-colors', index < passed ? tone : 'bg-surface-200')}
          />
        ))}
      </div>
      <p className="text-small text-muted">{label}</p>
      <ul className="grid grid-cols-2 gap-x-3 text-small text-faint">
        {RULES.map((rule) => {
          const met = rule.test(value);
          return (
            <li key={rule.label} className={cn('flex items-center gap-1', met && 'text-approved')}>
              <Check aria-hidden="true" className={cn('size-3', met ? 'opacity-100' : 'opacity-30')} />
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type PasswordInputProps = Omit<ComponentProps<typeof Input>, 'type' | 'trailing'>;

export function PasswordInput({ className, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      icon={<Lock />}
      className={className}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          className="grid size-8 place-items-center rounded-md text-faint transition-colors hover:bg-surface-100 hover:text-ink"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          tabIndex={0}
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </button>
      }
    />
  );
}
