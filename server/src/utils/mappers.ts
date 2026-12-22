import type { UserDto } from '@approveit/shared';
import type { UserDocument } from '../models/user.model.js';

export function toUserDto(user: UserDocument): UserDto {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    managerId: user.managerId?.toString() ?? null,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
  };
}
