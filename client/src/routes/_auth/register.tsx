import { createFileRoute } from '@tanstack/react-router';
import { AuthTemplate } from '@/components/templates/AuthTemplate';
import { RegisterForm } from '@/features/auth/RegisterForm';

export const Route = createFileRoute('/_auth/register')({
  head: () => ({ meta: [{ title: 'Create account · Approvelt' }] }),
  component: () => (
    <AuthTemplate>
      <RegisterForm />
    </AuthTemplate>
  ),
});
