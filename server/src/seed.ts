/**
 * Demo dataset for local testing. Idempotent: wipes and rebuilds every
 * collection, then raises requests that cover each status, every approver
 * view, a delegation and a manager-change request.
 *
 *   npm run seed --workspace=@approveit/server
 *
 * All accounts use the password `Welcome@12`.
 */
import 'dotenv/config';
import { Types } from 'mongoose';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { logger } from './config/logger.js';
import { AuditEventModel } from './models/auditEvent.model.js';
import { DelegationModel } from './models/delegation.model.js';
import { LeaveBalanceModel } from './models/leaveBalance.model.js';
import { ManagerRequestModel } from './models/managerRequest.model.js';
import { NotificationModel } from './models/notification.model.js';
import { RequestModel, type RequestStep } from './models/request.model.js';
import { UserModel } from './models/user.model.js';
import { WorkflowModel } from './models/workflow.model.js';
import { RequestService } from './services/request.service.js';
import { hashPassword } from './utils/password.js';

const PASSWORD = 'Welcome@12';
const DAY = 86_400_000;

const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const hours = (offset: number) => new Date(Date.now() + offset * 3_600_000);

async function main(): Promise<void> {
  await connectDatabase();
  await Promise.all([
    UserModel.deleteMany({}),
    LeaveBalanceModel.deleteMany({}),
    RequestModel.deleteMany({}),
    AuditEventModel.deleteMany({}),
    DelegationModel.deleteMany({}),
    ManagerRequestModel.deleteMany({}),
    NotificationModel.deleteMany({}),
    WorkflowModel.deleteMany({}),
  ]);

  const passwordHash = await hashPassword(PASSWORD);
  const create = (name: string, email: string, role: 'EMPLOYEE' | 'MANAGER' | 'HR' | 'ADMIN', managerId?: Types.ObjectId) =>
    UserModel.create({ name, email, passwordHash, role, managerId: managerId ?? null });

  // Hierarchy: Isha (HR) → Priya (Manager) → Alex, Chris, Mei; Dana is Admin.
  const isha = await create('Isha Rao', 'isha.rao@approveit.test', 'HR');
  const priya = await create('Priya Nair', 'priya.nair@approveit.test', 'MANAGER', isha._id);
  const dana = await create('Dana Paul', 'dana.paul@approveit.test', 'ADMIN');
  const rahul = await create('Rahul Menon', 'rahul.menon@approveit.test', 'MANAGER', priya._id);
  const alex = await create('Alex Smith', 'alex.smith@approveit.test', 'EMPLOYEE', priya._id);
  const chris = await create('Chris Jones', 'chris.jones@approveit.test', 'EMPLOYEE', priya._id);
  const mei = await create('Mei Tan', 'mei.tan@approveit.test', 'EMPLOYEE', priya._id);
  const laura = await create('Laura Kim', 'laura.kim@approveit.test', 'EMPLOYEE', rahul._id);
  const jane = await create('Jane Wilson', 'jane.wilson@approveit.test', 'EMPLOYEE', rahul._id);

  await LeaveBalanceModel.insertMany(
    [isha, priya, dana, rahul, alex, chris, mei, laura, jane].map((user) => ({
      userId: user._id,
      year: new Date().getFullYear(),
      entitled: 20,
    })),
  );

  const raise = async (requesterId: Types.ObjectId, body: Parameters<typeof RequestService.create>[1]) =>
    RequestService.create(requesterId.toString(), body);

  // Waiting on Priya: one expense and one leave (4 days → HR step after her).
  await raise(alex._id, {
    type: 'LEAVE',
    category: 'CASUAL',
    from: day(6),
    to: day(10),
    reason: 'Family function in Pune',
  });
  await raise(alex._id, {
    type: 'EXPENSE',
    category: 'Travel',
    amount: 5400,
    expenseDate: day(-2),
    description: 'Hotel · 2 nights, Pune',
  });
  await raise(chris._id, {
    type: 'LEAVE',
    category: 'ANNUAL',
    from: day(12),
    to: day(16),
    reason: 'Year-end trip',
  });
  await raise(mei._id, { type: 'WFH', from: day(3), to: day(4), reason: 'Internet installation at home' });
  await raise(laura._id, {
    type: 'EXPENSE',
    category: 'Client',
    amount: 1800,
    expenseDate: day(-1),
    description: 'Taxi to client site',
  });
  await raise(jane._id, {
    type: 'EXPENSE',
    category: 'Client',
    amount: 2300,
    expenseDate: day(-3),
    description: 'Client visit',
  });

  // One already decided (approved) request so history and "decided" tabs have data.
  const decided = await raise(chris._id, { type: 'WFH', from: day(-6), to: day(-5), reason: 'Home repairs' });
  const approvedRequest = await RequestModel.findById(decided.id);
  if (approvedRequest) {
    approvedRequest.status = 'APPROVED';
    approvedRequest.steps = approvedRequest.steps.map(
      (step) =>
        ({
          ...step,
          status: 'APPROVED',
          actedAt: hours(-48),
          comment: 'Fine with me.',
        }) as RequestStep,
    );
    await approvedRequest.save();
    await AuditEventModel.create([
      {
        requestId: approvedRequest._id,
        actorId: chris._id,
        type: 'SUBMITTED',
        message: 'raised a WFH request',
        at: hours(-72),
        onBehalfOfId: null,
      },
      {
        requestId: approvedRequest._id,
        actorId: priya._id,
        type: 'APPROVED',
        message: 'approved the request',
        at: hours(-48),
        onBehalfOfId: null,
      },
    ]);
  }

  // A delegation so the "Delegated to me" tab and the on-behalf-of path work.
  await DelegationModel.create({ fromUserId: priya._id, toUserId: rahul._id, from: day(-1), to: day(7) });

  // A manager-change request for the Admin queue.
  await ManagerRequestModel.create({
    employeeId: mei._id,
    currentManagerId: priya._id,
    requestedManagerId: rahul._id,
    reason: 'Moved to the Pune project',
    status: 'PENDING',
  });

  // A live workflow document so the Admin builder opens with a saved chain.
  await WorkflowModel.create({
    type: 'LEAVE',
    name: 'Leave approval',
    active: true,
    steps: [
      { index: 1, role: 'MANAGER', timeoutHours: 48, condition: null },
      { index: 2, role: 'HR', timeoutHours: 24, condition: { field: 'DAYS', operator: 'GT', value: 3 } },
    ],
  });

  logger.info(
    { users: 9, requests: await RequestModel.countDocuments() },
    `Seed complete · every account uses the password ${PASSWORD}`,
  );
  await disconnectDatabase();
}

main().catch(async (error) => {
  logger.fatal({ error }, 'Seed failed');
  await disconnectDatabase();
  process.exit(1);
});
