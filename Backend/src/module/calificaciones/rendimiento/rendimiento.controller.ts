import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt.guard';
import { RendimientoService } from './rendimiento.service';

@ApiTags('rendimiento')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('rendimiento')
export class RendimientoController {
  constructor(private readonly rendimientoService: RendimientoService) {}

  /**
   * Reporte de rendimiento del grupo. Recalcula y guarda los valores antes de
   * responder, por lo que siempre refleja las notas y la matrícula actuales.
   */
  @Get('grupo/:grupoId')
  async porGrupo(
    @Param('grupoId', ParseIntPipe) grupoId: number,
    @Query('vista') vista = 'FINAL',
    @Req() req,
  ) {
    const data = await this.rendimientoService.build(grupoId, req.user, vista);

    return {
      data,
      message: 'ok',
    };
  }
}
