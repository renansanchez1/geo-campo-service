import { Controller, Post, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SessionsService } from './sessions.service';

@Controller('sessions')
@UseGuards(JwtAuthGuard)
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  /** Batida de entrada: abre a sessão de trabalho e libera o envio de pings. */
  @Post('start')
  start(@Req() req: { user: AuthenticatedUser }) {
    return this.sessions.start(req.user.sub, req.user.deviceId);
  }

  /** Batida de saída: encerra a sessão e bloqueia novos pings. */
  @Post('end')
  end(@Req() req: { user: AuthenticatedUser }) {
    return this.sessions.end(req.user.sub);
  }
}
