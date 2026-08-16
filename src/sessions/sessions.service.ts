import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { PG_POOL } from '../infra/database.module';
import { REDIS } from '../infra/redis.module';
import { lastPositionKey, LOCATIONS_CHANNEL } from '../realtime/channels';

@Injectable()
export class SessionsService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async start(employeeId: string, deviceId: string) {
    const active = await this.pool.query(
      'SELECT id FROM work_sessions WHERE employee_id = $1 AND ended_at IS NULL',
      [employeeId],
    );
    if (active.rowCount) {
      throw new ConflictException('Já existe uma sessão ativa para este funcionário');
    }

    const result = await this.pool.query(
      `INSERT INTO work_sessions (employee_id, device_id, started_at)
       VALUES ($1, $2, now())
       RETURNING id, started_at`,
      [employeeId, deviceId],
    );

    return {
      sessionId: result.rows[0].id,
      startedAt: result.rows[0].started_at,
    };
  }

  async end(employeeId: string) {
    const result = await this.pool.query(
      `UPDATE work_sessions
       SET ended_at = now()
       WHERE employee_id = $1 AND ended_at IS NULL
       RETURNING id, ended_at`,
      [employeeId],
    );
    if (!result.rowCount) {
      throw new NotFoundException('Nenhuma sessão ativa para este funcionário');
    }

    await this.redis.del(lastPositionKey(employeeId));
    await this.redis.publish(
      LOCATIONS_CHANNEL,
      JSON.stringify({ type: 'session_ended', employeeId }),
    );

    return {
      sessionId: result.rows[0].id,
      endedAt: result.rows[0].ended_at,
    };
  }

  /** Retorna a sessão ativa do funcionário, se existir. */
  async findActive(employeeId: string): Promise<{ id: string } | null> {
    const result = await this.pool.query(
      'SELECT id FROM work_sessions WHERE employee_id = $1 AND ended_at IS NULL',
      [employeeId],
    );
    return result.rowCount ? { id: result.rows[0].id } : null;
  }
}
