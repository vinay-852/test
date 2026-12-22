import { createFileRoute } from '@tanstack/react-router';
import { zodValidator } from '@tanstack/zod-adapter';
import { z } from 'zod';
import { AuthTemplate } from '@/components/templates/AuthTemplate';
import { LoginForm } from '@/features/auth/LoginForm';

const searchSchema = z.object({ redirect: z.string().optional() });

export const Route = createFileRoute('/_auth/login')({
  validateSearch: zodValidator(searchSchema),
  head: () => ({ meta: [{ title: 'Sign in · Approvelt' }] }),
  component: LoginPage,
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  return (
    <AuthTemplate>
      <LoginForm redirectTo={redirect ?? '/dashboard'} />
    </AuthTemplate>
  );
}
