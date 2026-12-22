import mongoose from 'mongoose';
import type { HealthStatus } from '@approveit/shared';

export const HealthService = {
  getHealthStatus(): HealthStatus {
    const dbUp = mongoose.ConnectionStates.connected === mongoose.connection.readyState;
    return {
      status: dbUp ? 'UP' : 'DOWN',
      database: dbUp ? 'UP' : 'DOWN',
      timestamp: new Date().toISOString(),
    };
  },
};
