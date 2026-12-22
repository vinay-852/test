import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { tokenStore } from '@/lib/tokenStore';
import { LoginForm } from './LoginForm';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <a href="/register">{children}</a>,
  useNavigate: () => vi.fn(),
}));

const renderForm = () => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LoginForm />
    </QueryClientProvider>,
  );
};

describe('LoginForm', () => {
  it('labels every field and marks the required ones', () => {
    renderForm();
    expect(screen.getByLabelText(/email address/i)).toBeRequired();
    expect(screen.getByLabelText(/^password/i)).toBeRequired();
    expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled();
  });

  it('shows field errors instead of submitting an invalid form', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderForm();

    await userEvent.type(screen.getByLabelText(/email address/i), 'not-an-email');
    await userEvent.type(screen.getByLabelText(/^password/i), 'x');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText(/enter a valid email/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('reports invalid credentials returned by the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    renderForm();

    await userEvent.type(screen.getByLabelText(/email address/i), 'alex.smith@approveit.test');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Welcome@12');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid email or password/i);
    expect(tokenStore.get()).toBeNull();
  });

  it('stores the token after a successful sign in', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            token: 'jwt-token',
            user: {
              id: '507f1f77bcf86cd799439011',
              name: 'Alex Smith',
              email: 'alex.smith@approveit.test',
              role: 'EMPLOYEE',
              managerId: null,
              isActive: true,
              createdAt: new Date().toISOString(),
            },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.spyOn(window, 'location', 'get').mockReturnValue({ assign: vi.fn() } as unknown as Location);
    renderForm();

    await userEvent.type(screen.getByLabelText(/email address/i), 'alex.smith@approveit.test');
    await userEvent.type(screen.getByLabelText(/^password/i), 'Welcome@12');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => expect(tokenStore.get()).toBe('jwt-token'));
  });
});
