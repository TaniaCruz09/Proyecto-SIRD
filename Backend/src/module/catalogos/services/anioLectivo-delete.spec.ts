// El grafo de entidades de este módulo pasa por el barrel de catalogos y dispara
// un falso "circular dependency inside @InjectRepository()". Como el servicio se
// instancia a mano en estas pruebas, basta con neutralizar el decorador.
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
  getRepositoryToken: () => 'RepositoryToken',
}));

import { AnioLectivoService } from './anioLectivo.service';
import { AnioLectivoCalendarizacion } from '../entities/anioLectivoCalendarizacion.entity';
import { OrganizacionEscolar } from 'src/module/organizacionEscolar/entities/organizacionEscolar.entity';
import { Grupos } from 'src/module/organizacionEscolar/entities/grupos.entity';
import { GrupoAsignaturaConEstudiantes } from 'src/module/organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity';

type Actualizacion = {
  entidad: string;
  criterios: Record<string, unknown>;
  cambios: Record<string, unknown>;
};

/**
 * Construye un manager transaccional falso que registra cada UPDATE lanzado,
 * de modo que se pueda verificar POR QUÉ PROPIEDAD se filtra cada tabla.
 */
const crearManagerMock = (
  anioLectivo: Record<string, unknown> | null,
  aniosRestantes: Record<string, unknown>[] = [],
) => {
  const actualizaciones: Actualizacion[] = [];
  const guardadosAnios: unknown[] = [];

  const repositorio = (entidad: { name: string }) => ({
    findOne: jest.fn().mockResolvedValue(anioLectivo),
    find: jest.fn().mockResolvedValue(aniosRestantes),
    save: jest.fn(async (valor: unknown) => valor),
    update: jest.fn(
      async (
        criterios: Record<string, unknown>,
        cambios: Record<string, unknown>,
      ) => {
        actualizaciones.push({ entidad: entidad.name, criterios, cambios });
        return { affected: 1 };
      },
    ),
    createQueryBuilder: jest.fn(() => {
      const builder = {
        select: jest.fn().mockReturnThis(),
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
        getRawMany: jest.fn().mockResolvedValue([{ id: 11 }, { id: 12 }]),
      };
      return builder;
    }),
  });

  const manager = {
    getRepository: jest.fn((entidad: { name: string }) => ({
      ...repositorio(entidad),
      save: jest.fn(async (valor: unknown) => {
        if (entidad.name === 'AnioLectivo') guardadosAnios.push(valor);
        return valor;
      }),
    })),
    transaction: jest.fn(),
  };

  const anioLectivoRepo = {
    manager: {
      transaction: jest.fn(async (callback: (m: typeof manager) => unknown) =>
        callback(manager),
      ),
    },
  };

  const servicio = new AnioLectivoService(
    anioLectivoRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  return { servicio, actualizaciones, guardadosAnios };
};

const crearAnioConGrupos = (anio_lectivo = 2026, isActive = true) => ({
  id: 1,
  anio_lectivo,
  isActive,
  organizacionEscolar: [
    {
      id: 50,
      grupos: [{ id: 100 }, { id: 101 }],
    },
  ],
});

describe('AnioLectivoService.deleteAnioLectivo', () => {
  it('filtra las matriculas por la PROPIEDAD de la relacion y no por un nombre de columna crudo', async () => {
    const { servicio, actualizaciones } = crearManagerMock(crearAnioConGrupos());

    await servicio.deleteAnioLectivo(1, 7);

    const matriculas = actualizaciones.find(
      (item) => item.entidad === GrupoAsignaturaConEstudiantes.name,
    );

    expect(matriculas).toBeDefined();
    const criterios = matriculas?.criterios ?? {};
    // Si se vuelve a escribir "grupo_asignatura_docente_id" (snake_case) la
    // criteria vuelve a ser un string suelto y el DELETE falla en Postgres.
    expect(Object.keys(criterios)).toContain('grupoAsignaturaDocente');
    expect(JSON.stringify(criterios)).not.toContain(
      'grupo_asignatura_docente_id',
    );
  });

  it('marca como borradas las matriculas, los grupos y las organizaciones del año', async () => {
    const { servicio, actualizaciones } = crearManagerMock(crearAnioConGrupos());

    await servicio.deleteAnioLectivo(1, 7);

    const entidades = actualizaciones.map((item) => item.entidad);
    expect(entidades).toEqual(
      expect.arrayContaining([
        GrupoAsignaturaConEstudiantes.name,
        Grupos.name,
        OrganizacionEscolar.name,
        AnioLectivoCalendarizacion.name,
      ]),
    );

    for (const actualizacion of actualizaciones) {
      // La calendarización usa la propiedad `delete_at` (su columna es deleted_at).
      const fecha =
        actualizacion.cambios.deleted_at ?? actualizacion.cambios.delete_at;
      expect(fecha).toBeInstanceOf(Date);
      expect(actualizacion.cambios.deleted_at_id).toBe(7);
    }
  });

  it('no consulta matriculas cuando el año todavía no tiene grupos', async () => {
    const { servicio, actualizaciones } = crearManagerMock({
      id: 2,
      anio_lectivo: 2025,
      isActive: false,
      organizacionEscolar: [],
    });

    await servicio.deleteAnioLectivo(2, 7);

    const matriculas = actualizaciones.filter(
      (item) => item.entidad === GrupoAsignaturaConEstudiantes.name,
    );
    expect(matriculas).toHaveLength(0);
  });

  it('reactiva el año lectivo anterior más reciente al eliminar el activo', async () => {
    const { servicio, guardadosAnios } = crearManagerMock(
      { ...crearAnioConGrupos(2027), id: 3 },
      [
        { id: 2, anio_lectivo: 2026, isActive: false },
        { id: 1, anio_lectivo: 2025, isActive: false },
      ],
    );

    await servicio.deleteAnioLectivo(3, 7);

    const sincronizacion = guardadosAnios.at(-1) as Record<string, unknown>[];
    expect(sincronizacion).toEqual([
      expect.objectContaining({
        id: 2,
        anio_lectivo: 2026,
        isActive: true,
        user_update_id: 7,
      }),
    ]);
  });

  it('lanza NotFound cuando el año no existe', async () => {
    const { servicio } = crearManagerMock(null);

    await expect(servicio.deleteAnioLectivo(999, 7)).rejects.toThrow(
      'Año lectivo no eliminado',
    );
  });
});
