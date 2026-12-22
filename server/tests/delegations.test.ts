import { describe, expect, it } from 'vitest';
import { DelegationModel } from '../src/models/delegation.model.js';
import { UserModel } from '../src/models/user.model.js';
import { api, auth, registerUser } from './helpers.js';

/** Creates a user with a given role and (optionally) a reporting manager. */
async function makeUser(
  name: string,
  role: 'EMPLOYEE' | 'MANAGER' | 'HR' | 'ADMIN',
  managerId?: string,
) {
  const email = `${name.toLowerCase().replace(/\s+/g, '.')}@approveit.test`;
  const { res } = await registerUser({ name, email });
  const token = res.body.data.token as string;
  const id = res.body.data.user.id as string;
  await UserModel.updateOne({ _id: id }, { role, managerId: managerId ?? null });
  return { id, token, name, email };
}

const MS_PER_DAY = 86_400_000;

/** Today at UTC midnight — the unit delegations are stored in. */
const utcDay = (offsetDays = 0): Date => {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + offsetDays * MS_PER_DAY,
  );
};

const isoDay = (offsetDays: number): string => utcDay(offsetDays).toISOString().slice(0, 10);

const create = (token: string, body: Record<string, unknown>) =>
  api().post('/api/v1/delegations').set(auth(token)).send(body);

describe('POST /api/v1/delegations', () => {
  it('creates a delegation for a Manager', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');

    const res = await create(manager.token, {
      toUserId: delegate.id,
      from: isoDay(-1),
      to: isoDay(7),
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      from: isoDay(-1),
      to: isoDay(7),
      status: 'ACTIVE',
      usedCount: 0,
      fromUser: { id: manager.id, name: 'Priya Nair', role: 'MANAGER' },
      toUser: { id: delegate.id, name: 'Rahul Menon', role: 'MANAGER' },
    });
    expect(res.body.data.id).toMatch(/^[a-f\d]{24}$/i);

    const stored = await DelegationModel.find({ fromUserId: manager.id });
    expect(stored).toHaveLength(1);
    expect(stored[0]?.toUserId.toString()).toBe(delegate.id);
    expect(stored[0]?.from.toISOString()).toBe(`${isoDay(-1)}T00:00:00.000Z`);
    expect(stored[0]?.to.toISOString()).toBe(`${isoDay(7)}T00:00:00.000Z`);
  });

  it('refuses delegating to yourself with 400', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');

    const res = await create(manager.token, {
      toUserId: manager.id,
      from: isoDay(0),
      to: isoDay(3),
    });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/yourself/i);
    expect(res.body.error.details).toHaveProperty('toUserId');
    expect(await DelegationModel.countDocuments()).toBe(0);
  });

  it('refuses an end date before the start with 400', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');

    const res = await create(manager.token, {
      toUserId: delegate.id,
      from: isoDay(5),
      to: isoDay(2),
    });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('to');
    expect(await DelegationModel.countDocuments()).toBe(0);
  });

  it('refuses a circular delegation with 409 and names the person and dates', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Isha Rao', 'HR');

    // Isha already delegates to Priya over an overlapping window.
    await DelegationModel.create({
      fromUserId: delegate.id,
      toUserId: manager.id,
      from: utcDay(-2),
      to: utcDay(4),
    });

    const res = await create(manager.token, {
      toUserId: delegate.id,
      from: isoDay(2),
      to: isoDay(5),
    });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/circular delegation/i);
    expect(res.body.error.message).toContain('Isha Rao');
    expect(res.body.error.details).toMatchObject({
      reason: 'CIRCULAR',
      personName: 'Isha Rao',
      existingFrom: isoDay(-2),
      existingTo: isoDay(4),
    });

    // Nothing was written on top of the existing reverse delegation.
    expect(await DelegationModel.countDocuments({ fromUserId: manager.id })).toBe(0);
  });

  it('allows the reverse delegation when the windows do not overlap', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Isha Rao', 'HR');

    await DelegationModel.create({
      fromUserId: delegate.id,
      toUserId: manager.id,
      from: utcDay(-10),
      to: utcDay(-5),
    });

    const res = await create(manager.token, {
      toUserId: delegate.id,
      from: isoDay(0),
      to: isoDay(3),
    });

    expect(res.status).toBe(201);
  });

  it('refuses an Employee delegate with 400 and an Employee caller with 403', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    const other = await makeUser('Tom Reed', 'MANAGER');

    const asDelegate = await create(manager.token, {
      toUserId: employee.id,
      from: isoDay(0),
      to: isoDay(2),
    });
    expect(asDelegate.status).toBe(400);

    const asCaller = await create(employee.token, {
      toUserId: other.id,
      from: isoDay(0),
      to: isoDay(2),
    });
    expect(asCaller.status).toBe(403);
  });
});

