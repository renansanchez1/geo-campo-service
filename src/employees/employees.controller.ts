import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { EmployeesService } from './employees.service';

@Controller('employees')
@UseGuards(JwtAuthGuard)
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  /** Carga inicial do painel: funcionários em jornada + última posição conhecida. */
  @Get('active')
  active() {
    return this.employees.listActive();
  }
}
