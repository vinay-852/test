import { z } from 'zod';
import { ROLES } from '../constants/roles.js';
import { email, objectId, password, personName } from './common.js';

export const registerSchema = z
  .object({
    name: personName,
    email,
    password,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({ email, password: z.string().min(1) });

export const userDto = z.object({
  id: objectId,
  name: z.string(),
  email,
  role: z.enum(ROLES),
  managerId: objectId.nullable(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});

export const loginResponse = z.object({
  token: z.string(),
  user: userDto,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UserDto = z.infer<typeof userDto>;
export type LoginResponse = z.infer<typeof loginResponse>;