describe('GET /api/v1/delegations', () => {
  it('computes ACTIVE, SCHEDULED and ENDED from today and lists only your own', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');
    const outsider = await makeUser('Tom Reed', 'MANAGER');

    const active = await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: utcDay(-3),
      to: utcDay(4),
    });
    const scheduled = await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: utcDay(6),
      to: utcDay(9),
    });
    const ended = await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: utcDay(-20),
      to: utcDay(-10),
    });
    await DelegationModel.create({
      fromUserId: outsider.id,
      toUserId: delegate.id,
      from: utcDay(-1),
      to: utcDay(1),
    });

    const res = await api().get('/api/v1/delegations').set(auth(manager.token));

    expect(res.status).toBe(200);
    const byId = new Map(
      (res.body.data.items as { id: string; status: string }[]).map((item) => [item.id, item.status]),
    );
    expect(byId.size).toBe(3);
    expect(byId.get(active._id.toString())).toBe('ACTIVE');
    expect(byId.get(scheduled._id.toString())).toBe('SCHEDULED');
    expect(byId.get(ended._id.toString())).toBe('ENDED');

    // Live windows sort before scheduled, which sorts before past.
    expect(res.body.data.items.map((item: { status: string }) => item.status)).toEqual([
      'ACTIVE',
      'SCHEDULED',
      'ENDED',
    ]);
  });

  it('refuses an Employee with 403', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);

    const res = await api().get('/api/v1/delegations').set(auth(employee.token));
    expect(res.status).toBe(403);
  });
});

describe('GET /api/v1/delegations/candidates', () => {
  it('lists Managers and HR without the caller', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    await makeUser('Rahul Menon', 'MANAGER');
    await makeUser('Isha Rao', 'HR');
    await makeUser('Alex Smith', 'EMPLOYEE', manager.id);
    await makeUser('Dana Whit', 'ADMIN');

    const res = await api().get('/api/v1/delegations/candidates').set(auth(manager.token));

    expect(res.status).toBe(200);
    expect(res.body.data.items.map((item: { name: string }) => item.name).sort()).toEqual([
      'Isha Rao',
      'Rahul Menon',
    ]);
    expect(
      res.body.data.items.every((item: { role: string }) => ['MANAGER', 'HR'].includes(item.role)),
    ).toBe(true);
  });

  it('refuses an Employee with 403', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const employee = await makeUser('Alex Smith', 'EMPLOYEE', manager.id);

    const res = await api().get('/api/v1/delegations/candidates').set(auth(employee.token));
    expect(res.status).toBe(403);
  });
});

describe('DELETE /api/v1/delegations/:id', () => {
  it('ends your own delegation and refuses someone else’s', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');
    const outsider = await makeUser('Tom Reed', 'MANAGER');

    const delegation = await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: utcDay(-1),
      to: utcDay(3),
    });

    const denied = await api()
      .delete(`/api/v1/delegations/${delegation._id.toString()}`)
      .set(auth(outsider.token));
    expect(denied.status).toBe(403);
    expect(await DelegationModel.countDocuments()).toBe(1);

    const res = await api()
      .delete(`/api/v1/delegations/${delegation._id.toString()}`)
      .set(auth(manager.token));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(delegation._id.toString());
    expect(await DelegationModel.countDocuments()).toBe(0);
  });

  it('refuses to end a delegation that has already ended', async () => {
    const manager = await makeUser('Priya Nair', 'MANAGER');
    const delegate = await makeUser('Rahul Menon', 'MANAGER');

    const delegation = await DelegationModel.create({
      fromUserId: manager.id,
      toUserId: delegate.id,
      from: utcDay(-20),
      to: utcDay(-10),
    });

    const res = await api()
      .delete(`/api/v1/delegations/${delegation._id.toString()}`)
      .set(auth(manager.token));
    expect(res.status).toBe(409);
  });
});
