import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthService {
  constructor(private readonly jwt: JwtService) {}

  /**
   * Emite um token de desenvolvimento para funcionário + dispositivo.
   * TODO: substituir por autenticação real (SSO / credenciais) antes de produção.
   */
  issueDevToken(employeeId: string, deviceId: string): Promise<string> {
    return this.jwt.signAsync({ sub: employeeId, deviceId });
  }
}
