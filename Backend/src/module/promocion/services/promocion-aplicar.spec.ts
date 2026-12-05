import { PromocionService } from './promocion.service';

type GrupoDestinoFila = {
  id: number;
  organizacionEscolar?: { anio_lectivo: { id: number } };
  grupoAsignaturaDocente: { id: number; asignatura?: { id: number } }[];
};

const grupoDestino = (id = 10): GrupoDestinoFila => ({
  id,
  organizacionEscolar: { anio_lectivo: { id: 2 } },
  grupoAsignaturaDocente: [
    { id: 100, asignatura: { id: 1 } },
    { id: 101, asignatura: { id: 2 } },
  ],
});

type MetodoCadena =
  | 'innerJoin'
  | 'innerJoinAndSelect'
  | 'leftJoinAndSelect'
  | 'where'
  | 'andWhere'
  | 'orderBy'
  | 'addOrderBy'
  | 'select'
  | 'distinct'
  | 'update'
  | 'set'
  | 'whereInIds';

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
    'update',
  ] as MetodoCadena[]) {
    qb[metodo] = jest.fn(() => qb);
  }

  qb.set = jest.fn((valor: unknown) => {
    qb.__set = valor;
    return qb;
  });
  qb.whereInIds = jest.fn((ids: unknown) => {
    qb.__ids = ids;
    return qb;
  });
  qb.execute = jest.fn(async () => ({}));
  qb.getMany = jest.fn(async () => resultados.getMany ?? []);
  qb.getOne = jest.fn(async () => resultados.getOne ?? null);
  qb.getRawMany = jest.fn(async () => resultados.getRawMany ?? []);

  return qb;
};

const crearServicio = (
  opciones: {
    anioActivo?: boolean;
    idsOrigen?: number[];
    estudiantes?: { id: number; name: string; lastName: string }[];
    gruposDestino?: GrupoDestinoFila[];
    otroGrupo?: unknown;
    getMany?: unknown[][];
  } = {},
) => {
  const idsOrigen = opciones.idsOrigen ?? [5];
  const estudiantes = opciones.estudiantes ?? [
    { id: 5, name: 'Ana', lastName: 'López' },
  ];
  const grupos = opciones.gruposDestino ?? [grupoDestino()];
  const colaGetMany = [...(opciones.getMany ?? [[]])];
  const actualizaciones: { set: unknown; ids: unknown }[] = [];

  const managerQb = crearCadena({});
  managerQb.getMany = jest.fn(async () => colaGetMany.shift() ?? []);
  managerQb.getOne = jest.fn(async () => opciones.otroGrupo ?? null);
  managerQb.execute = jest.fn(async () => {
    actualizaciones.push({
      set: managerQb.__set,
      ids: managerQb.__ids,
    });
    return {};
  });

  const manager = {
    createQueryBuilder: jest.fn(() => managerQb),
    create: jest.fn((_: unknown, datos: unknown) => ({ ...(datos as object) })),
    save: jest.fn(async (valor: unknown | unknown[]) =>
      Array.isArray(valor)
        ? valor.map((fila, indice) => ({ id: 900 + indice, ...fila }))
        : valor,
    ),
  };

  const anioRepo = {
    findOne: jest.fn(async () => ({
      id: 2,
      anio_lectivo: 2027,
      isActive: opciones.anioActivo ?? true,
    })),
  };
  const orgRepo = { find: jest.fn() };
  const grupoRepo = {
    findOne: jest.fn(async () => ({ id: 1 })),
    createQueryBuilder: jest.fn(() => crearCadena({ getMany: grupos })),
  };
  const inscripcionRepo = {
    createQueryBuilder: jest.fn(() =>
      crearCadena({
        getRawMany: idsOrigen.map((estudianteId) => ({ estudianteId })),
      }),
    ),
  };

  const dataSource = {
    getRepository: jest.fn(() => ({
      find: jest.fn(async () => estudiantes),
    })),
    transaction: jest.fn(async (callback: (m: unknown) => unknown) =>
      callback(manager),
    ),
  };

  const servicio = new PromocionService(
    anioRepo as never,
    orgRepo as never,
    grupoRepo as never,
    inscripcionRepo as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    dataSource as never,
  );

  return { servicio, manager, managerQb, actualizaciones };
};

const dto = (
  decisiones: { estudianteId: number; destinoGrupoId: number | null }[],
) => ({
  grupoOrigenId: 1,
  anioDestinoId: 2,
  decisiones,
});

