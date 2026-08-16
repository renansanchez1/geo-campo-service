import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsISO8601,
  IsNumber,
  IsOptional,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class PointDto {
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  lng: number;

  /** Precisão do fix em metros, reportada pelo GPS. */
  @IsOptional()
  @IsNumber()
  accuracy?: number;

  /** Velocidade em km/h, quando disponível. */
  @IsOptional()
  @IsNumber()
  speed?: number;

  /** Nível de bateria do dispositivo (0–100). */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  battery?: number;

  /** Horário da coleta no dispositivo (ISO 8601). */
  @IsISO8601()
  recordedAt: string;
}

export class IngestLocationsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => PointDto)
  points: PointDto[];
}
