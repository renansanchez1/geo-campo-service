import { Inject, Logger } from '@nestjs/common';
import { OnModuleInit } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import Redis from 'ioredis';
import { Server } from 'socket.io';
import { REDIS_SUB } from '../infra/redis.module';
import { LOCATIONS_CHANNEL } from './channels';

/**
 * Canal em tempo real consumido pelo painel web.
 * Assina o pub/sub do Redis e repassa cada evento aos clientes conectados:
 *  - "position": nova posição aceita de um funcionário
 *  - "session_ended": funcionário encerrou a jornada
 */
@WebSocketGateway({ namespace: '/v1/stream', cors: { origin: '*' } })
export class RealtimeGateway implements OnModuleInit {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server: Server;

  constructor(@Inject(REDIS_SUB) private readonly subscriber: Redis) {}

  async onModuleInit(): Promise<void> {
    await this.subscriber.subscribe(LOCATIONS_CHANNEL);
    this.subscriber.on('message', (_channel: string, message: string) => {
      try {
        const event = JSON.parse(message);
        this.server.emit(event.type ?? 'position', event);
      } catch (error) {
        this.logger.warn(`Evento inválido no canal de localizações: ${String(error)}`);
      }
    });
    this.logger.log(`Assinado no canal "${LOCATIONS_CHANNEL}"`);
  }
}
