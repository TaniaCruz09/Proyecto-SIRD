import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../auth/entities';
import { roleMatches, UserRole } from '../../../auth/enums';
import type { AuthenticatedUser } from '../../../auth/strategies/jwt.strategy';
import { GrupoAsignaturaConEstudiantes } from '../../../organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity';

/**
 * Autoriza el acceso a los datos académicos de un estudiante concreto
 * (`params.estudianteId`).
 *
 * Reglas:
 * - `Admin`: acceso total.
 * - `Docente`: solo los estudiantes inscritos en algún grupo donde imparte
 *   alguna asignatura o donde figura como docente guía.
 * - Cualquier otro rol autenticado: sin acceso.
 *
 * Las inscripciones eliminadas lógicamente se incluyen a propósito para que un
 * docente conserve la lectura de los expedientes de estudiantes que tuvo en
 * años lectivos anteriores.
 */
@Injectable()
export class AccesoEstudianteGuard implements CanActivate {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(GrupoAsignaturaConEstudiantes)
    private readonly grupoEstudianteRepo: Repository<GrupoAsignaturaConEstudiantes>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;

    if (!user) {
      throw new ForbiddenException('Usuario no autorizado');
    }

    const estudianteId = Number(request.params?.estudianteId);

    if (!Number.isInteger(estudianteId) || estudianteId <= 0) {
      throw new BadRequestException(
        'El identificador del estudiante no es válido',
      );
    }

    if (roleMatches(user.activeRole, UserRole.ADMIN)) {
      return true;
    }

    const docenteId = await this.obtenerDocenteId(user.id);

    if (!docenteId) {
      throw new ForbiddenException(
        'Solo un administrador o un docente puede consultar expedientes de estudiantes',
      );
    }

    const tieneAcceso = await this.grupoEstudianteRepo
      .createQueryBuilder('grupoEstudiante')
      .innerJoin('grupoEstudiante.grupoAsignaturaDocente', 'asignaturaDocente')
      .innerJoin('asignaturaDocente.grupo', 'grupo')
      .innerJoin('asignaturaDocente.docente', 'docente')
      .leftJoin('grupo.docenteGuia', 'docenteGuia')
      .innerJoin('grupoEstudiante.estudiante', 'estudiante')
      .where('estudiante.id = :estudianteId', { estudianteId })
      .andWhere('(docente.id = :docenteId OR docenteGuia.id = :docenteId)', {
        docenteId,
      })
      .withDeleted()
      .getExists();

    if (!tieneAcceso) {
      throw new ForbiddenException(
        'No tienes acceso al expediente de este estudiante',
      );
    }

    return true;
  }

  private async obtenerDocenteId(userId: number): Promise<number | null> {
    const usuario = await this.userRepo.findOne({
      where: { id: userId },
      relations: ['docente'],
    });

    const docenteId = Number(usuario?.docente?.id);

    return Number.isInteger(docenteId) && docenteId > 0 ? docenteId : null;
  }
}
