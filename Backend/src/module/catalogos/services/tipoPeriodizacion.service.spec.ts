// Las entidades arrastran imports circulares del proyecto (user -> docentes ->
// modulo catalogos); en pruebas basta un stub para resolver @InjectRepository.
jest.mock('../entities/tipoPeriodizacion.entity', () => ({
  TipoPeriodizacion: class TipoPeriodizacion {},
}));
jest.mock('../entities/periodoLectivo.entity', () => ({
  PeriodoLectivo: class PeriodoLectivo {},
}));

import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { TipoPeriodizacionService } from './tipoPeriodizacion.service';
import { TipoPeriodizacion } from '../entities/tipoPeriodizacion.entity';

const crearQueryBuilder = (resultado: {
  rawOne?: { periodos?: string; anios?: string };
  rawMany?: { tipo_id: string; periodos: string; anios: string }[];
  one?: unknown;
}) => {
  const qb: any = {
    select: jest.fn(() => qb),
    addSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    andWhere: jest.fn(() => qb),
    groupBy: jest.fn(() => qb),
    withDeleted: jest.fn(() => qb),
    getRawOne: jest.fn(async () => resultado.rawOne),
    getRawMany: jest.fn(async () => resultado.rawMany ?? []),
    getOne: jest.fn(async () => resultado.one),
  };

  return qb;
};

const crearServicio = (opciones: {
  tipo?: any;
  tipos?: any[];
  uso?: { periodos: number; anios: number };
  usoAgrupado?: { tipo_id: string; periodos: string; anios: string }[];
  existentePorNombre?: any;
} = {}) => {
  const uso = opciones.uso ?? { periodos: 0, anios: 0 };

  const tipoRepo: any = {
    find: jest.fn(async () => opciones.tipos ?? []),
    findOne: jest.fn(async () => opciones.tipo ?? null),
    create: jest.fn((datos: any) => ({ ...datos })),
    save: jest.fn(async (datos: any) => ({ id: datos.id ?? 99, ...datos })),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(() => crearQueryBuilder({ one: opciones.existentePorNombre })),
  };

  const periodoRepo: any = {
    createQueryBuilder: jest.fn(() =>
      crearQueryBuilder({
        rawOne: { periodos: String(uso.periodos), anios: String(uso.anios) },
        rawMany: opciones.usoAgrupado ?? [],
      }),
    ),
  };

  tipoRepo.manager = {
    transaction: jest.fn(async (callback: any) =>
      callback({
        getRepository: (entidad: unknown) =>
          entidad === TipoPeriodizacion ? tipoRepo : periodoRepo,
      }),
    ),
  };

  const servicio = new TipoPeriodizacionService(tipoRepo, periodoRepo);

  return { servicio, tipoRepo, periodoRepo };
};

