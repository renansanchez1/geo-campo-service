import { Global, Module } from '@nestjs/common';
import Redis from 'ioredis';

export const REDIS = 'REDIS';
export const REDIS_SUB = 'REDIS_SUB';

const redisUrl = (): string => process.env.REDIS_URL ?? 'redis://localhost:6379';

@Global()
@Module({
  providers: [
    { provide: REDIS, useFactory: (): Redis => new Redis(redisUrl()) },
    {
      provide: REDIS_SUB,
      useFactory: (client: Redis): Redis => client.duplicate(),
      inject: [REDIS],
    },
  ],
  exports: [REDIS, REDIS_SUB],
})
export class RedisModule {}
