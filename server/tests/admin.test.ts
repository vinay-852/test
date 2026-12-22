import { describe, expect, it } from 'vitest';
import { ManagerRequestModel } from '../src/models/managerRequest.model.js';
import { RequestModel } from '../src/models/request.model.js';
import { UserModel } from '../src/models/user.model.js';
import { WorkflowModel } from '../src/models/workflow.model.js';
import { api, auth, registerUser } from './helpers.js';

/** Registers a user, then promotes them to a role with an optional manager. */
async function makeUser(
  name: string,
  role: 'EMPLOYEE' | 'MANAGER' | 'HR' | 'ADMIN',
  managerId?: string | null,
) {
  const email = `${name.toLowerCase().replace(/\s+/g, '.')}@approveit.test`;
  const { res } = await registerUser({ name, email });
  const token = res.body.data.token as string;
  const id = res.body.data.user.id as string;
  await UserModel.updateOne({ _id: id }, { role, managerId: managerId ?? null });
  return { id, token, name, email };
}

const saveWorkflow = (token: string, type: string, body: unknown) =>
  api().put(`/api/v1/admin/workflows/${type}`).set(auth(token)).send(body);

const step = (index: number, role: 'MANAGER' | 'HR', timeoutHours = 48, condition: unknown = null) => ({
  index,
  role,
  timeoutHours,
  condition,
});

const leaveWorkflow = {
  name: 'Leave approval',
  active: true,
  steps: [
    step(1, 'MANAGER', 48),
    step(2, 'HR', 24, { field: 'DAYS', operator: 'GT', value: 3 }),
  ],
};

describe('GET /api/v1/admin/workflows', () => {
  it('serves one workflow per type, with the default chain before anything is saved', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');

    const res = await api().get('/api/v1/admin/workflows').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(3);
    expect(res.body.data.items.map((item: { type: string }) => item.type)).toEqual([
      'LEAVE',
      'WFH',
      'EXPENSE',
    ]);

    const leave = res.body.data.items[0];
    expect(leave.steps).toHaveLength(2);
    expect(leave.steps[0]).toMatchObject({ index: 1, role: 'MANAGER', timeoutHours: 48 });
    expect(leave.steps[1]).toMatchObject({ role: 'HR', condition: { field: 'DAYS', operator: 'GT', value: 3 } });
  });

  it('refuses anyone who is not an Admin', async () => {
    const hr = await makeUser('Isha Rao', 'HR');
    const res = await api().get('/api/v1/admin/workflows').set(auth(hr.token));
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/v1/admin/workflows/:type', () => {
  it('saves the steps, renumbers them and reports the new chain', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');

    const res = await saveWorkflow(admin.token, 'LEAVE', leaveWorkflow);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ type: 'LEAVE', name: 'Leave approval', active: true });
    expect(res.body.data.steps).toHaveLength(2);
    expect(res.body.data.steps.map((item: { index: number }) => item.index)).toEqual([1, 2]);

    const saved = await WorkflowModel.findOne({ type: 'LEAVE' });
    expect(saved?.steps).toHaveLength(2);
    expect(saved?.updatedBy?.toString()).toBe(admin.id);
  });

  it('rejects a workflow with no steps', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const res = await saveWorkflow(admin.token, 'WFH', { name: 'Work from home approval', active: true, steps: [] });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await WorkflowModel.countDocuments()).toBe(0);
  });

  it('rejects a step without an approver role', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const res = await saveWorkflow(admin.token, 'WFH', {
      name: 'Work from home approval',
      active: true,
      steps: [{ index: 1, role: 'ADMIN', timeoutHours: 24, condition: null }],
    });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('steps.0.role');
  });

  it('rejects a timeout outside 1..168 hours', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const res = await saveWorkflow(admin.token, 'WFH', {
      name: 'Work from home approval',
      active: true,
      steps: [step(1, 'MANAGER', 0)],
    });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('steps.0.timeoutHours');
  });

  it('keeps a saved chain when a request is raised afterwards', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    await makeUser('Isha Rao', 'HR');

    // Two days of leave would normally skip HR; the saved workflow makes it always run.
    await saveWorkflow(admin.token, 'LEAVE', {
      name: 'Leave approval',
      active: true,
      steps: [step(1, 'MANAGER', 48), step(2, 'HR', 24)],
    });

    const res = await api()
      .post('/api/v1/requests')
      .set(auth(employee.token))
      .send({ type: 'LEAVE', category: 'CASUAL', from: '2027-03-01', to: '2027-03-02', reason: 'Family function' });

    expect(res.status).toBe(201);
    expect(res.body.data.steps).toHaveLength(2);
    expect(res.body.data.steps[1].role).toBe('HR');
  });
});

