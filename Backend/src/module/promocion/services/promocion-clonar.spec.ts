import { PromocionService } from './promocion.service';

type Fila = Record<string, unknown> & { id?: number; __clase?: string };

type AnioFila = { id: number; anio_lectivo: number; isActive: boolean };

type GradoFila = { grades: string; orden: number | null };

const gradoSeptimo: GradoFila = { grades: 'Séptimo', orden: 1 };

const crearGrupoOrigen = (grado: GradoFila = gradoSeptimo) => ({
  id: 3,
  grado: { id: 2, ...grado },
  seccion: { id: 4, seccion: 'A' },
  organizacionEscolar: { turno: { id: 7 } },
  grupoAsignaturaDocente: [],
});

const crearManagerMock = (aniosPrevios: AnioFila[]) => {
  let secuencia = 100;
  const creadas: Fila[] = [];

  const manager = {
    create: (clase: { name: string }, datos: Record<string, unknown>) => ({
      ...datos,
      __clase: clase.name,
    }),
    save: jest.fn(async (valor: Fila | Fila[]) => {
      if (Array.isArray(valor)) {
        return valor.map((fila) => ({ id: ++secuencia, ...fila }));
      }
      const fila: Fila = { id: ++secuencia, ...valor };
      creadas.push(fila);
      return fila;
    }),
    find: jest.fn(async (clase: { name: string }) => {
      if (clase.name !== 'AnioLectivo') {
        return [];
      }
      const aniosCreados = creadas.filter(
        (fila) => fila.__clase === 'AnioLectivo',
      );
      return [...aniosPrevios, ...aniosCreados];
    }),
    insert: jest.fn(async () => undefined),
    createQueryBuilder: jest.fn(),
  };

  return manager;
};

const crearServicio = (
  aniosPrevios: AnioFila[],
  anioDestino = 2027,
  origenActivo = true,
  gradoOrigen: GradoFila = gradoSeptimo,
) => {
  const manager = crearManagerMock(aniosPrevios);

  const anioRepo = {
    findOne: jest
      .fn()
      .mockResolvedValueOnce({
        id: 1,
        anio_lectivo: 2026,
        isActive: origenActivo,
      })
      .mockResolvedValueOnce(null),
  };

  const orgRepo = {
    find: jest.fn().mockResolvedValue([
      { id: 50, turno: { id: 7, modalidad: { id: 2 } } },
    ]),
  };

  const queryBuilder = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([crearGrupoOrigen(gradoOrigen)]),
  };

  const grupoRepo = {
    createQueryBuilder: jest.fn(() => queryBuilder),
  };

  const inscripcionRepo = { createQueryBuilder: jest.fn() };
  const periodoRepo = { find: jest.fn().mockResolvedValue([]) };
  const anioCorteRepo = { find: jest.fn().mockResolvedValue([]) };
  const calendarizacionRepo = { find: jest.fn().mockResolvedValue([]) };
  const dataSource = {
    transaction: jest.fn(async (callback: (m: unknown) => unknown) =>
      callback(manager),
    ),
  };

  const servicio = new PromocionService(
    anioRepo as never,
    orgRepo as never,
    grupoRepo as never,
    inscripcionRepo as never,
    periodoRepo as never,
    anioCorteRepo as never,
    calendarizacionRepo as never,
    dataSource as never,
  );

  return { servicio, manager, anioDestino };
};

describe('PromocionService.clonarEstructura · año lectivo activo', () => {
  it('desactiva el año anterior cuando el clonado es el más reciente', async () => {
    const { servicio, manager, anioDestino } = crearServicio([
      { id: 1, anio_lectivo: 2026, isActive: true },
    ]);

    await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      undefined,
    );

    expect(manager.find).toHaveBeenCalled();
    const ultimaSincronizacion = manager.save.mock.calls.at(-1)?.[0] as Fila[];

    expect(Array.isArray(ultimaSincronizacion)).toBe(true);
    expect(ultimaSincronizacion).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ anio_lectivo: 2026, isActive: false }),
        expect.objectContaining({ anio_lectivo: anioDestino, isActive: true }),
      ]),
    );
  });

  it('activa el clonado y desactiva el año vigente aunque sea más reciente', async () => {
    const { servicio, manager } = crearServicio([
      { id: 1, anio_lectivo: 2030, isActive: true },
    ]);

    await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      undefined,
    );

    const sincronizacion = manager.save.mock.calls.at(-1)?.[0] as Fila[];

    expect(sincronizacion).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ anio_lectivo: 2030, isActive: false }),
        expect.objectContaining({ anio_lectivo: 2027, isActive: true }),
      ]),
    );
  });

  it('rechaza clonar un año que ya no está activo', async () => {
    const { servicio } = crearServicio(
      [{ id: 1, anio_lectivo: 2026, isActive: false }],
      2027,
      false,
    );

    await expect(
      servicio.clonarEstructura(
        { anioOrigenId: 1, anioDestino: 2027 },
        undefined,
      ),
    ).rejects.toThrow('Solo se puede clonar la estructura del año lectivo activo.');
  });

  it('deja activo el clonado y marca user_update_id en los años actualizados', async () => {
    const { servicio, manager } = crearServicio(
      [{ id: 1, anio_lectivo: 2026, isActive: true }],
      2027,
    );

    await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      42,
    );

    const ultimaSincronizacion = manager.save.mock.calls.at(-1)?.[0] as Fila[];

    expect(ultimaSincronizacion).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          anio_lectivo: 2026,
          isActive: false,
          user_update_id: 42,
        }),
        expect.objectContaining({
          anio_lectivo: 2027,
          isActive: true,
          user_update_id: 42,
        }),
      ]),
    );
  });
});

describe('PromocionService.clonarEstructura · grupos creados', () => {
  it('copia exactamente los grupos del año origen, sin crear otros', async () => {
    const { servicio } = crearServicio([
      { id: 1, anio_lectivo: 2026, isActive: true },
    ]);

    const resultado = await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      undefined,
    );

    expect(resultado.gruposCreados.map((grupo) => grupo.label)).toEqual([
      'Séptimo A',
    ]);
  });
});

describe('PromocionService.clonarEstructura · grupos sin grado siguiente', () => {
  it('clona el grupo del último grado con su mismo grado en vez de omitirlo', async () => {
    const { servicio } = crearServicio(
      [{ id: 1, anio_lectivo: 2026, isActive: true }],
      2027,
      true,
      { grades: 'Octavo', orden: 2 },
    );

    const resultado = await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      undefined,
    );

    expect(resultado.gruposOmitidos).toHaveLength(0);
    expect(resultado.gruposCreados).toEqual([
      expect.objectContaining({ label: expect.stringContaining('Octavo A') }),
    ]);
  });

  it('clona el grupo cuyo grado no tiene orden en la secuencia', async () => {
    const { servicio } = crearServicio(
      [{ id: 1, anio_lectivo: 2026, isActive: true }],
      2027,
      true,
      { grades: 'Once', orden: null },
    );

    const resultado = await servicio.clonarEstructura(
      { anioOrigenId: 1, anioDestino: 2027 },
      undefined,
    );

    expect(resultado.gruposOmitidos).toHaveLength(0);
    expect(resultado.gruposCreados).toEqual([
      expect.objectContaining({ label: expect.stringContaining('Once A') }),
    ]);
  });
});
