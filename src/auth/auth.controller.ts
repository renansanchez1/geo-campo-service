import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { DevTokenDto } from './dto/dev-token.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Endpoint de conveniência para desenvolvimento — não expor em produção. */
  @Post('token')
  async issueToken(@Body() dto: DevTokenDto): Promise<{ accessToken: string }> {
    const accessToken = await this.auth.issueDevToken(dto.employeeId, dto.deviceId);
    return { accessToken };
  }
}