describe('POST /api/v1/admin/workflows/preview', () => {
  it('marks the HR step skipped for a two-day leave', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');

    const res = await api()
      .post('/api/v1/admin/workflows/preview')
      .set(auth(admin.token))
      .send({ type: 'LEAVE', workingDays: 2, amount: 0, steps: leaveWorkflow.steps });

    expect(res.status).toBe(200);
    expect(res.body.data.steps).toHaveLength(2);
    expect(res.body.data.steps[0]).toMatchObject({ role: 'MANAGER', skipped: false, reason: null });
    expect(res.body.data.steps[1]).toMatchObject({
      role: 'HR',
      skipped: true,
      reason: 'Skipped when days ≤ 3',
    });
    expect(res.body.data.effective).toHaveLength(1);
  });

  it('keeps the HR step for a five-day leave', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');

    const res = await api()
      .post('/api/v1/admin/workflows/preview')
      .set(auth(admin.token))
      .send({ type: 'LEAVE', workingDays: 5, amount: 0, steps: leaveWorkflow.steps });

    expect(res.body.data.steps[1]).toMatchObject({ role: 'HR', skipped: false });
    expect(res.body.data.effective).toHaveLength(2);
  });

  it('falls back to the saved workflow when no steps are sent', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    await saveWorkflow(admin.token, 'EXPENSE', {
      name: 'Expense approval',
      active: true,
      steps: [step(1, 'MANAGER', 48), step(2, 'HR', 24, { field: 'AMOUNT', operator: 'GT', value: 5000 })],
    });

    const res = await api()
      .post('/api/v1/admin/workflows/preview')
      .set(auth(admin.token))
      .send({ type: 'EXPENSE', workingDays: 0, amount: 1200 });

    expect(res.status).toBe(200);
    expect(res.body.data.steps[1]).toMatchObject({ role: 'HR', skipped: true });
  });
});

describe('GET /api/v1/admin/users', () => {
  it('lists users with their manager name and leave entitlement', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const manager = await makeUser('Priya Nair', 'MANAGER');
    await makeUser('Alex Smith', 'EMPLOYEE', manager.id);

    const res = await api().get('/api/v1/admin/users?search=Alex').set(auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.items[0]).toMatchObject({
      name: 'Alex Smith',
      role: 'EMPLOYEE',
      managerId: manager.id,
      managerName: 'Priya Nair',
      leaveEntitled: 20,
    });
  });
});

describe('PATCH /api/v1/admin/users/:id', () => {
  it('changes the role, manager and leave entitlement', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE');

    const res = await api()
      .patch(`/api/v1/admin/users/${employee.id}`)
      .set(auth(admin.token))
      .send({ role: 'MANAGER', managerId: manager.id, leaveEntitled: 24 });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      role: 'MANAGER',
      managerId: manager.id,
      managerName: 'Priya Nair',
      leaveEntitled: 24,
    });
  });

  it('refuses self-reporting', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const manager = await makeUser('Priya Nair', 'MANAGER');

    const res = await api()
      .patch(`/api/v1/admin/users/${manager.id}`)
      .set(auth(admin.token))
      .send({ role: 'MANAGER', managerId: manager.id, leaveEntitled: 20 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/their own manager/i);
  });

  it('refuses a reporting loop', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const top = await makeUser('Isha Rao', 'HR');
    const middle = await makeUser('Priya Nair', 'MANAGER', top.id);
    await makeUser('Alex Smith', 'EMPLOYEE', middle.id);

    // Making Isha report to Priya would close the loop Isha → Priya → Isha.
    const res = await api()
      .patch(`/api/v1/admin/users/${top.id}`)
      .set(auth(admin.token))
      .send({ role: 'HR', managerId: middle.id, leaveEntitled: 20 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('That would create a reporting loop');

    // The reporting line is unchanged.
    const unchanged = await UserModel.findById(top.id);
    expect(unchanged?.managerId ?? null).toBeNull();
  });

  it('refuses a reporting loop below the user too', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const top = await makeUser('Isha Rao', 'HR');
    const middle = await makeUser('Priya Nair', 'MANAGER', top.id);
    const leaf = await makeUser('Alex Smith', 'MANAGER', middle.id);

    // Alex is two levels below Isha: making Isha report to Alex closes the loop.
    const res = await api()
      .patch(`/api/v1/admin/users/${top.id}`)
      .set(auth(admin.token))
      .send({ role: 'HR', managerId: leaf.id, leaveEntitled: 20 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('That would create a reporting loop');
  });

  it('refuses an employee as a manager', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE');
    const other = await makeUser('Tom Reed', 'EMPLOYEE');

    const res = await api()
      .patch(`/api/v1/admin/users/${employee.id}`)
      .set(auth(admin.token))
      .send({ role: 'EMPLOYEE', managerId: other.id, leaveEntitled: 20 });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Manager or HR/i);
  });
});

