import { IsUUID } from 'class-validator';

export class DevTokenDto {
  @IsUUID()
  employeeId: string;

  @IsUUID()
  deviceId: string;
}
