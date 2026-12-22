import { logger } from '../config/logger.js';
import { ApprovalService } from '../services/approval.service.js';

const INTERVAL_MS = 60_000;

let timer: NodeJS.Timeout | null = null;

async function tick(): Promise<void> {
  try {
    const moved = await ApprovalService.escalateOverdue();
    if (moved > 0) logger.info({ moved }, 'Escalated overdue approval steps');
  } catch (err) {
    logger.error({ err }, 'Escalation sweep failed');
  }
}

/** Starts the overdue-approval sweep. Never started under NODE_ENV=test. */
export function startEscalationJob(): void {
  if (timer) return;
  timer = setInterval(() => void tick(), INTERVAL_MS);
  timer.unref();
  void tick();
}

export function stopEscalationJob(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
