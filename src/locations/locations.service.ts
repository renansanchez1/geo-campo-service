import { ConflictException, Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { PG_POOL } from '../infra/database.module';
import { REDIS } from '../infra/redis.module';
import { lastPositionKey, LOCATIONS_CHANNEL } from '../realtime/channels';
import { SessionsService } from '../sessions/sessions.service';
import { PointDto } from './dto/ingest-locations.dto';

const COLS_PER_ROW = 8;

@Injectable()
export class LocationsService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly sessions: SessionsService,
  ) {}

  async ingest(employeeId: string, points: PointDto[]) {
    // Regra central do projeto (LGPD): sem sessão ativa, nenhum ping é aceito.
    const session = await this.sessions.findActive(employeeId);
    if (!session) {
      throw new ConflictException(
        'Sem sessão de trabalho ativa — pings fora de jornada são rejeitados',
      );
    }

    await this.insertBatch(session.id, employeeId, points);

    const latest = points.reduce((a, b) =>
      new Date(a.recordedAt) > new Date(b.recordedAt) ? a : b,
    );

    const lastPosition = {
      type: 'position',
      employeeId,
      sessionId: session.id,
      lat: latest.lat,
      lng: latest.lng,
      accuracy: latest.accuracy ?? null,
      battery: latest.battery ?? null,
      recordedAt: latest.recordedAt,
      receivedAt: new Date().toISOString(),
    };

    await this.redis.set(lastPositionKey(employeeId), JSON.stringify(lastPosition));
    await this.redis.publish(LOCATIONS_CHANNEL, JSON.stringify(lastPosition));

    return { accepted: points.length, sessionId: session.id };
  }

  private async insertBatch(
    sessionId: string,
    employeeId: string,
    points: PointDto[],
  ): Promise<void> {
    const placeholders = points
      .map((_, i) => {
        const b = i * COLS_PER_ROW;
        return `($${b + 1}, $${b + 2}, ST_SetSRID(ST_MakePoint($${b + 3}, $${b + 4}), 4326), $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`;
      })
      .join(', ');

    const values = points.flatMap((p) => [
      sessionId,
      employeeId,
      p.lng,
      p.lat,
      p.accuracy ?? null,
      p.speed ?? null,
      p.battery ?? null,
      p.recordedAt,
    ]);

    await this.pool.query(
      `INSERT INTO location_points
         (session_id, employee_id, geom, accuracy_m, speed_kmh, battery_pct, recorded_at)
       VALUES ${placeholders}`,
      values,
    );
  }
}
