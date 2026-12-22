import { describe, expect, it } from 'vitest';
import { LeaveBalanceModel } from '../src/models/leaveBalance.model.js';
import { UserModel } from '../src/models/user.model.js';
import { api, auth, credentials, registerUser } from './helpers.js';

describe('POST /api/v1/auth/register', () => {
  it('creates an Employee with no manager and a default leave balance', async () => {
    const { res } = await registerUser();

    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({
      name: credentials.name,
      email: credentials.email,
      role: 'EMPLOYEE',
      managerId: null,
      isActive: true,
    });
    expect(res.body.data.user).not.toHaveProperty('passwordHash');
    expect(res.body.data.token).toEqual(expect.any(String));

    const balance = await LeaveBalanceModel.findOne({ userId: res.body.data.user.id });
    expect(balance?.entitled).toBe(20);
  });

  it('ignores a role or managerId injected in the body', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...credentials, role: 'ADMIN', managerId: '507f1f77bcf86cd799439011' });

    expect(res.body.data.user.role).toBe('EMPLOYEE');
    expect(res.body.data.user.managerId).toBeNull();
  });

  it('rejects a duplicate email with 409', async () => {
    await registerUser();
    const { res } = await registerUser();
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: { code: 'CONFLICT' } });
  });

  it('rejects a weak password and a mismatched confirmation', async () => {
    const res = await api()
      .post('/api/v1/auth/register')
      .send({ ...credentials, password: 'abc', confirmPassword: 'abcd' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toHaveProperty('password');
    expect(res.body.error.details).toHaveProperty('confirmPassword');
  });
});

describe('POST /api/v1/auth/login', () => {
  it('signs in with the right password', async () => {
    await registerUser();
    const res = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: credentials.password });

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe(credentials.email);
  });

  it('returns the same error for a wrong password and an unknown email', async () => {
    await registerUser();
    const wrongPassword = await api()
      .post('/api/v1/auth/login')
      .send({ email: credentials.email, password: 'Nope@1234' });
    const unknownEmail = await api()
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@approveit.test', password: credentials.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
  });
});

describe('GET /api/v1/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { res } = await registerUser();
    const me = await api().get('/api/v1/auth/me').set(auth(res.body.data.token));

    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(credentials.email);
  });

  it('refuses a missing or tampered token', async () => {
    const { res } = await registerUser();
    const missing = await api().get('/api/v1/auth/me');
    const tampered = await api().get('/api/v1/auth/me').set(auth(`${res.body.data.token}x`));

    expect(missing.status).toBe(401);
    expect(tampered.status).toBe(401);
  });

  it('refuses a token for a deactivated account', async () => {
    const { res } = await registerUser();
    await UserModel.updateOne({ email: credentials.email }, { isActive: false });

    const me = await api().get('/api/v1/auth/me').set(auth(res.body.data.token));
    expect(me.status).toBe(401);
  });
});

describe('GET /api/v1/health', () => {
  it('reports the database as up', async () => {
    const res = await api().get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'UP', database: 'UP' });
  });
});

describe('unknown routes', () => {
  it('return the uniform error envelope', async () => {
    const res = await api().get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
  });
});
