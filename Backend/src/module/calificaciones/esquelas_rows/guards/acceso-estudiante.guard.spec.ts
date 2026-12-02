// Las entidades arrastran imports circulares del proyecto (grupos -> docentes ->
// modulo catalogos); en pruebas basta un stub para resolver @InjectRepository.
jest.mock(
  'src/module/auth/entities',
  () => ({ User: class User {} }),
);
jest.mock(
  'src/module/organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity',
  () => ({
    GrupoAsignaturaConEstudiantes: class GrupoAsignaturaConEstudiantes {},
  }),
);

import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { describe, expect, it, jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { User } from '../../../auth/entities';
import { UserRole } from '../../../auth/enums';
import { GrupoAsignaturaConEstudiantes } from '../../../organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity';
import { AccesoEstudianteGuard } from './acceso-estudiante.guard';

const createContext = (user: unknown, estudianteId: unknown) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ user, params: { estudianteId } }),
    }),
  }) as ExecutionContext;

const createQueryBuilder = (existe: boolean) => {
  const queryBuilder: Record<string, jest.Mock> = {};
  queryBuilder.innerJoin = jest.fn(() => queryBuilder);
  queryBuilder.leftJoin = jest.fn(() => queryBuilder);
  queryBuilder.where = jest.fn(() => queryBuilder);
  queryBuilder.andWhere = jest.fn(() => queryBuilder);
  queryBuilder.withDeleted = jest.fn(() => queryBuilder);
  queryBuilder.getExists = jest.fn(async () => existe);
  return queryBuilder;
};

const createGuard = (docenteId: number | null, existe: boolean) => {
  const queryBuilder = createQueryBuilder(existe);
  const userRepo = {
    findOne: jest.fn(async () => ({
      id: 7,
      docente: docenteId ? { id: docenteId } : null,
    })),
  };
  const grupoEstudianteRepo = {
    createQueryBuilder: jest.fn(() => queryBuilder),
  };

  const guard = new AccesoEstudianteGuard(
    userRepo as unknown as Repository<User>,
    grupoEstudianteRepo as unknown as Repository<GrupoAsignaturaConEstudiantes>,
  );

  return { guard, userRepo, grupoEstudianteRepo, queryBuilder };
};

const admin = { id: 1, activeRole: UserRole.ADMIN };
const docente = { id: 7, activeRole: UserRole.DOCENTE };

describe('AccesoEstudianteGuard', () => {
  it('permite a un administrador consultar cualquier expediente sin tocar la docencia', async () => {
    const { guard, userRepo, grupoEstudianteRepo } = createGuard(null, false);

    await expect(guard.canActivate(createContext(admin, '42'))).resolves.toBe(
      true,
    );
    expect(userRepo.findOne).not.toHaveBeenCalled();
    expect(grupoEstudianteRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('permite a un docente consultar un estudiante de sus grupos', async () => {
    const { guard, queryBuilder } = createGuard(9, true);

    await expect(
      guard.canActivate(createContext(docente, '42')),
    ).resolves.toBe(true);
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      '(docente.id = :docenteId OR docenteGuia.id = :docenteId)',
      { docenteId: 9 },
    );
    expect(queryBuilder.withDeleted).toHaveBeenCalled();
  });

  it('niega el expediente a un docente ajeno al grupo del estudiante', async () => {
    const { guard } = createGuard(9, false);

    await expect(
      guard.canActivate(createContext(docente, '42')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('niega el acceso cuando el usuario docente no tiene ficha de docente', async () => {
    const { guard, grupoEstudianteRepo } = createGuard(null, true);

    await expect(
      guard.canActivate(createContext(docente, '42')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(grupoEstudianteRepo.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('rechaza un identificador de estudiante inválido', async () => {
    const { guard } = createGuard(9, true);

    await expect(
      guard.canActivate(createContext(docente, 'abc')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('niega el acceso cuando la petición no trae usuario autenticado', async () => {
    const { guard } = createGuard(9, true);

    await expect(
      guard.canActivate(createContext(undefined, '42')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
