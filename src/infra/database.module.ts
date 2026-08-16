import { Global, Module } from '@nestjs/common';
import { Pool } from 'pg';

export const PG_POOL = 'PG_POOL';

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): Pool =>
        new Pool({
          connectionString:
            process.env.DATABASE_URL ?? 'postgres://geo:geo@localhost:5432/geo',
        }),
    },
  ],
  exports: [PG_POOL],
})
export class DatabaseModule {}
