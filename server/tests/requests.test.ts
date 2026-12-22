import { describe, expect, it } from 'vitest';
import { AuditEventModel } from '../src/models/auditEvent.model.js';
import { LeaveBalanceModel } from '../src/models/leaveBalance.model.js';
import { RequestModel } from '../src/models/request.model.js';
import { UserModel } from '../src/models/user.model.js';
import { countWorkingDays } from '../src/utils/workingDays.js';
import { hashPassword } from '../src/utils/password.js';
import { api, auth, registerUser } from './helpers.js';

interface Fixture {
  token: string;
  userId: string;
  managerId: string;
  hrId: string;
}

async function makeUser(overrides: {
  name: string;
  email: string;
  role: 'EMPLOYEE' | 'MANAGER' | 'HR' | 'ADMIN';
  managerId?: string | null;
}) {
  const passwordHash = await hashPassword('Welcome@12');
  return UserModel.create({
    name: overrides.name,
    email: overrides.email,
    passwordHash,
    role: overrides.role,
    managerId: overrides.managerId ?? null,
  });
}

/** Registers an employee, then wires up a manager and an HR approver directly. */
async function fixture(): Promise<Fixture> {
  const { res } = await registerUser();
  const userId = res.body.data.user.id as string;
  const token = res.body.data.token as string;

  const manager = await makeUser({ name: 'Priya Nair', email: 'priya@approveit.test', role: 'MANAGER' });
  const hr = await makeUser({ name: 'Isha Rao', email: 'isha@approveit.test', role: 'HR' });
  await UserModel.updateOne({ _id: userId }, { managerId: manager._id });

  return { token, userId, managerId: manager._id.toString(), hrId: hr._id.toString() };
}

const leave = (from: string, to: string, category = 'CASUAL') => ({
  type: 'LEAVE' as const,
  category,
  from,
  to,
  reason: 'Family function in Pune',
});

/** Unique future weekday ranges so tests never collide with "today". */
let offset = 21;
const nextRange = (workingDays: number) => {
  const start = new Date(Date.UTC(2027, 0, 4 + offset));
  while (start.getUTCDay() === 0 || start.getUTCDay() === 6) start.setUTCDate(start.getUTCDate() + 1);
  const end = new Date(start);
  let counted = 1;
  while (counted < workingDays) {
    end.setUTCDate(end.getUTCDate() + 1);
    if (end.getUTCDay() !== 0 && end.getUTCDay() !== 6) counted += 1;
  }
  offset += workingDays + 3;
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return { from: iso(start), to: iso(end), workingDays };
};

const raise = (token: string, body: unknown) =>
  api().post('/api/v1/requests').set(auth(token)).send(body);

describe('working days', () => {
  it('skips Saturday and Sunday', () => {
    expect(countWorkingDays('2026-12-21', '2026-12-25')).toBe(5);
    expect(countWorkingDays('2026-12-25', '2026-12-28')).toBe(2);
    expect(countWorkingDays('2026-12-26', '2026-12-27')).toBe(0);
    expect(countWorkingDays('2026-12-25', '2026-12-21')).toBe(0);
  });
});

