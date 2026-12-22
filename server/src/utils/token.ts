import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role } from '@approveit/shared';
import { env } from '../config/env.js';

export interface TokenPayload {
  sub: string;
  role: Role;
}

export const signToken = ({ sub, role }: TokenPayload): string =>
  jwt.sign({ role }, env.JWT_SECRET, {
    subject: sub,
    expiresIn: env.JWT_EXPIRES_IN,
  } as SignOptions);

export const verifyToken = (token: string): TokenPayload => {
  const decoded = jwt.verify(token, env.JWT_SECRET);
  if (typeof decoded === 'string' || !decoded.sub) throw new Error('Malformed token');
  return { sub: decoded.sub, role: decoded.role as Role };
};
