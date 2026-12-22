import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { AuditEventModel } from '../src/models/auditEvent.model.js';
import { DelegationModel } from '../src/models/delegation.model.js';
import { LeaveBalanceModel } from '../src/models/leaveBalance.model.js';
import { NotificationModel } from '../src/models/notification.model.js';
import { RequestModel } from '../src/models/request.model.js';
import { UserModel } from '../src/models/user.model.js';
import { ApprovalService } from '../src/services/approval.service.js';
import { api, auth, registerUser } from './helpers.js';

/** Creates a user with a given role and (optionally) a reporting manager. */
async function makeUser(name: string, role: 'EMPLOYEE' | 'MANAGER' | 'HR' | 'ADMIN', managerId?: string) {
  const email = `${name.toLowerCase().replace(/\s+/g, '.')}@approveit.test`;
  const { res } = await registerUser({ name, email });
  const token = res.body.data.token as string;
  const id = res.body.data.user.id as string;
  await UserModel.updateOne({ _id: id }, { role, managerId: managerId ?? null });
  return { id, token, name, email };
}

interface SeedOptions {
  workingDays?: number;
  steps?: ('MANAGER' | 'HR')[];
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SENT_BACK';
}

/** Builds a request whose steps point at the given approvers, in order. */
async function seedRequest(
  requesterId: string,
  approvers: { id: string }[],
  options: SeedOptions = {},
) {
  const days = options.workingDays ?? 4;
  const now = Date.now();
  const steps = approvers.map((approver, position) => ({
    index: position + 1,
    role: (position === 0 ? 'MANAGER' : 'HR') as 'MANAGER' | 'HR',
    approverId: new Types.ObjectId(approver.id),
    status: 'PENDING' as const,
    actedAt: null,
    comment: null,
    onBehalfOfId: null,
    dueAt: new Date(now + (position === 0 ? 48 : 24) * 3_600_000),
    timeoutHours: position === 0 ? 48 : 24,
  }));

  const request = await RequestModel.create({
    type: 'LEAVE',
    status: options.status ?? 'PENDING',
    requesterId: new Types.ObjectId(requesterId),
    managerId: approvers[0] ? new Types.ObjectId(approvers[0].id) : null,
    leaveCategory: 'ANNUAL',
    reason: 'Year-end trip',
    from: '2026-12-28',
    to: '2027-01-02',
    workingDays: days,
    steps,
    currentStepIndex: 1,
    balanceDays: days,
  });

  await LeaveBalanceModel.updateOne(
    { userId: requesterId },
    { $set: { pending: days } },
    { upsert: true },
  );

  return request;
}

describe('GET /api/v1/inbox', () => {
  it('only shows requests waiting at the caller’s own step', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const hr = await makeUser('Isha Rao', 'HR');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const other = await makeUser('Tom Reed', 'EMPLOYEE', manager.id);

    await seedRequest(employee.id, [manager, hr]);
    await seedRequest(other.id, [manager, hr]);

    const inbox = await api().get('/api/v1/inbox').set(auth(manager.token));
    expect(inbox.status).toBe(200);
    expect(inbox.body.data.items).toHaveLength(2);
    expect(inbox.body.data.counts.waiting).toBe(2);

    const hrInbox = await api().get('/api/v1/inbox').set(auth(hr.token));
    expect(hrInbox.body.data.items).toHaveLength(0);

    const employeeInbox = await api().get('/api/v1/inbox').set(auth(employee.token));
    expect(employeeInbox.status).toBe(403);
  });

  it('orders the longest-waiting request first by default', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const other = await makeUser('Tom Reed', 'EMPLOYEE', manager.id);

    const older = await seedRequest(employee.id, [manager]);
    const newer = await seedRequest(other.id, [manager]);
    await RequestModel.updateOne({ _id: older._id }, { createdAt: new Date(Date.now() - 86_400_000) });
    await RequestModel.updateOne({ _id: newer._id }, { createdAt: new Date() });

    const inbox = await api().get('/api/v1/inbox').set(auth(manager.token));
    expect(inbox.body.data.items.map((i: { id: string }) => i.id)).toEqual([
      older._id.toString(),
      newer._id.toString(),
    ]);
  });
});

