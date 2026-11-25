import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as moment from 'moment-timezone';
import { Repository } from 'typeorm';
import { UserRole, roleMatches } from '../../auth/enums';
import { User } from '../../auth/entities';
import { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { GradesEntity } from '../../catalogos';
import { Centro } from '../../centroEducativo/entities/centro.entity';
import { GrupoAsignaturaDocente } from '../../organizacionEscolar/entities/GrupoAsignaturaDocente.entity';
import { Grupos } from '../../organizacionEscolar/entities/grupos.entity';
import { EsquelaHeadEntity } from '../esquela_head/entities/squela_head.entity';
import { EsquelaResumenService } from '../esquela_head/esquela-resumen.service';
import { RendimientoAsignatura } from './entities/rendimiento-asignatura.entity';
import { RendimientoGrupo } from './entities/rendimiento-grupo.entity';
import {
  ConteoPorSexo,
  NotaVistaFuente,
  VISTA_FINAL,
  clasificarAplazado,
  contarPorSexo,
  esMateriaReprobada,
  porcentaje,
  valorVista,
  vistaTieneNotas,
} from './rendimiento.helper';

const SEXO_FEMENINO = 'femenino';

export interface RendimientoAsignaturaReporte {
  id: number;
  nombre: string;
  aprobados: ConteoPorSexo;
  reprobados: ConteoPorSexo;
  porcentajeAprob: number;
  porcentajeReprob: number;
}

export interface VistaRendimiento {
  id: string;
  nombre: string;
}

export interface VistasRendimiento {
  final: VistaRendimiento;
  periodos: {
    id: string;
    nombre: string;
    cortes: VistaRendimiento[];
  }[];
}

export interface RendimientoGrupoReporte {
  grupo: {
    id: number;
    gradoId: number | null;
    grado: string | null;
    seccion: string | null;
    turno: string | null;
    modalidad: string | null;
    anioLectivo: number | null;
    docenteGuia: string | null;
  };
  centro: {
    nombreCentro: string | null;
    codigoEstablecimiento: string | null;
    codigoCentro: string | null;
  };
  grados: { id: number; nombre: string }[];
  general: {
    matriculaInicial: ConteoPorSexo;
    matriculaActual: ConteoPorSexo;
    aprobadosLimpio: ConteoPorSexo;
    aplazados1a2: ConteoPorSexo;
    aplazados3mas: ConteoPorSexo;
    retencion: ConteoPorSexo;
    porcentajeAprob: ConteoPorSexo;
  };
  asignaturas: RendimientoAsignaturaReporte[];
  vista: VistaRendimiento;
  vistas: VistasRendimiento;
  actualizadoEn: string | null;
}

interface EstudianteDelGrupo {
  id: number;
  femenino: boolean;
  activo: boolean;
}

interface AsignaturaDelGrupo {
  id: number;
  nombre: string;
}

/**
 * Reporte de rendimiento académico de un grupo.
 *
 * Se guarda en `rendimiento_grupo` / `rendimiento_asignatura` y se recalcula
 * en cada consulta, de modo que siempre refleja las notas y la matrícula
 * actuales del grupo.
 *
 * Reglas:
 * - Matrícula inicial: todos los estudiantes del grupo (activos e inactivos).
 * - Matrícula actual: solo estudiantes activos.
 * - Aprobado en limpio: 0 materias reprobadas (nota final < 60).
 * - Aplazado 1 a 2 / 3 o más: cantidad de materias reprobadas.
 * - % retención = matrícula actual * 100 / matrícula inicial.
 * - % aprobación = aprobados en limpio * 100 / matrícula actual.
 */
@Injectable()
export class RendimientoService {
  constructor(
    @InjectRepository(Grupos)
    private readonly grupoRepository: Repository<Grupos>,
    @InjectRepository(GrupoAsignaturaDocente)
    private readonly grupoAsignaturaRepository: Repository<GrupoAsignaturaDocente>,
    @InjectRepository(EsquelaHeadEntity)
    private readonly esquelaHeadRepository: Repository<EsquelaHeadEntity>,
    @InjectRepository(RendimientoGrupo)
    private readonly rendimientoRepository: Repository<RendimientoGrupo>,
    @InjectRepository(GradesEntity)
    private readonly gradosRepository: Repository<GradesEntity>,
    @InjectRepository(Centro)
    private readonly centroRepository: Repository<Centro>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly esquelaResumenService: EsquelaResumenService,
  ) {}

  async build(
    grupoId: number,
    usuario?: AuthenticatedUser,
    vista = VISTA_FINAL,
  ): Promise<RendimientoGrupoReporte> {
    const grupo = await this.loadGrupo(grupoId);
    await this.assertPuedeConsultar(grupo, usuario);

    const [asignaciones, head, grados, centros] = await Promise.all([
      this.loadAsignaciones(grupoId),
      this.esquelaHeadRepository.findOne({
        where: { grupo_asignatura: { id: grupoId } },
      }),
      this.gradosRepository.find({ order: { orden: 'ASC', id: 'ASC' } }),
      this.centroRepository.find(),
    ]);

    const estudiantes = this.recolectarEstudiantes(asignaciones);
    const asignaturas = this.recolectarAsignaturas(asignaciones);
    const { notas, vistas, vista: vistaSeleccionada, hayNotas } =
      await this.cargarNotas(head?.id, vista);

    const activos = estudiantes.filter((estudiante) => estudiante.activo);
    const matriculaInicial = contarPorSexo(
      estudiantes,
      (estudiante) => estudiante.femenino,
    );
    const matriculaActual = contarPorSexo(
      activos,
      (estudiante) => estudiante.femenino,
    );

    const categorias = this.contarCategorias(
      activos,
      asignaturas,
      notas,
      hayNotas,
    );
    const asignaturasReporte = this.calcularAsignaturas(
      activos,
      asignaturas,
      notas,
      hayNotas,
      matriculaActual.as,
    );

    const general = {
      matriculaInicial,
      matriculaActual,
      aprobadosLimpio: categorias.aprobadosLimpio,
      aplazados1a2: categorias.aplazados1a2,
      aplazados3mas: categorias.aplazados3mas,
      retencion: {
        as: porcentaje(matriculaActual.as, matriculaInicial.as),
        f: porcentaje(matriculaActual.f, matriculaInicial.f),
      },
      porcentajeAprob: {
        as: porcentaje(categorias.aprobadosLimpio.as, matriculaActual.as),
        f: porcentaje(categorias.aprobadosLimpio.f, matriculaActual.f),
      },
    };

    const guardado = await this.guardar(
      grupoId,
      head?.id ?? null,
      vistaSeleccionada.id,
      general,
      asignaturasReporte,
      usuario?.id,
    );

    return {
      grupo: {
        id: grupo.id,
        gradoId: grupo.grado?.id ?? null,
        grado: grupo.grado?.grades ?? null,
        seccion: grupo.seccion?.seccion ?? null,
        turno: grupo.organizacionEscolar?.turno?.turno?.trim() ?? null,
        modalidad:
          grupo.organizacionEscolar?.turno?.modalidad?.modalidad?.trim() ??
          null,
        anioLectivo:
          grupo.organizacionEscolar?.anio_lectivo?.anio_lectivo ?? null,
        docenteGuia: this.nombreDocente(grupo.docenteGuia),
      },
      centro: {
        nombreCentro: centros[0]?.nombreCentro ?? null,
        codigoEstablecimiento: centros[0]?.codigoEstablecimiento ?? null,
        codigoCentro: centros[0]?.codigoCentro ?? null,
      },
      grados: grados.map((grado) => ({
        id: Number(grado.id),
        nombre: grado.grades ?? '',
      })),
      general,
      asignaturas: asignaturasReporte,
      vista: vistaSeleccionada,
      vistas,
      actualizadoEn: this.formatearFecha(guardado.update_at),
    };
  }

  private async loadGrupo(grupoId: number): Promise<Grupos> {
    const grupo = await this.grupoRepository
      .createQueryBuilder('grupo')
      .leftJoinAndSelect('grupo.grado', 'grado')
      .leftJoinAndSelect('grupo.seccion', 'seccion')
      .leftJoinAndSelect('grupo.docenteGuia', 'docenteGuia')
      .leftJoinAndSelect('grupo.organizacionEscolar', 'org')
      .leftJoinAndSelect('org.anio_lectivo', 'anio')
      .leftJoinAndSelect('org.turno', 'turno')
      .leftJoinAndSelect('turno.modalidad', 'modalidad')
      .where('grupo.id = :grupoId', { grupoId })
      .getOne();

    if (!grupo) throw new NotFoundException('Grupo no encontrado');
    return grupo;
  }

  private loadAsignaciones(grupoId: number) {
    return this.grupoAsignaturaRepository.find({
      where: { grupo: { id: grupoId }, activo: true },
      relations: [
        'asignatura',
        'gruposConEstudiantes',
        'gruposConEstudiantes.estudiante',
        'gruposConEstudiantes.estudiante.gender',
      ],
      order: { id: 'ASC' },
    });
  }

  /**
   * Solo el docente guía del grupo (o un administrador) puede ver el reporte.
   */
  private async assertPuedeConsultar(
    grupo: Grupos,
    usuario?: AuthenticatedUser,
  ) {
    if (usuario && roleMatches(usuario.activeRole, UserRole.ADMIN)) return;

    const user = usuario?.id
      ? await this.userRepository.findOne({
          where: { id: usuario.id },
          relations: ['docente'],
        })
      : null;

    if (
      user?.docente?.id &&
      Number(user.docente.id) === Number(grupo.docenteGuia?.id)
    ) {
      return;
    }

    throw new ForbiddenException(
      'Solo el docente guía del grupo puede consultar este rendimiento',
    );
  }

  private recolectarEstudiantes(
    asignaciones: GrupoAsignaturaDocente[],
  ): EstudianteDelGrupo[] {
    const estudiantes = new Map<number, EstudianteDelGrupo>();

    for (const asignacion of asignaciones) {
      for (const relacion of asignacion.gruposConEstudiantes ?? []) {
        const estudiante = relacion.estudiante;
        if (!estudiante?.id) continue;

        const femenino =
          (estudiante.gender?.gender ?? '').trim().toLowerCase() ===
          SEXO_FEMENINO;
        const existente = estudiantes.get(estudiante.id);

        if (!existente) {
          estudiantes.set(estudiante.id, {
            id: estudiante.id,
            femenino,
            activo: relacion.activo !== false,
          });
        } else if (relacion.activo !== false) {
          existente.activo = true;
        }
      }
    }

    return [...estudiantes.values()];
  }

  private recolectarAsignaturas(
    asignaciones: GrupoAsignaturaDocente[],
  ): AsignaturaDelGrupo[] {
    const asignaturas = new Map<number, AsignaturaDelGrupo>();

    for (const asignacion of asignaciones) {
      const id = asignacion.asignatura?.id;
      if (!id || asignaturas.has(id)) continue;

      asignaturas.set(id, {
        id,
        nombre: (asignacion.asignatura?.asignatura ?? '').trim(),
      });
    }

    return [...asignaturas.values()];
  }

  /**
   * Notas por estudiante/asignatura para la vista pedida. Se toman del resumen
   * de la esquela, que aplica las mismas reglas que la esquela (persistidas o
   * calculadas desde los cortes).
   */
  private async cargarNotas(
    esquelaHeadId: number | undefined,
    vista: string,
  ): Promise<{
    notas: Map<string, number>;
    vistas: VistasRendimiento;
    vista: VistaRendimiento;
    hayNotas: boolean;
  }> {
    const notas = new Map<string, number>();
    let vistas: VistasRendimiento = {
      final: { id: VISTA_FINAL, nombre: 'Nota final (anual)' },
      periodos: [],
    };

    if (!esquelaHeadId) {
      return { notas, vistas, vista: vistas.final, hayNotas: false };
    }

    const resumen = await this.esquelaResumenService.build(esquelaHeadId);

    const nombreCorte = (corteId: number) => {
      const corte = resumen.cortes.find((item) => item.id === corteId);
      return (
        corte?.abreviatura?.trim() ||
        corte?.corte?.trim() ||
        `Corte ${corteId}`
      );
    };

    vistas = {
      final: { id: VISTA_FINAL, nombre: 'Nota final (anual)' },
      periodos: resumen.periodos.map((periodo) => ({
        id: `S-${periodo.id}`,
        nombre: periodo.nombre,
        cortes: periodo.cortes.map((corteId) => ({
          id: `C-${corteId}`,
          nombre: nombreCorte(corteId),
        })),
      })),
    };

    const opciones: VistaRendimiento[] = [
      vistas.final,
      ...vistas.periodos.flatMap((periodo) => [
        { id: periodo.id, nombre: `${periodo.nombre} (promedio)` },
        ...periodo.cortes,
      ]),
    ];
    const vistaSeleccionada =
      opciones.find((opcion) => opcion.id === vista) ?? vistas.final;

    let hayNotas = false;

    for (const estudiante of resumen.estudiantes) {
      for (const asignatura of estudiante.asignaturas) {
        const fuente: NotaVistaFuente = {
          cortes: asignatura.cortes.map((corte) => ({
            corteId: corte.corteId,
            cuant: corte.cuant,
            registrado: corte.registrado,
          })),
          periodos: asignatura.periodos.map((periodo) => ({
            periodoId: periodo.periodoId,
            cuant: periodo.cuant,
            cortes: periodo.cortes,
          })),
          final: asignatura.final.cuant,
        };

        notas.set(
          `${estudiante.id}-${asignatura.asignaturaId}`,
          valorVista(fuente, vistaSeleccionada.id),
        );

        if (!hayNotas && vistaTieneNotas(fuente, vistaSeleccionada.id)) {
          hayNotas = true;
        }
      }
    }

    return { notas, vistas, vista: vistaSeleccionada, hayNotas };
  }

  private contarCategorias(
    activos: EstudianteDelGrupo[],
    asignaturas: AsignaturaDelGrupo[],
    notas: Map<string, number>,
    hayNotas: boolean,
  ) {
    const categorias = {
      aprobadosLimpio: { as: 0, f: 0 },
      aplazados1a2: { as: 0, f: 0 },
      aplazados3mas: { as: 0, f: 0 },
    };

    if (!hayNotas) return categorias;

    for (const estudiante of activos) {
      const reprobadas = this.contarReprobadas(estudiante.id, asignaturas, notas);
      const categoria = clasificarAplazado(reprobadas);
      const conteo =
        categoria === 'limpio'
          ? categorias.aprobadosLimpio
          : categoria === '1a2'
            ? categorias.aplazados1a2
            : categorias.aplazados3mas;

      conteo.as += 1;
      if (estudiante.femenino) conteo.f += 1;
    }

    return categorias;
  }

  private calcularAsignaturas(
    activos: EstudianteDelGrupo[],
    asignaturas: AsignaturaDelGrupo[],
    notas: Map<string, number>,
    hayNotas: boolean,
    matriculaActual: number,
  ): RendimientoAsignaturaReporte[] {
    return asignaturas.map((asignatura) => {
      let aprobados = 0;
      let aprobadosF = 0;
      let reprobados = 0;
      let reprobadosF = 0;

      if (hayNotas) {
        for (const estudiante of activos) {
          const nota = notas.get(`${estudiante.id}-${asignatura.id}`) ?? 0;

          if (esMateriaReprobada(nota)) {
            reprobados += 1;
            if (estudiante.femenino) reprobadosF += 1;
          } else {
            aprobados += 1;
            if (estudiante.femenino) aprobadosF += 1;
          }
        }
      }

      return {
        id: asignatura.id,
        nombre: asignatura.nombre,
        aprobados: { as: aprobados, f: aprobadosF },
        reprobados: { as: reprobados, f: reprobadosF },
        porcentajeAprob: porcentaje(aprobados, matriculaActual),
        porcentajeReprob: porcentaje(reprobados, matriculaActual),
      };
    });
  }

  private contarReprobadas(
    estudianteId: number,
    asignaturas: AsignaturaDelGrupo[],
    notas: Map<string, number>,
  ): number {
    let reprobadas = 0;

    for (const asignatura of asignaturas) {
      const nota = notas.get(`${estudianteId}-${asignatura.id}`) ?? 0;
      if (esMateriaReprobada(nota)) reprobadas += 1;
    }

    return reprobadas;
  }

  private async guardar(
    grupoId: number,
    esquelaHeadId: number | null,
    alcance: string,
    general: RendimientoGrupoReporte['general'],
    asignaturas: RendimientoAsignaturaReporte[],
    userId?: number,
  ): Promise<RendimientoGrupo> {
    return this.rendimientoRepository.manager.transaction(async (manager) => {
      const repo = manager.getRepository(RendimientoGrupo);
      const asignaturaRepo = manager.getRepository(RendimientoAsignatura);

      const existente = await repo.findOne({
        where: { grupo: { id: grupoId }, alcance },
      });

      const valores = {
        alcance,
        esquelaHeadId,
        matriculaInicial: general.matriculaInicial.as,
        matriculaInicialF: general.matriculaInicial.f,
        matriculaActual: general.matriculaActual.as,
        matriculaActualF: general.matriculaActual.f,
        aprobadosLimpio: general.aprobadosLimpio.as,
        aprobadosLimpioF: general.aprobadosLimpio.f,
        aplazados1a2: general.aplazados1a2.as,
        aplazados1a2F: general.aplazados1a2.f,
        aplazados3mas: general.aplazados3mas.as,
        aplazados3masF: general.aplazados3mas.f,
        retencion: general.retencion.as,
        retencionF: general.retencion.f,
        porcentajeAprob: general.porcentajeAprob.as,
        porcentajeAprobF: general.porcentajeAprob.f,
        user_update_id: userId,
      };

      let rendimientoId: number;

      if (existente?.id) {
        rendimientoId = existente.id;
        await repo.update(
          { id: rendimientoId },
          { ...valores, update_at: () => 'CURRENT_TIMESTAMP' },
        );
      } else {
        const creado = await repo.save(
          repo.create({
            grupo: { id: grupoId },
            user_create_id: userId,
            ...valores,
          }),
        );
        rendimientoId = creado.id;
      }

      await asignaturaRepo.delete({ rendimiento: { id: rendimientoId } });

      if (asignaturas.length > 0) {
        await asignaturaRepo.save(
          asignaturas.map((asignatura) =>
            asignaturaRepo.create({
              rendimiento: { id: rendimientoId },
              asignatura: { id: asignatura.id },
              aprobados: asignatura.aprobados.as,
              aprobadosF: asignatura.aprobados.f,
              reprobados: asignatura.reprobados.as,
              reprobadosF: asignatura.reprobados.f,
              porcentajeAprob: asignatura.porcentajeAprob,
              porcentajeReprob: asignatura.porcentajeReprob,
            }),
          ),
        );
      }

      const guardado = await repo.findOne({ where: { id: rendimientoId } });
      return guardado ?? { update_at: new Date() } as RendimientoGrupo;
    });
  }

  /** La entidad ya entrega la fecha formateada; un Date se formatea igual. */
  private formatearFecha(valor?: Date | string | null): string | null {
    if (!valor) return null;
    if (typeof valor === 'string') return valor;

    return moment(valor).tz('America/Managua').format('YYYY-MM-DD hh:mm A');
  }

  private nombreDocente(docente?: any): string | null {
    if (!docente) return null;

    const nombre = [
      docente.nombres,
      docente.apellido_paterno,
      docente.apellido_materno,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    return nombre || null;
  }
}
