import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { WorkflowDto, WorkflowStepDto } from '@approveit/shared';
import { ChecksPanel, checksFor, checksPass } from './ChecksPanel';
import { WorkflowBuilder } from './WorkflowBuilder';

const leaveWorkflow: WorkflowDto = {
  type: 'LEAVE',
  name: 'Leave approval',
  active: true,
  inProgress: 0,
  updatedAt: '2026-12-10T09:00:00.000Z',
  steps: [{ index: 1, role: 'MANAGER', timeoutHours: 48, condition: null }],
};

const jsonResponse = (data: unknown) =>
  new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });

/**
 * Answers the preview endpoint with whatever steps the builder sends, and
 * records the workflow PUT so the test can read the payload.
 */
const stubFetch = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = (init as RequestInit | undefined)?.method ?? 'GET';

    if (url.includes('/admin/workflows/preview')) {
      const body = JSON.parse(String((init as RequestInit).body)) as {
        type: WorkflowDto['type'];
        workingDays: number;
        amount: number;
        steps: WorkflowStepDto[];
      };
      const steps = body.steps.map((step, position) => ({
        index: position + 1,
        role: step.role,
        timeoutHours: step.timeoutHours,
        skipped: false,
        reason: null,
        condition: step.condition,
      }));
      return jsonResponse({
        type: body.type,
        workingDays: body.workingDays,
        amount: body.amount,
        steps,
        effective: steps,
      });
    }

    if (url.includes('/admin/workflows/') && method === 'PUT') {
      const body = JSON.parse(String((init as RequestInit).body)) as {
        name: string;
        active: boolean;
        steps: WorkflowStepDto[];
      };
      return jsonResponse({ ...leaveWorkflow, ...body });
    }

    return jsonResponse({});
  });

type FetchSpy = ReturnType<typeof stubFetch>;

const saveCalls = (fetchSpy: FetchSpy) =>
  fetchSpy.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'PUT');

const renderBuilder = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WorkflowBuilder type="LEAVE" workflow={leaveWorkflow} />
    </QueryClientProvider>,
  );
};

describe('workflow checks', () => {
  it('passes only when there is a step, an approver and a timeout', () => {
    expect(checksPass(checksFor([{ role: 'MANAGER', timeoutHours: 48 }]))).toBe(true);
    expect(checksPass(checksFor([]))).toBe(false);
    expect(checksPass(checksFor([{ role: null, timeoutHours: 48 }]))).toBe(false);
    expect(checksPass(checksFor([{ role: 'MANAGER', timeoutHours: 0 }]))).toBe(false);
  });

  it('names the failing check', () => {
    render(<ChecksPanel steps={[{ role: null, timeoutHours: 48 }]} />);
    expect(screen.getByText('Every step has an approver')).toBeInTheDocument();
  });
});

describe('WorkflowBuilder', () => {
  it('adds a step and saves the right payload', async () => {
    const fetchSpy = stubFetch();
    renderBuilder();

    await userEvent.click(screen.getByRole('button', { name: /add step/i }));
    expect(await screen.findByText('Step 2')).toBeInTheDocument();

    // The header and the pipeline each offer Save workflow; both submit the form.
    const [saveButton] = screen.getAllByRole('button', { name: /save workflow/i });
    await userEvent.click(saveButton!);

    await waitFor(() => expect(saveCalls(fetchSpy)).toHaveLength(1));

    const [url, init] = saveCalls(fetchSpy)[0] as [string, RequestInit];
    expect(url).toContain('/admin/workflows/LEAVE');
    expect(JSON.parse(String(init.body))).toEqual({
      name: 'Leave approval',
      active: true,
      steps: [
        { index: 1, role: 'MANAGER', timeoutHours: 48, condition: null },
        { index: 2, role: 'MANAGER', timeoutHours: 48, condition: null },
      ],
    });
  });

  it('sends the condition on a step that has one', async () => {
    const fetchSpy = stubFetch();
    renderBuilder();

    await userEvent.click(screen.getByRole('button', { name: /add step/i }));
    await screen.findByText('Step 2');

    // The new step is selected, so its editor is open.
    await userEvent.click(screen.getByRole('button', { name: /add condition/i }));

    const [saveButton] = screen.getAllByRole('button', { name: /save workflow/i });
    await userEvent.click(saveButton!);

    await waitFor(() => expect(saveCalls(fetchSpy)).toHaveLength(1));
    const [, init] = saveCalls(fetchSpy)[0] as [string, RequestInit];
    const payload = JSON.parse(String(init.body)) as { steps: WorkflowStepDto[] };
    expect(payload.steps[1]).toMatchObject({
      index: 2,
      condition: { field: 'DAYS', operator: 'GT', value: 3 },
    });
  });

  it('shows "Every step needs an approver" and blocks the save', async () => {
    const fetchSpy = stubFetch();
    renderBuilder();

    await userEvent.click(screen.getByRole('button', { name: /add step/i }));
    await screen.findByText('Step 2');

    // The new step is selected, so its editor is open. Clear its approver.
    await userEvent.click(screen.getByRole('button', { name: /clear approver/i }));

    const messages = await screen.findAllByText(/needs an approver/i);
    expect(messages.length).toBeGreaterThan(0);
    expect(messages.some((node) => /Every step needs an approver/i.test(node.textContent ?? ''))).toBe(true);

    // The button stays enabled on purpose so submitting explains the error
    // itself (design doc, page 13); the request must still never go out.
    const [saveButton] = screen.getAllByRole('button', { name: /save workflow/i });
    expect(saveButton).toBeEnabled();
    await userEvent.click(saveButton!);

    const [afterSave] = await screen.findAllByText(/Every step needs an approver/i);
    expect(afterSave).toBeInTheDocument();
    expect(saveCalls(fetchSpy)).toHaveLength(0);
  });

  it('shows the path summary the server computed', async () => {
    stubFetch();
    renderBuilder();

    expect(await screen.findByText('Path summary')).toBeInTheDocument();
    expect(await screen.findByText(/Step 1 · Reporting manager/)).toBeInTheDocument();
    expect(screen.getByText(/Escalates after 48 h/)).toBeInTheDocument();
  });
});
