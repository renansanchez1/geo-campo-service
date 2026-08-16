import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IngestLocationsDto } from './dto/ingest-locations.dto';
import { LocationsService } from './locations.service';

@Controller('locations')
@UseGuards(JwtAuthGuard)
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  /** Recebe um lote de pings do app. Exige sessão de trabalho ativa. */
  @Post()
  ingest(
    @Req() req: { user: AuthenticatedUser },
    @Body() dto: IngestLocationsDto,
  ) {
    return this.locations.ingest(req.user.sub, dto.points);
  }
}
