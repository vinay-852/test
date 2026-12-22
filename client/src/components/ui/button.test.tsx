import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('renders a plain button with its label', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it('merges onto a single child with asChild instead of nesting a button', () => {
    render(
      <Button asChild variant="primary">
        <a href="/requests">New request</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'New request' });
    expect(link).toHaveAttribute('href', '/requests');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('keeps asChild working while showing a loading spinner', () => {
    // Regression: a spinner beside the child made Radix Slot throw
    // "Slot failed to slot onto its children".
    render(
      <Button asChild loading>
        <a href="/inbox">Back to the inbox</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: /back to the inbox/i });
    expect(link).toHaveAttribute('aria-busy', 'true');
  });

  it('works with a styled anchor as the child', () => {
    // A router Link needs a RouterProvider; the merge behaviour is the same.
    render(
      <Button asChild size="sm" className="min-h-9">
        <a href="/requests">My requests</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'My requests' });
    expect(link).toHaveAttribute('href', '/requests');
    expect(link.className).toContain('min-h-9');
  });

  it('is disabled while loading and exposes aria-busy', () => {
    render(<Button loading>Saving</Button>);
    const button = screen.getByRole('button', { name: /saving/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});