describe('TipoPeriodizacionService', () => {
  describe('findAll', () => {
    it('agrega el uso real de cada tipo y deja en 0 los que no se usan', async () => {
      const { servicio } = crearServicio({
        tipos: [
          { id: 1, nombre: 'Trimestral' },
          { id: 2, nombre: 'Semestral' },
        ],
        usoAgrupado: [{ tipo_id: '1', periodos: '12', anios: '3' }],
      });

      const resultado = await servicio.findAll();

      expect(resultado[0]).toMatchObject({ periodos_en_uso: 12, anios_en_uso: 3 });
      expect(resultado[1]).toMatchObject({ periodos_en_uso: 0, anios_en_uso: 0 });
    });
  });

  describe('findOne', () => {
    it('devuelve 404 cuando el tipo no existe o esta en borrado logico', async () => {
      const { servicio } = crearServicio({ tipo: null });

      await expect(servicio.findOne(7)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('delete', () => {
    it('bloquea el borrado con 409 cuando el tipo esta en uso y no escribe nada', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 4, nombre: 'Trimestral', isActive: true },
        uso: { periodos: 2, anios: 1 },
      });

      const error = await servicio.delete(4, 7).catch((e) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect(error.message).toContain('Trimestral');
      expect(error.message).toContain('1 año(s) lectivo(s) ya guardado(s)');
      expect(error.message).toContain('está en uso por');
      expect(tipoRepo.save).not.toHaveBeenCalled();
      expect(tipoRepo.delete).not.toHaveBeenCalled();
    });

    it('aplica borrado logico (deleted_at + auditoria) cuando no esta en uso', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 4, nombre: 'Semestral', isActive: true },
        uso: { periodos: 0, anios: 0 },
      });

      await servicio.delete(4, 7);

      expect(tipoRepo.delete).not.toHaveBeenCalled();
      expect(tipoRepo.save).toHaveBeenCalledTimes(1);
      const guardado = tipoRepo.save.mock.calls[0][0];
      expect(guardado.id).toBe(4);
      expect(guardado.delete_at).toBeInstanceOf(Date);
      expect(guardado.delete_at_id).toBe(7);
      expect(guardado.isActive).toBe(false);
    });

    it('devuelve 404 si el tipo ya no existe', async () => {
      const { servicio } = crearServicio({ tipo: null });

      await expect(servicio.delete(120)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('create', () => {
    it('rechaza un nombre duplicado en el catalogo vigente', async () => {
      const { servicio, tipoRepo } = crearServicio({
        existentePorNombre: { id: 3, nombre: 'Trimestral', delete_at: null },
      });

      await expect(
        servicio.create({ nombre: 'Trimestral', cantidad_periodos: 3 }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tipoRepo.save).not.toHaveBeenCalled();
    });

    it('reactiva la fila con borrado logico en lugar de duplicarla', async () => {
      const { servicio, tipoRepo } = crearServicio({
        existentePorNombre: {
          id: 5,
          nombre: 'Trimestral',
          delete_at: new Date('2025-01-01'),
          delete_at_id: 3,
          isActive: false,
          cantidad_periodos: 4,
        },
      });

      await servicio.create({
        nombre: '  Trimestral   ',
        cantidad_periodos: 3,
        prefijo_abreviatura: 'T',
        user_create_id: 1,
      });

      expect(tipoRepo.save).toHaveBeenCalledTimes(1);
      const guardado = tipoRepo.save.mock.calls[0][0];
      expect(guardado.id).toBe(5);
      expect(guardado.nombre).toBe('Trimestral');
      expect(guardado.cantidad_periodos).toBe(3);
      expect(guardado.isActive).toBe(true);
      expect(guardado.delete_at).toBeNull();
      expect(guardado.delete_at_id).toBeNull();
    });

    it('normaliza el nombre y guarda el prefijo vacio como null', async () => {
      const { servicio, tipoRepo } = crearServicio();

      await servicio.create({ nombre: '  Bi   mestral ', cantidad_periodos: 2, prefijo_abreviatura: '   ' });

      const guardado = tipoRepo.save.mock.calls[0][0];
      expect(guardado.nombre).toBe('Bi mestral');
      expect(guardado.prefijo_abreviatura).toBeNull();
      expect(guardado.isActive).toBe(true);
    });

    it('rechaza cantidades de periodos invalidas', async () => {
      const { servicio } = crearServicio();

      await expect(
        servicio.create({ nombre: 'Anual', cantidad_periodos: 0 }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('update', () => {
    it('conserva el prefijo guardado cuando el payload no lo envia', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 1, nombre: 'Trimestral', prefijo_abreviatura: 'S', isActive: true },
      });

      await servicio.update(1, { nombre: 'Trimestral', user_update_id: 9 });

      const guardado = tipoRepo.save.mock.calls[0][0];
      expect(guardado.prefijo_abreviatura).toBe('S');
      expect(guardado.user_updated_id).toBe(9);
    });

    it('limpia el prefijo cuando el cliente envia cadena vacia', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 1, nombre: 'Trimestral', prefijo_abreviatura: 'S', isActive: true },
      });

      await servicio.update(1, { prefijo_abreviatura: '' });

      expect(tipoRepo.save.mock.calls[0][0].prefijo_abreviatura).toBeNull();
    });

    it('no permite renombrar a un nombre ya usado por otro tipo', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 1, nombre: 'Trimestral', isActive: true },
        existentePorNombre: { id: 2, nombre: 'Semestral', delete_at: null },
      });

      await expect(servicio.update(1, { nombre: 'Semestral' })).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(tipoRepo.save).not.toHaveBeenCalled();
    });

    it('permite desactivar un tipo sin tocar sus periodos lectivos', async () => {
      const { servicio, tipoRepo } = crearServicio({
        tipo: { id: 1, nombre: 'Trimestral', isActive: true },
      });

      await servicio.update(1, { isActive: false });

      expect(tipoRepo.save.mock.calls[0][0].isActive).toBe(false);
      expect(tipoRepo.delete).not.toHaveBeenCalled();
    });
  });
});
