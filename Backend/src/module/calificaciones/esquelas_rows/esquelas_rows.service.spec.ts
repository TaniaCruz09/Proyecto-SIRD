// Las entidades arrastran imports circulares del proyecto (students -> docentes ->
// modulo catalogos); en pruebas basta un stub para resolver @InjectRepository.
jest.mock('./esquelas_rows.entity', () => ({
  EsquelaRow: class EsquelaRow {},
}));
jest.mock('../esquela_head/entities/squela_head.entity', () => ({
  EsquelaHeadEntity: class EsquelaHeadEntity {},
}));
jest.mock('src/module/catalogos/entities/anioLectivoCalendarizacion.entity', () => ({
  AnioLectivoCalendarizacion: class AnioLectivoCalendarizacion {},
}));
jest.mock(
  'src/module/organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity',
  () => ({
    GrupoAsignaturaConEstudiantes: class GrupoAsignaturaConEstudiantes {},
  }),
);
jest.mock('./esquelas_rows.dto', () => ({
  CreateEsquelaRowDto: class CreateEsquelaRowDto {},
}));
jest.mock('./update_esquelas_rows.dto', () => ({
  UpdateCalificacioneDto: class UpdateCalificacioneDto {},
}));
jest.mock('../nota-cualitativa/nota-cualitativa.service', () => ({
  NotaCualitativaService: class NotaCualitativaService {},
}));
jest.mock('../promedios/promedios.service', () => ({
  PromediosService: class PromediosService {},
}));

import { EsquelaRowService } from './esquelas_rows.service';

interface Mocks {
  service: EsquelaRowService;
  calificacionRepo: {
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    preload: jest.Mock;
  };
  promediosService: { recalcularAsignatura: jest.Mock };
}

function crearServicio(): Mocks {
  const calificacionRepo = {
    create: jest.fn((datos: Record<string, unknown>) => ({ ...datos })),
    save: jest.fn((datos: Record<string, unknown>) =>
      Promise.resolve({ ...datos, id: datos.id ?? 99 }),
    ),
    findOne: jest.fn(() => Promise.resolve({ id: 99 })),
    preload: jest.fn(),
  };

  const esquelaHeadRepo = {};
  const anioLectivoCalendarizacionRepo = {};
  const notaCualitativaService = {
    derivar: jest.fn(() => Promise.resolve({ cualitativaId: 5, cual: { id: 5 } })),
  };
  const promediosService = { recalcularAsignatura: jest.fn(() => Promise.resolve()) };

  const service = new EsquelaRowService(
    calificacionRepo as never,
    esquelaHeadRepo as never,
    anioLectivoCalendarizacionRepo as never,
    notaCualitativaService as never,
    promediosService as never,
  );

  // Las validaciones de calendario y secuencia tienen sus propias pruebas: aquí
  // solo interesa que el alta no reutilice una PK enviada por el cliente.
  jest
    .spyOn(service as never, 'validateCorteEditableForEsquelaHead' as never)
    .mockResolvedValue(undefined as never);
  jest
    .spyOn(service as never, 'validarSecuenciaCorte' as never)
    .mockResolvedValue(undefined as never);

  return { service, calificacionRepo, promediosService };
}

describe('EsquelaRowService — la PK de una nota nunca la elige el cliente', () => {
  describe('create', () => {
    it('descarta el id del payload y deja que la base asigne la PK', async () => {
      const { service, calificacionRepo } = crearServicio();

      await service.create({
        id: 812,
        estudiante: { id: 45 },
        asignatura: { id: 3 },
        notaCuantitativa: 90,
        corte: { id: 2 },
        esquelaHead: { id: 7 },
      } as never);

      expect(calificacionRepo.create).toHaveBeenCalledTimes(1);
      const datosCreados = calificacionRepo.create.mock.calls[0][0];
      expect(datosCreados.id).toBeUndefined();
      expect(datosCreados.estudiante).toEqual({ id: 45 });
      expect(datosCreados.notaCualitativa).toEqual({ id: 5 });

      expect(calificacionRepo.save).toHaveBeenCalledTimes(1);
      expect(calificacionRepo.save.mock.calls[0][0].id).toBeUndefined();
    });

    it('crea la nota aunque el payload no traiga id', async () => {
      const { service, calificacionRepo } = crearServicio();

      const guardada = await service.create({
        estudiante: { id: 45 },
        asignatura: { id: 3 },
        notaCuantitativa: 55,
        corte: { id: 2 },
        esquelaHead: { id: 7 },
      } as never);

      expect(calificacionRepo.create.mock.calls[0][0].id).toBeUndefined();
      expect(guardada).toBeDefined();
    });
  });

  describe('update', () => {
    it('la PK de la ruta gana sobre el id que venga en el body', async () => {
      const { service, calificacionRepo } = crearServicio();

      calificacionRepo.findOne.mockResolvedValue({
        id: 30,
        corte: { id: 2 },
        esquelaHead: { id: 7 },
        asignatura: { id: 3 },
        estudiante: { id: 45 },
      });
      calificacionRepo.preload.mockImplementation((datos: Record<string, unknown>) =>
        Promise.resolve({ ...datos, id: 30 }),
      );

      await service.update(30, {
        id: 999,
        notaCuantitativa: 80,
      } as never);

      expect(calificacionRepo.preload).toHaveBeenCalledTimes(1);
      expect(calificacionRepo.preload.mock.calls[0][0].id).toBe(30);
    });
  });
});
