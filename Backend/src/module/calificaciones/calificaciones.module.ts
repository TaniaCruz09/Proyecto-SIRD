import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EsquelaRow } from './esquelas_rows/esquelas_rows.entity';
import { EsquelaRowController } from './esquelas_rows/esquelas_rows.controller';
import { EsquelaRowService } from './esquelas_rows/esquelas_rows.service';
import { EsquelaHeadEntity } from './esquela_head/entities/squela_head.entity';
import { EsquelaHeadController } from './esquela_head/esquela_head.controller';
import { EsquelaHeadService } from './esquela_head/squela_head.service';
import { EsquelasController } from './esquela_head/esquelas.controller';
import { EsquelaResumenService } from './esquela_head/esquela-resumen.service';
import { NotaCualitativaService } from './nota-cualitativa/nota-cualitativa.service';
import { PromediosService } from './promedios/promedios.service';
import { CorteEstadoService } from './cortes/corte-estado.service';
import { AnioLectivoCalendarizacion } from '../catalogos/entities/anioLectivoCalendarizacion.entity';
import { NotaCualitativa } from '../catalogos/entities/notaCualitativa.entity';
import { Centro } from '../centroEducativo/entities/centro.entity';
import { EsquelaPdfService } from './esquela_head/esquela-pdf.service';
import { RendimientoController } from './rendimiento/rendimiento.controller';
import { RendimientoService } from './rendimiento/rendimiento.service';
import { RendimientoGrupo } from './rendimiento/entities/rendimiento-grupo.entity';
import { RendimientoAsignatura } from './rendimiento/entities/rendimiento-asignatura.entity';
import { Grupos } from '../organizacionEscolar/entities/grupos.entity';
import { GrupoAsignaturaDocente } from '../organizacionEscolar/entities/GrupoAsignaturaDocente.entity';
import { GradesEntity } from '../catalogos';
import { User } from '../auth/entities';
import { GrupoAsignaturaConEstudiantes } from '../organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity';
import { AccesoEstudianteGuard } from './esquelas_rows/guards/acceso-estudiante.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EsquelaRow,
      EsquelaHeadEntity,
      AnioLectivoCalendarizacion,
      NotaCualitativa,
      Centro,
      RendimientoGrupo,
      RendimientoAsignatura,
      Grupos,
      GrupoAsignaturaDocente,
      GradesEntity,
      User,
      GrupoAsignaturaConEstudiantes,
    ]),
  ],
  controllers: [
    EsquelaRowController,
    EsquelaHeadController,
    EsquelasController,
    RendimientoController,
  ],
  providers: [
    AccesoEstudianteGuard,
    EsquelaRowService,
    EsquelaHeadService,
    EsquelaResumenService,
    NotaCualitativaService,
    PromediosService,
    CorteEstadoService,
    EsquelaPdfService,
    RendimientoService,
  ],
  exports: [TypeOrmModule, NotaCualitativaService, PromediosService],
})
export class CalificacionesModule { }