describe('GET /api/v1/admin/users/tree', () => {
  it('flattens the hierarchy and flags everybody below the user as a loop', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const top = await makeUser('Isha Rao', 'HR');
    const middle = await makeUser('Priya Nair', 'MANAGER', top.id);
    const leaf = await makeUser('Alex Smith', 'EMPLOYEE', middle.id);

    const res = await api().get(`/api/v1/admin/users/tree?userId=${middle.id}`).set(auth(admin.token));
    expect(res.status).toBe(200);

    const items = res.body.data.items as { id: string; depth: number; wouldLoop: boolean; isSelf: boolean }[];
    const byId = new Map(items.map((item) => [item.id, item]));

    expect(byId.get(top.id)).toMatchObject({ depth: 0, wouldLoop: false });
    expect(byId.get(middle.id)).toMatchObject({ depth: 1, wouldLoop: true, isSelf: true });
    expect(byId.get(leaf.id)).toMatchObject({ depth: 2, wouldLoop: true });
    expect(byId.get(admin.id)?.depth).toBe(0);
  });
});

describe('manager requests', () => {
  it('approving a request changes the reporting manager for new requests', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const oldManager = await makeUser('Rahul Menon', 'MANAGER');
    const newManager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Mei Tan', 'EMPLOYEE', oldManager.id);

    const raised = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: newManager.id, reason: 'Moved to the Pune project' });

    expect(raised.status).toBe(201);
    expect(raised.body.data).toMatchObject({
      status: 'PENDING',
      currentManager: { id: oldManager.id },
      requestedManager: { id: newManager.id },
    });

    const queue = await api().get('/api/v1/admin/manager-requests').set(auth(admin.token));
    expect(queue.status).toBe(200);
    expect(queue.body.data.counts.pending).toBe(1);

    const decided = await api()
      .post(`/api/v1/admin/manager-requests/${raised.body.data.id}/decision`)
      .set(auth(admin.token))
      .send({ action: 'APPROVE', version: 0 });

    expect(decided.status).toBe(200);
    expect(decided.body.data.status).toBe('APPROVED');
    expect(decided.body.data.decidedBy.name).toBe('Dana Paul');

    const user = await UserModel.findById(employee.id);
    expect(user?.managerId?.toString()).toBe(newManager.id);

    const again = await api()
      .post(`/api/v1/admin/manager-requests/${raised.body.data.id}/decision`)
      .set(auth(admin.token))
      .send({ action: 'REJECT', comment: 'Too late', version: 0 });
    expect(again.status).toBe(409);
  });

  it('rejecting leaves the reporting line alone and keeps the comment', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const oldManager = await makeUser('Rahul Menon', 'MANAGER');
    const newManager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Mei Tan', 'EMPLOYEE', oldManager.id);

    const raised = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: newManager.id, reason: 'Moved to the Pune project' });

    const decided = await api()
      .post(`/api/v1/admin/manager-requests/${raised.body.data.id}/decision`)
      .set(auth(admin.token))
      .send({ action: 'REJECT', comment: 'Ask your current manager first', version: 0 });

    expect(decided.status).toBe(200);
    expect(decided.body.data).toMatchObject({
      status: 'REJECTED',
      decisionComment: 'Ask your current manager first',
    });

    const user = await UserModel.findById(employee.id);
    expect(user?.managerId?.toString()).toBe(oldManager.id);
  });

  it('rejecting without a comment is refused', async () => {
    const admin = await makeUser('Dana Paul', 'ADMIN');
    const newManager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Mei Tan', 'EMPLOYEE');

    const raised = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: newManager.id, reason: 'Joined the platform team' });

    const res = await api()
      .post(`/api/v1/admin/manager-requests/${raised.body.data.id}/decision`)
      .set(auth(admin.token))
      .send({ action: 'REJECT', version: 0 });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('comment');
  });

  it('allows only one pending request per employee', async () => {
    const newManager = await makeUser('Priya Nair', 'MANAGER');
    const otherManager = await makeUser('Rahul Menon', 'MANAGER');
    const employee = await makeUser('Mei Tan', 'EMPLOYEE');

    const first = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: newManager.id, reason: 'Joined the platform team' });
    expect(first.status).toBe(201);

    const second = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: otherManager.id, reason: 'Or maybe this team' });

    expect(second.status).toBe(409);
    expect(await ManagerRequestModel.countDocuments({ employeeId: employee.id })).toBe(1);
  });

  it('refuses an employee as the requested manager', async () => {
    const employee = await makeUser('Mei Tan', 'EMPLOYEE');
    const other = await makeUser('Tom Reed', 'EMPLOYEE');

    const res = await api()
      .post('/api/v1/manager-requests')
      .set(auth(employee.token))
      .send({ requestedManagerId: other.id, reason: 'We work together' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Manager or HR/i);
  });
});