describe('PromocionService.aplicarPromocion', () => {
  it('rechaza un año lectivo destino que no está activo', async () => {
    const { servicio } = crearServicio({ anioActivo: false });

    await expect(
      servicio.aplicarPromocion(
        dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
        42,
      ),
    ).rejects.toThrow('no está activo');
  });

  it('rechaza estudiantes que no pertenecen al grupo de origen', async () => {
    const { servicio } = crearServicio({ idsOrigen: [99] });

    await expect(
      servicio.aplicarPromocion(
        dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
        42,
      ),
    ).rejects.toThrow('no pertenecen al grupo de origen');
  });

  it('rechaza decisiones con estudiantes repetidos', async () => {
    const { servicio } = crearServicio();

    await expect(
      servicio.aplicarPromocion(
        dto([
          { estudianteId: 5, destinoGrupoId: 10 },
          { estudianteId: 5, destinoGrupoId: 10 },
        ]),
        42,
      ),
    ).rejects.toThrow('estudiantes repetidos');
  });

  it('promueve creando una inscripción por materia', async () => {
    const { servicio, manager } = crearServicio({ getMany: [[]] });

    const resultado = await servicio.aplicarPromocion(
      dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
      42,
    );

    expect(resultado.estudiantesPromovidos).toBe(1);
    expect(resultado.inscripcionesCreadas).toBe(2);
    expect(resultado.estudiantesSinDestino).toBe(0);
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect((manager.save.mock.calls[0][0] as unknown[]).length).toBe(2);
  });

  it('marca como inactivo al estudiante que no continúa', async () => {
    const { servicio, actualizaciones } = crearServicio({
      getMany: [[{ id: 77 }]],
    });

    const resultado = await servicio.aplicarPromocion(
      dto([{ estudianteId: 5, destinoGrupoId: null }]),
      42,
    );

    expect(resultado.estudiantesSinDestino).toBe(1);
    expect(actualizaciones).toEqual([
      { set: { activo: false, user_update_id: 42 }, ids: [77] },
    ]);
  });

  it('reactiva las materias inactivas del grupo destino sin duplicarlas', async () => {
    const { servicio, manager, actualizaciones } = crearServicio({
      getMany: [
        [
          {
            id: 55,
            activo: false,
            grupoAsignaturaDocente: { id: 100 },
          },
          {
            id: 56,
            activo: false,
            grupoAsignaturaDocente: { id: 101 },
          },
        ],
      ],
    });

    const resultado = await servicio.aplicarPromocion(
      dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
      42,
    );

    expect(resultado.estudiantesPromovidos).toBe(1);
    expect(resultado.inscripcionesCreadas).toBe(2);
    expect(manager.save).not.toHaveBeenCalled();
    expect(actualizaciones).toEqual([
      { set: { activo: true, user_update_id: 42 }, ids: [55, 56] },
    ]);
  });

  it('omite al estudiante que ya está activo en el grupo destino', async () => {
    const { servicio, manager } = crearServicio({
      getMany: [
        [
          {
            id: 55,
            activo: true,
            grupoAsignaturaDocente: { id: 100 },
          },
          {
            id: 56,
            activo: true,
            grupoAsignaturaDocente: { id: 101 },
          },
        ],
      ],
    });

    const resultado = await servicio.aplicarPromocion(
      dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
      42,
    );

    expect(resultado.estudiantesPromovidos).toBe(0);
    expect(resultado.detalle[0].omitido).toContain('Ya estaba inscrito');
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rechaza si el estudiante ya está inscrito en otro grupo del año destino', async () => {
    const { servicio } = crearServicio({ otroGrupo: { id: 999 } });

    await expect(
      servicio.aplicarPromocion(
        dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
        42,
      ),
    ).rejects.toThrow('ya está inscrito en otro grupo');
  });

  it('procesa un lote parcial sin tocar a los estudiantes omitidos', async () => {
    const { servicio } = crearServicio({
      idsOrigen: [5, 6],
      estudiantes: [
        { id: 5, name: 'Ana', lastName: 'López' },
        { id: 6, name: 'Luis', lastName: 'Pérez' },
      ],
      getMany: [[]],
    });

    const resultado = await servicio.aplicarPromocion(
      dto([{ estudianteId: 5, destinoGrupoId: 10 }]),
      42,
    );

    expect(resultado.estudiantesPromovidos).toBe(1);
    expect(resultado.detalle).toHaveLength(1);
    expect(resultado.detalle[0].estudianteId).toBe(5);
  });

  it('combina en el mismo lote a un promovido y a uno que no continúa', async () => {
    const { servicio } = crearServicio({
      idsOrigen: [5, 6],
      estudiantes: [
        { id: 5, name: 'Ana', lastName: 'López' },
        { id: 6, name: 'Luis', lastName: 'Pérez' },
      ],
      getMany: [[], [{ id: 88 }]],
    });

    const resultado = await servicio.aplicarPromocion(
      dto([
        { estudianteId: 5, destinoGrupoId: 10 },
        { estudianteId: 6, destinoGrupoId: null },
      ]),
      42,
    );

    expect(resultado.estudiantesPromovidos).toBe(1);
    expect(resultado.estudiantesSinDestino).toBe(1);
    expect(resultado.inscripcionesCreadas).toBe(2);
  });
});
