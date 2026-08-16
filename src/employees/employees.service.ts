import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { PG_POOL } from '../infra/database.module';
import { REDIS } from '../infra/redis.module';
import { lastPositionKey } from '../realtime/channels';

@Injectable()
export class EmployeesService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async listActive() {
    const result = await this.pool.query(
      `SELECT ws.employee_id, e.name, ws.id AS session_id, ws.started_at
       FROM work_sessions ws
       JOIN employees e ON e.id = ws.employee_id
       WHERE ws.ended_at IS NULL
       ORDER BY e.name`,
    );

    if (!result.rowCount) return [];

    const keys = result.rows.map((r) => lastPositionKey(r.employee_id));
    const lastPositions = await this.redis.mget(...keys);

    return result.rows.map((row, i) => ({
      employeeId: row.employee_id,
      name: row.name,
      sessionId: row.session_id,
      startedAt: row.started_at,
      lastPosition: lastPositions[i] ? JSON.parse(lastPositions[i] as string) : null,
    }));
  }
}
