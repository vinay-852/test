import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { registerSchema, type RegisterInput } from '@approveit/shared';
import { Button } from '@/components/ui/button';
import { Field, describedBy } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ApiClientError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useRegister } from './useAuth';

const RULES: { test: (v: string) => boolean; label: string }[] = [
  { test: (v) => v.length >= 8, label: '8+ characters' },
  { test: (v) => /[a-z]/.test(v) && /[A-Z]/.test(v), label: 'Upper and lower case' },
  { test: (v) => /\d/.test(v), label: 'A number' },
  { test: (v) => /[^\w\s]/.test(v), label: 'A symbol' },
];

export function PasswordStrength({ value }: { value: string }) {
  const passed = RULES.filter((rule) => rule.test(value)).length;
  const label = passed === 0 ? '' : passed <= 2 ? 'Weak' : passed === 3 ? 'Good' : 'Strong';
  const colour = passed <= 2 ? 'bg-rejected' : passed === 3 ? 'bg-pending' : 'bg-approved';

  return (
    <div aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {RULES.map((_, index) => (
          <span key={index} className={cn('h-1 flex-1 rounded-full', index < passed ? colour : 'bg-surface-200')} />
        ))}
      </div>
      <p className="mt-1.5 text-small text-muted">{label ? `${label} password` : 'Use 8+ characters with a number and a symbol'}</p>
      <ul className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-small text-faint">
        {RULES.map((rule) => (
          <li key={rule.label} className={cn(rule.test(value) && 'text-approved')}>
            {rule.test(value) ? '✓' : '•'} {rule.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RegisterForm() {
  const registerUser = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });
  const password = useWatch({ control, name: 'password' });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser.mutateAsync(values);
      window.location.assign('/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        for (const [field, message] of Object.entries(err.fieldErrors())) {
          setError(field as keyof RegisterInput, { message });
        }
        setFormError(err.message);
      } else {
        setFormError('Could not create the account. Check your connection and try again.');
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <h2 className="text-h2 font-extrabold tracking-tight text-ink">Create your account</h2>
      <p className="mt-0.5 mb-5 text-small text-faint">New accounts start as Employee. An Admin assigns your manager and role.</p>

      {formError ? (
        <p role="alert" className="mb-4 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4">
        <Field id="name" label="Full name" required error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            autoFocus
            required
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy('name', errors.name?.message)}
            {...register('name')}
          />
        </Field>

        <Field id="email" label="Email address" required error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy('email', errors.email?.message)}
            {...register('email')}
          />
        </Field>

        <Field id="password" label="Password" required error={errors.password?.message}>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={Boolean(errors.password)}
            aria-describedby="password-strength"
            {...register('password')}
          />
          <div id="password-strength">
            <PasswordStrength value={password} />
          </div>
        </Field>

        <Field id="confirmPassword" label="Confirm password" required error={errors.confirmPassword?.message}>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={describedBy('confirmPassword', errors.confirmPassword?.message)}
            {...register('confirmPassword')}
          />
        </Field>

        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting || registerUser.isPending}>
          Create account
        </Button>
      </div>

      <p className="mt-4 text-center text-small text-faint">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-primary-600 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
