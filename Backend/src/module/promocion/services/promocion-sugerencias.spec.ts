import { PromocionService } from './promocion.service';

type GrupoEntidadFila = ReturnType<typeof grupoEntidad>;

const grupoEntidad = (opciones: {
  id: number;
  gradoId: number;
  grado: string;
  orden: number | null;
  seccionId?: number;
  seccion?: string;
  turno?: string;
  modalidad?: string;
}) => ({
  id: opciones.id,
  grado: {
    id: opciones.gradoId,
    grades: opciones.grado,
    orden: opciones.orden,
  },
  seccion: {
    id: opciones.seccionId ?? 1,
    seccion: opciones.seccion ?? 'A',
  },
  organizacionEscolar: {
    turno: {
      turno: opciones.turno ?? 'matutino',
      modalidad: { modalidad: opciones.modalidad ?? 'Modalidad regular' },
    },
  },
});

const crearCadena = (resultados: {
  getMany?: unknown[];
  getOne?: unknown;
  getRawMany?: unknown[];
}) => {
  const qb: Record<string, unknown> = {};

  for (const metodo of [
    'innerJoin',
    'innerJoinAndSelect',
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'select',
    'distinct',
  ]) {
    qb[metodo] = jest.fn(() => qb);
  }

  qb.getMany = jest.fn(async () => resultados.getMany ?? []);
  qb.getOne = jest.fn(async () => resultados.getOne ?? null);
  qb.getRawMany = jest.fn(async () => resultados.getRawMany ?? []);

  return qb;
};

const crearServicio = (opciones: {
  modo: 'sugerencias' | 'listar';
  grupoOrigen?: GrupoEntidadFila;
  gruposDestino?: GrupoEntidadFila[];
  estudiantesFilas?: { estudiante: unknown }[];
  anio?: { id: number; anio_lectivo: number; isActive: boolean };
  conteos?: unknown[];
}) => {
  const anio = opciones.anio ?? { id: 2, anio_lectivo: 2027, isActive: true };
  const estudiantesFilas = opciones.estudiantesFilas ?? [
    {
      estudiante: {
        id: 5,
        name: 'Ana',
        lastName: 'López',
        studentCode: 'A-001',
      },
    },
  ];
  const gruposDestino = opciones.gruposDestino ?? [];

  const grupoQbOrigen = crearCadena({
    getOne: opciones.grupoOrigen,
  });
  const grupoQbLista = crearCadena({
    getMany: gruposDestino,
  });

  let llamadaGrupo = 0;
  const grupoRepo = {
    createQueryBuilder: jest.fn(() => {
      llamadaGrupo += 1;
      if (opciones.modo === 'sugerencias' && llamadaGrupo === 1) {
        return grupoQbOrigen;
      }
      return grupoQbLista;
    }),
  };

  const inscripcionQb = crearCadena({ getMany: estudiantesFilas });
  const inscripcionRepo = {
    createQueryBuilder: jest.fn(() => inscripcionQb),
    query: jest.fn(async () => opciones.conteos ?? []),
  };

  const anioRepo = { findOne: jest.fn(async () => anio) };

  const dataSource = {
    getRepository: jest.fn(),
    transaction: jest.fn(),
  };

  const servicio = new PromocionService(
    anioRepo as never,
    { find: jest.fn() } as never,
    grupoRepo as never,
    inscripcionRepo as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    dataSource as never,
  );

  return { servicio, grupoRepo, inscripcionQb, inscripcionRepo };
};

describe('PromocionService.obtenerSugerencias', () => {
  it('ofrece repetir grado cuando el grado no tiene orden configurado', async () => {
    const grupoOrigen = grupoEntidad({
      id: 1,
      gradoId: 2,
      grado: 'Séptimo',
      orden: null,
    });
    const { servicio } = crearServicio({
      modo: 'sugerencias',
      grupoOrigen,
      gruposDestino: [
        grupoEntidad({ id: 10, gradoId: 2, grado: 'Séptimo', orden: null }),
        grupoEntidad({ id: 11, gradoId: 3, grado: 'Octavo', orden: null }),
      ],
    });

    const sugerencias = await servicio.obtenerSugerencias(1, 2);

    expect(sugerencias.gruposDisponibles).toEqual([]);
    expect(sugerencias.gruposRepeticion.map((grupo) => grupo.id)).toEqual([10]);
    expect(sugerencias.estudiantes[0].destinoSugeridoId).toBe(10);
    expect(sugerencias.grupoOrigen.estudiantes).toBe(1);
    expect(sugerencias.grupoOrigen.pendientes).toBe(1);
  });

  it('solo consulta estudiantes activos y sin inscripción en un año posterior', async () => {
    const grupoOrigen = grupoEntidad({
      id: 1,
      gradoId: 2,
      grado: 'Séptimo',
      orden: 1,
    });
    const { servicio, inscripcionQb } = crearServicio({
      modo: 'sugerencias',
      grupoOrigen,
      gruposDestino: [
        grupoEntidad({ id: 10, gradoId: 3, grado: 'Octavo', orden: 2 }),
      ],
    });

    await servicio.obtenerSugerencias(1, 2);

    const condiciones = (inscripcionQb.andWhere as jest.Mock).mock.calls.map(
      ([condicion]) => String(condicion),
    );

    expect(condiciones).toContain('inscripcion.activo = true');
    expect(
      condiciones.some(
        (condicion) =>
          condicion.includes('NOT EXISTS') &&
          condicion.includes('"anioOrigen"."anio_lectivo"') &&
          condicion.includes('otra.activo = true'),
      ),
    ).toBe(true);
  });
});

describe('PromocionService.listarGrupos', () => {
  it('devuelve todos los grupos e indica cuáles tienen estudiantes pendientes', async () => {
    const { servicio, inscripcionRepo } = crearServicio({
      modo: 'listar',
      gruposDestino: [
        grupoEntidad({ id: 1, gradoId: 2, grado: 'Séptimo', orden: 1 }),
        grupoEntidad({ id: 2, gradoId: 3, grado: 'Octavo', orden: 2 }),
      ],
      conteos: [
        { grupoId: 1, total: '5', pendientes: '2' },
        { grupoId: 2, total: '4', pendientes: '0' },
      ],
    });

    const grupos = await servicio.listarGrupos(1);

    expect(grupos).toHaveLength(2);
    expect(grupos[0]).toEqual(
      expect.objectContaining({ id: 1, estudiantes: 5, pendientes: 2 }),
    );
    expect(grupos[1]).toEqual(
      expect.objectContaining({ id: 2, estudiantes: 4, pendientes: 0 }),
    );
    expect(inscripcionRepo.query).toHaveBeenCalledWith(
      expect.stringContaining('AND otra.activo = true'),
      [[1, 2], 2027],
    );
  });
});