describe('GET /api/v1/requests/all', () => {
  async function seedRequest(requesterId: string, managerId: string) {
    return RequestModel.create({
      type: 'LEAVE',
      status: 'PENDING',
      requesterId,
      managerId,
      leaveCategory: 'ANNUAL',
      reason: 'Year-end trip',
      from: '2027-12-28',
      to: '2027-12-30',
      workingDays: 3,
      steps: [
        {
          index: 1,
          role: 'MANAGER',
          approverId: managerId,
          status: 'PENDING',
          actedAt: null,
          comment: null,
          onBehalfOfId: null,
          dueAt: new Date(Date.now() + 48 * 3_600_000),
          timeoutHours: 48,
        },
      ],
      currentStepIndex: 1,
      balanceDays: 3,
    });
  }

  it('requires HR or Admin', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    await seedRequest(employee.id, manager.id);

    const asEmployee = await api().get('/api/v1/requests/all').set(auth(employee.token));
    expect(asEmployee.status).toBe(403);

    const asManager = await api().get('/api/v1/requests/all').set(auth(manager.token));
    expect(asManager.status).toBe(403);

    const hr = await makeUser('Isha Rao', 'HR');
    const asHr = await api().get('/api/v1/requests/all').set(auth(hr.token));
    expect(asHr.status).toBe(200);
    expect(asHr.body.data.total).toBe(1);
    expect(asHr.body.data.items[0].requester.name).toBe('Alex Smith');

    const admin = await makeUser('Dana Paul', 'ADMIN');
    const asAdmin = await api().get('/api/v1/requests/all').set(auth(admin.token));
    expect(asAdmin.status).toBe(200);
  });

  it('filters by type, status and requester', async () => {
    const hr = await makeUser('Isha Rao', 'HR');
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const other = await makeUser('Tom Reed', 'EMPLOYEE', manager.id);

    await seedRequest(employee.id, manager.id);
    await seedRequest(other.id, manager.id);
    await RequestModel.updateOne({ requesterId: other.id }, { $set: { type: 'WFH', status: 'APPROVED' } });

    const leave = await api().get('/api/v1/requests/all?type=LEAVE').set(auth(hr.token));
    expect(leave.body.data.total).toBe(1);
    expect(leave.body.data.items[0].type).toBe('LEAVE');

    const approved = await api().get('/api/v1/requests/all?status=APPROVED').set(auth(hr.token));
    expect(approved.body.data.total).toBe(1);
    expect(approved.body.data.items[0].type).toBe('WFH');

    const mine = await api().get(`/api/v1/requests/all?requesterId=${employee.id}`).set(auth(hr.token));
    expect(mine.body.data.total).toBe(1);
    expect(mine.body.data.items[0].requester.id).toBe(employee.id);

    const searched = await api().get('/api/v1/requests/all?search=Tom').set(auth(hr.token));
    expect(searched.body.data.total).toBe(1);
  });
});
