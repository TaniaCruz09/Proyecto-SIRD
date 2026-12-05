import { ApiProperty } from '@nestjs/swagger';
import { IsInt } from 'class-validator';

export class CompletarGruposDto {
  @ApiProperty({
    description:
      'Año lectivo existente (normalmente el activo) cuyos grupos se completan',
    example: 5,
  })
  @IsInt()
  anioLectivoId: number;
}
