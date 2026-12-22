import request from 'supertest';
import { createApp } from '../src/app.js';

export const api = () => request(createApp());

export const credentials = {
  name: 'Alex Smith',
  email: 'alex.smith@approveit.test',
  password: 'Welcome@12',
  confirmPassword: 'Welcome@12',
};

export async function registerUser(overrides: Partial<typeof credentials> = {}) {
  const body = { ...credentials, ...overrides };
  const res = await api().post('/api/v1/auth/register').send(body);
  return { res, body };
}

export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
