import type { LoginInput, RegisterInput, UserDto } from '@approveit/shared';
import { LeaveBalanceModel } from '../models/leaveBalance.model.js';
import { UserModel } from '../models/user.model.js';
import { AppError } from '../utils/apiResponse.js';
import { toUserDto } from '../utils/mappers.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signToken } from '../utils/token.js';

export const AuthService = {
  async register(input: RegisterInput): Promise<{ token: string; user: UserDto }> {
    const exists = await UserModel.exists({ email: input.email });
    if (exists) throw AppError.conflict('That email is already registered');

    const passwordHash = await hashPassword(input.password);
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'EMPLOYEE',
      managerId: null,
    });

    await LeaveBalanceModel.create({ userId: user._id, year: new Date().getFullYear() });

    const dto = toUserDto(user);
    return { token: signToken({ sub: dto.id, role: dto.role }), user: dto };
  },

  async login({ email, password }: LoginInput): Promise<{ token: string; user: UserDto }> {
    const user = await UserModel.findOne({ email }).select('+passwordHash');
    const valid = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !valid) throw AppError.unauthorized('Invalid email or password');
    if (!user.isActive) throw AppError.unauthorized('Your account is no longer active');

    const dto = toUserDto(user);
    return { token: signToken({ sub: dto.id, role: dto.role }), user: dto };
  },

  async getCurrentUser(id: string): Promise<UserDto> {
    const user = await UserModel.findOne({ _id: id, isActive: true });
    if (!user) throw AppError.unauthorized('Your account is no longer active');
    return toUserDto(user);
  },
};
