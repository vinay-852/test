import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { loginSchema, type LoginInput } from '@approveit/shared';
import { Button } from '@/components/ui/button';
import { Field, describedBy } from '@/components/ui/field';
import { Mail } from 'lucide-react';
import { PasswordInput } from '@/components/ui/password-input';
import { Input } from '@/components/ui/input';
import { ApiClientError } from '@/lib/api';
import { useLogin } from './useAuth';

export function LoginForm({ redirectTo = '/dashboard' }: { redirectTo?: string }) {
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login.mutateAsync(values);
      window.location.assign(redirectTo);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const fields = err.fieldErrors();
        for (const [field, message] of Object.entries(fields)) {
          setError(field as keyof LoginInput, { message });
        }
        setFormError(err.status === 401 ? 'Invalid email or password. Check the details and try again.' : err.message);
      } else {
        setFormError('Could not sign in. Check your connection and try again.');
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-describedby={formError ? 'login-error' : undefined}>
      <h2 className="text-h2 font-extrabold tracking-tight text-ink">Welcome back</h2>
      <p className="mt-0.5 mb-5 text-small text-faint">Sign in to continue</p>

      {formError ? (
        <p id="login-error" role="alert" className="mb-4 rounded-md border border-rejected/30 bg-rejected-soft px-3 py-2 text-small text-rejected">
          {formError}
        </p>
      ) : null}

      <div className="grid gap-4">
        <Field id="email" label="Email address" required error={errors.email?.message}>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            autoFocus
            required
            icon={<Mail />}
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy('email', errors.email?.message)}
            {...register('email')}
          />
        </Field>

        <Field id="password" label="Password" required error={errors.password?.message}>
          <PasswordInput
            id="password"
            required
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={describedBy('password', errors.password?.message)}
            {...register('password')}
          />
        </Field>

        <Button type="submit" variant="primary" size="lg" block loading={isSubmitting || login.isPending}>
          Sign in
        </Button>
      </div>

      <p className="mt-4 text-center text-small text-faint">
        New here?{' '}
        <Link to="/register" className="font-semibold text-primary-600 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}
