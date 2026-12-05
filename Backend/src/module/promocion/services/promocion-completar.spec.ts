import { PromocionService } from './promocion.service';

type Fila = Record<string, unknown> & { id?: number };

const crearCadena = (resultados: { getMany?: unknown[] }) => {
  const qb: Record<string, unknown> = {};

  for (const metodo of [
    'innerJoin',
    'innerJoinAndSelect',
    'leftJoinAndSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
  ]) {
    qb[metodo] = jest.fn(() => qb);
  }

  qb.getMany = jest.fn(async () => resultados.getMany ?? []);
  return qb;
};

const grupoPrevio = (
  id: number,
  grado: { id: number; grades: string; orden: number },
  seccionId = 4,
  turnoId = 7,
) => ({
  id,
  grado,
  seccion: { id: seccionId, seccion: 'A' },
  organizacionEscolar: { turno: { id: turnoId } },
  grupoAsignaturaDocente: [{ id: 100 + id, asignatura: { id: 1 } }],
});

const grupoActual = (
  gradoId: number,
  seccionId = 4,
  organizacionId = 50,
) => ({
  grado: { id: gradoId },
  seccion: { id: seccionId },
  organizacionEscolar: { id: organizacionId },
});

const crearServicio = (opciones: {
  anioActivo?: boolean;
  anioAnterior?: { id: number; anio_lectivo: number } | null;
  gruposPrevios?: unknown[];
  gruposActuales?: unknown[];
}) => {
  let secuencia = 500;
  const creados: Fila[] = [];

  const manager = {
    create: jest.fn((_: unknown, datos: Record<string, unknown>) => ({
      ...datos,
    })),
    save: jest.fn(async (valor: Fila | Fila[]) => {
      if (Array.isArray(valor)) {
        return valor.map((fila) => ({ id: ++secuencia, ...fila }));
      }

      const fila: Fila = { id: ++secuencia, ...valor };
      creados.push(fila);
      return fila;
    }),
  };

  const anterior =
    opciones.anioAnterior === undefined
      ? { id: 1, anio_lectivo: 2026 }
      : opciones.anioAnterior;

  const anioRepo = {
    findOne: jest
      .fn()
      .mockResolvedValueOnce({
        id: 5,
        anio_lectivo: 2027,
        isActive: opciones.anioActivo ?? true,
      })
      .mockResolvedValueOnce(anterior),
  };

  const orgRepo = {
    find: jest.fn(async () => [
      { id: 50, turno: { id: 7, modalidad: { id: 2 } } },
    ]),
  };

  const grupoQbPrevio = crearCadena({
    getMany: opciones.gruposPrevios ?? [],
  });
  const grupoQbActual = crearCadena({
    getMany: opciones.gruposActuales ?? [],
  });

  let llamadaGrupo = 0;
  const grupoRepo = {
    createQueryBuilder: jest.fn(() => {
      llamadaGrupo += 1;
      return llamadaGrupo === 1 ? grupoQbPrevio : grupoQbActual;
    }),
  };

  const dataSource = {
    transaction: jest.fn(async (callback: (m: unknown) => unknown) =>
      callback(manager),
    ),
  };

  const servicio = new PromocionService(
    anioRepo as never,
    orgRepo as never,
    grupoRepo as never,
    { createQueryBuilder: jest.fn() } as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    { find: jest.fn() } as never,
    dataSource as never,
  );

  return { servicio, manager, creados };
};

describe('PromocionService.completarGruposDelAnio', () => {
  it('crea los grupos que faltan y omite los que ya existen', async () => {
    const { servicio, creados } = crearServicio({
      gruposPrevios: [
        grupoPrevio(1, { id: 2, grades: 'Séptimo', orden: 1 }),
        grupoPrevio(2, { id: 3, grades: 'Octavo', orden: 2 }),
      ],
      // Octavo A ya existe en el año activo.
      gruposActuales: [grupoActual(3)],
    });

    const resultado = await servicio.completarGruposDelAnio(5, 42);

    expect(resultado.gruposCreados.map((grupo) => grupo.label)).toEqual([
      'Séptimo A',
    ]);
    expect(resultado.gruposYaExistentes).toBe(1);
    expect(resultado.gruposOmitidos).toEqual([]);
    expect(creados).toHaveLength(1);
  });

  it('es idempotente cuando todos los grupos ya existen', async () => {
    const { servicio, manager } = crearServicio({
      gruposPrevios: [
        grupoPrevio(1, { id: 2, grades: 'Séptimo', orden: 1 }),
      ],
      gruposActuales: [grupoActual(2), grupoActual(3)],
    });

    const resultado = await servicio.completarGruposDelAnio(5, 42);

    expect(resultado.gruposCreados).toEqual([]);
    expect(resultado.gruposYaExistentes).toBe(1);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rechaza un año que no está activo', async () => {
    const { servicio } = crearServicio({ anioActivo: false });

    await expect(servicio.completarGruposDelAnio(5, 42)).rejects.toThrow(
      'Solo se pueden completar los grupos del año lectivo activo',
    );
  });

  it('rechaza cuando no hay un año anterior del cual copiar', async () => {
    const { servicio } = crearServicio({ anioAnterior: null });

    await expect(servicio.completarGruposDelAnio(5, 42)).rejects.toThrow(
      'No hay un año lectivo anterior',
    );
  });
});