describe('POST /api/v1/requests', () => {
  it('creates a four working day leave with a manager and an HR step', async () => {
    const { token, managerId, hrId } = await fixture();
    const range = nextRange(4);
    const res = await raise(token, leave(range.from, range.to));

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      type: 'LEAVE',
      status: 'PENDING',
      category: 'CASUAL',
      dates: { from: range.from, to: range.to, workingDays: 4 },
      currentStep: { index: 1, total: 2, timeoutHours: 48 },
    });
    expect(res.body.data.steps).toHaveLength(2);
    expect(res.body.data.steps[0]).toMatchObject({ role: 'MANAGER', status: 'PENDING' });
    expect(res.body.data.steps[0].approver.id).toBe(managerId);
    expect(res.body.data.steps[1]).toMatchObject({ role: 'HR', timeoutHours: 24 });
    expect(res.body.data.steps[1].approver.id).toBe(hrId);
    expect(res.body.data.currentStep.dueAt).toEqual(expect.any(String));
    expect(res.body.data.history).toHaveLength(1);
    expect(res.body.data.history[0].type).toBe('SUBMITTED');
  });

  it('creates a two working day leave with a manager step only', async () => {
    const { token } = await fixture();
    const range = nextRange(2);
    const res = await raise(token, leave(range.from, range.to));

    expect(res.status).toBe(201);
    expect(res.body.data.steps).toHaveLength(1);
    expect(res.body.data.currentStep.total).toBe(1);
    expect(res.body.data.steps[0].role).toBe('MANAGER');
  });

  it('adds HR for an expense above ₹5,000 and not below', async () => {
    const { token } = await fixture();
    const big = await raise(token, {
      type: 'EXPENSE',
      category: 'Travel',
      amount: 5400,
      expenseDate: '2026-12-14',
      description: 'Hotel · 2 nights, Pune',
    });
    const small = await raise(token, {
      type: 'EXPENSE',
      category: 'Travel',
      amount: 1200,
      expenseDate: '2026-12-15',
      description: 'Taxi to the airport',
    });

    expect(big.status).toBe(201);
    expect(big.body.data.steps).toHaveLength(2);
    expect(big.body.data.steps[1].role).toBe('HR');
    expect(small.status).toBe(201);
    expect(small.body.data.steps).toHaveLength(1);
    expect(small.body.data.amount).toBe(1200);
  });

  it('rejects a request when the requester has no reporting manager', async () => {
    const { res: registered } = await registerUser();
    const range = nextRange(2);
    const res = await raise(registered.body.data.token, leave(range.from, range.to));

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/no reporting manager/i);
  });

  it('rejects an overlapping pending leave with 409', async () => {
    const { token } = await fixture();
    const range = nextRange(4);
    await raise(token, leave(range.from, range.to));
    const overlap = await raise(token, leave(range.from, range.to));

    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('CONFLICT');
    expect(overlap.body.error.message).toMatch(/overlap/i);
  });

  it('rejects leave beyond the remaining balance with 409', async () => {
    const { token, userId } = await fixture();
    await LeaveBalanceModel.updateOne({ userId }, { entitled: 20, used: 18, pending: 0 });
    const range = nextRange(5);

    const res = await raise(token, leave(range.from, range.to));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/leave days? left/i);
  });

  it('validates the body and the date order', async () => {
    const { token } = await fixture();
    const range = nextRange(2);
    const res = await raise(token, leave(range.to, range.from));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /api/v1/requests/:id/withdraw', () => {
  it('releases the held balance and records the event', async () => {
    const { token, userId } = await fixture();
    const range = nextRange(4);
    const created = await raise(token, leave(range.from, range.to));
    const id = created.body.data.id as string;

    const before = await LeaveBalanceModel.findOne({ userId });
    expect(before?.pending).toBe(4);

    const res = await api().post(`/api/v1/requests/${id}/withdraw`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('WITHDRAWN');
    expect(res.body.data.canWithdraw).toBe(false);

    const after = await LeaveBalanceModel.findOne({ userId });
    expect(after?.pending).toBe(0);

    const events = await AuditEventModel.find({ requestId: id }).sort({ at: 1 });
    expect(events.map((event) => event.type)).toEqual(['SUBMITTED', 'WITHDRAWN']);

    const again = await api().post(`/api/v1/requests/${id}/withdraw`).set(auth(token));
    expect(again.status).toBe(409);
  });
});

describe('GET /api/v1/requests', () => {
  it('filters by type and status, sorts and pages', async () => {
    const { token } = await fixture();
    const first = nextRange(2);
    const second = nextRange(2);
    await raise(token, leave(first.from, first.to));
    await raise(token, leave(second.from, second.to));
    await raise(token, {
      type: 'EXPENSE',
      category: 'Travel',
      amount: 900,
      expenseDate: '2026-12-10',
      description: 'Taxi to the airport',
    });

    const all = await api().get('/api/v1/requests').set(auth(token));
    expect(all.status).toBe(200);
    expect(all.body.data.total).toBe(3);
    expect(all.body.data.items).toHaveLength(3);

    const expenses = await api().get('/api/v1/requests?type=EXPENSE').set(auth(token));
    expect(expenses.body.data.total).toBe(1);
    expect(expenses.body.data.items[0].type).toBe('EXPENSE');

    const newestId = all.body.data.items[0].id as string;
    await api().post(`/api/v1/requests/${newestId}/withdraw`).set(auth(token));
    const withdrawn = await api().get('/api/v1/requests?status=WITHDRAWN').set(auth(token));
    expect(withdrawn.body.data.total).toBe(1);
    expect(withdrawn.body.data.items[0].id).toBe(newestId);

    const paged = await api().get('/api/v1/requests?page=2&pageSize=2').set(auth(token));
    expect(paged.body.data).toMatchObject({ page: 2, pageSize: 2, total: 3 });
    expect(paged.body.data.items).toHaveLength(1);

    const newest = all.body.data.items.map((item: { id: string }) => item.id as string);
    const oldest = await api().get('/api/v1/requests?sortBy=raisedAt&sortDir=asc').set(auth(token));
    expect(oldest.body.data.items.map((item: { id: string }) => item.id)).toEqual([...newest].reverse());

    const searched = await api().get('/api/v1/requests?search=airport').set(auth(token));
    expect(searched.body.data.total).toBe(1);
  });

  it('requires a token', async () => {
    const res = await api().get('/api/v1/requests');
    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/requests/:id', () => {
  it('returns the detail with history for the requester', async () => {
    const { token } = await fixture();
    const range = nextRange(2);
    const created = await raise(token, leave(range.from, range.to));
    const res = await api().get(`/api/v1/requests/${created.body.data.id}`).set(auth(token));

    expect(res.status).toBe(200);
    expect(res.body.data.history).toHaveLength(1);
    expect(res.body.data.balanceImpact).toMatch(/held while pending/i);
  });

  it('returns 404 for a request raised by somebody else', async () => {
    const owner = await fixture();
    const range = nextRange(2);
    const created = await raise(owner.token, leave(range.from, range.to));

    const other = await registerUser({ email: 'other@approveit.test' });
    const res = await api()
      .get(`/api/v1/requests/${created.body.data.id}`)
      .set(auth(other.res.body.data.token as string));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('PATCH /api/v1/requests/:id/resubmit', () => {
  it('restarts a sent-back request at step 1 with a fresh due date', async () => {
    const { token } = await fixture();
    const original = nextRange(2);
    const created = await raise(token, leave(original.from, original.to));
    const id = created.body.data.id as string;

    // The approvals milestone owns the decisions; simulate the approver here.
    await RequestModel.updateOne(
      { _id: id },
      {
        $set: {
          status: 'SENT_BACK',
          'steps.0.status': 'SENT_BACK',
          'steps.0.actedAt': new Date(),
          'steps.0.comment': 'Dates clash with your other leave',
        },
      },
    );

    const edited = nextRange(5);
    const res = await api()
      .patch(`/api/v1/requests/${id}/resubmit`)
      .set(auth(token))
      .send(leave(edited.from, edited.to));

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      status: 'PENDING',
      dates: { from: edited.from, to: edited.to, workingDays: 5 },
      currentStep: { index: 1, total: 2 },
    });
    expect(res.body.data.steps[0].status).toBe('PENDING');
    expect(res.body.data.steps[0].actedAt).toBeNull();
    expect(res.body.data.steps[0].comment).toBeNull();
    expect(res.body.data.steps[0].approver.id).toBe(created.body.data.steps[0].approver.id);

    const types = res.body.data.history.map((event: { type: string }) => event.type);
    expect(types).toEqual(['SUBMITTED', 'RESUBMITTED']);
  });

  it('refuses to resubmit a pending request', async () => {
    const { token } = await fixture();
    const original = nextRange(2);
    const created = await raise(token, leave(original.from, original.to));
    const edited = nextRange(2);

    const res = await api()
      .patch(`/api/v1/requests/${created.body.data.id}/resubmit`)
      .set(auth(token))
      .send(leave(edited.from, edited.to));

    expect(res.status).toBe(409);
  });
});

describe('POST /api/v1/requests/:id/cancel', () => {
  it('cancels an approved future leave and restores the balance', async () => {
    const { token, userId } = await fixture();
    const range = nextRange(2);
    const created = await raise(token, leave(range.from, range.to));
    const id = created.body.data.id as string;

    await RequestModel.updateOne({ _id: id }, { status: 'APPROVED' });
    await LeaveBalanceModel.updateOne({ userId }, { $inc: { pending: -2, used: 2 } });

    const detail = await api().get(`/api/v1/requests/${id}`).set(auth(token));
    expect(detail.body.data.canCancel).toBe(true);

    const res = await api().post(`/api/v1/requests/${id}/cancel`).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');

    const balance = await LeaveBalanceModel.findOne({ userId });
    expect(balance?.used).toBe(0);
  });

  it('refuses to cancel a leave that already started', async () => {
    const { token } = await fixture();
    const created = await raise(token, leave('2020-01-06', '2020-01-07'));
    const id = created.body.data.id as string;
    await RequestModel.updateOne({ _id: id }, { status: 'APPROVED' });

    const res = await api().post(`/api/v1/requests/${id}/cancel`).set(auth(token));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/already started/i);
  });
});

describe('GET /api/v1/requests/balance', () => {
  it('reports the balance with the held days', async () => {
    const { token } = await fixture();
    const range = nextRange(4);
    await raise(token, leave(range.from, range.to));

    const res = await api().get('/api/v1/requests/balance').set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ entitled: 20, used: 0, pending: 4, available: 16 });
  });
});