describe('POST /api/v1/requests/:id/decision', () => {
  it('approves step 1, moves to HR, then deducts the balance exactly once', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const hr = await makeUser('Isha Rao', 'HR');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager, hr]);

    const first = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'APPROVE', version: request.updatedAt.getTime() });

    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe('PENDING');
    expect(first.body.data.currentStep.index).toBe(2);

    const afterFirst = await LeaveBalanceModel.findOne({ userId: employee.id });
    expect(afterFirst?.used).toBe(0);
    expect(afterFirst?.pending).toBe(4);

    const second = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(hr.token))
      .send({ action: 'APPROVE', version: new Date(first.body.data.updatedAt).getTime() });

    expect(second.status).toBe(200);
    expect(second.body.data.status).toBe('APPROVED');

    const afterSecond = await LeaveBalanceModel.findOne({ userId: employee.id });
    expect(afterSecond?.used).toBe(4);
    expect(afterSecond?.pending).toBe(0);

    const events = await AuditEventModel.find({ requestId: request._id }).sort({ at: 1 });
    expect(events.filter((e) => e.type === 'APPROVED')).toHaveLength(2);
  });

  it('rejects without a comment with 400 and does not change the request', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'REJECT', version: request.updatedAt.getTime() });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('comment');

    const unchanged = await RequestModel.findById(request._id);
    expect(unchanged?.status).toBe('PENDING');
  });

  it('releases the pending balance on reject', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'REJECT', comment: 'Dates clash with release', version: request.updatedAt.getTime() });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('REJECTED');

    const balance = await LeaveBalanceModel.findOne({ userId: employee.id });
    expect(balance?.pending).toBe(0);
    expect(balance?.used).toBe(0);
  });

  it('sets SENT_BACK on send back', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'SEND_BACK', comment: 'Needs the bill', version: request.updatedAt.getTime() });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('SENT_BACK');
  });

  it('refuses a stale version with 409 and the current step in details', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const hr = await makeUser('Isha Rao', 'HR');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager, hr]);

    const staleVersion = request.updatedAt.getTime();
    await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'APPROVE', version: staleVersion });

    // HR's copy is still on step 1: replaying the old version must lose.
    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'APPROVE', version: staleVersion });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/just updated/i);
    expect(res.body.error.details).toMatchObject({ currentStepIndex: 2, status: 'PENDING' });
  });

  it('refuses a decision from someone who is not the current approver', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const outsider = await makeUser('Rahul Menon', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(outsider.token))
      .send({ action: 'APPROVE', version: request.updatedAt.getTime() });

    expect(res.status).toBe(403);
  });

  it('lets a live delegate act and records it on behalf of the approver', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    const today = new Date();
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
    await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: new Date(day.getTime() - 86_400_000),
      to: new Date(day.getTime() + 86_400_000),
    });

    const delegatedTab = await api()
      .get('/api/v1/inbox?tab=delegated')
      .set(auth(delegate.token));
    expect(delegatedTab.body.data.items).toHaveLength(1);
    expect(delegatedTab.body.data.items[0].onBehalfOf.name).toBe('Priya Nair');

    const res = await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(delegate.token))
      .send({ action: 'APPROVE', version: request.updatedAt.getTime() });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('APPROVED');

    const event = await AuditEventModel.findOne({ requestId: request._id, type: 'APPROVED' });
    expect(event?.onBehalfOfId?.toString()).toBe(manager.id);
  });
});

describe('escalation', () => {
  it('moves an overdue request on exactly once', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const hr = await makeUser('Isha Rao', 'HR');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager, hr]);

    await RequestModel.updateOne(
      { _id: request._id },
      { $set: { 'steps.0.dueAt': new Date(Date.now() - 3_600_000) } },
    );

    const firstRun = await ApprovalService.escalateOverdue();
    expect(firstRun).toBe(1);

    const after = await RequestModel.findById(request._id);
    expect(after?.currentStepIndex).toBe(2);
    expect(after?.steps[0]?.status).toBe('ESCALATED');

    const secondRun = await ApprovalService.escalateOverdue();
    expect(secondRun).toBe(0);
    expect(after?.steps[0]?.status).toBe('ESCALATED');

    const events = await AuditEventModel.find({ requestId: request._id, type: 'ESCALATED' });
    expect(events).toHaveLength(1);
  });
});

describe('GET /api/v1/audit', () => {
  it('refuses an employee with 403 and serves HR', async () => {
    const hr = await makeUser('Isha Rao', 'HR');
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager]);

    await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'APPROVE', version: request.updatedAt.getTime() });

    const denied = await api().get('/api/v1/audit').set(auth(employee.token));
    expect(denied.status).toBe(403);

    const allowed = await api().get('/api/v1/audit').set(auth(hr.token));
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.items.length).toBeGreaterThan(0);

    const timeline = await api()
      .get(`/api/v1/audit/${request._id.toString()}`)
      .set(auth(hr.token));
    expect(timeline.body.data.items[0].type).toBe('APPROVED');
  });
});

describe('notifications', () => {
  it('notifies the next approver when a step is approved', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const hr = await makeUser('Isha Rao', 'HR');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const request = await seedRequest(employee.id, [manager, hr]);

    await api()
      .post(`/api/v1/requests/${request._id.toString()}/decision`)
      .set(auth(manager.token))
      .send({ action: 'APPROVE', version: request.updatedAt.getTime() });

    const forHr = await NotificationModel.find({ userId: hr.id });
    expect(forHr).toHaveLength(1);
    expect(forHr[0]?.title).toMatch(/waiting for you/i);

    const list = await api().get('/api/v1/notifications').set(auth(hr.token));
    expect(list.status).toBe(200);
    expect(list.body.data.unreadCount).toBe(1);

    const notificationId = forHr[0]!._id.toString();
    const read = await api()
      .post(`/api/v1/notifications/${notificationId}/read`)
      .set(auth(hr.token));
    expect(read.body.data.unreadCount).toBe(0);

    const readAll = await api().post('/api/v1/notifications/read-all').set(auth(hr.token));
    expect(readAll.body.data.unreadCount).toBe(0);
  });
});
