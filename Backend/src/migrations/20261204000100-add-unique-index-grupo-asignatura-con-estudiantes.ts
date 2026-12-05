import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Un estudiante no puede tener dos inscripciones vigentes en la misma materia
 * del mismo grupo (grupo_asignatura_docente). La promoción valida antes de
 * insertar, pero dos administradores aplicando a la vez podían duplicar filas;
 * este índice lo impide en la base de datos.
 *
 * Es parcial (`deleted_at IS NULL`) para que el borrado lógico libere la fila y
 * una inscripción borrada pueda volver a crearse o reactivarse.
 */
export class AddUniqueIndexGrupoAsignaturaConEstudiantes20261204000100
  implements MigrationInterface
{
  name = 'AddUniqueIndexGrupoAsignaturaConEstudiantes20261204000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Los datos previos pudieron quedar duplicados por la validación "leer y
    // luego insertar". Se detiene con un mensaje claro antes de fallar con el
    // error críptico del índice.
    await queryRunner.query(`
      do $$
      declare duplicados int;
      begin
        select count(*) into duplicados
        from (
          select 1
          from organizacion_escolar.grupo_asignatura_con_estudiantes
          where deleted_at is null
          group by "grupoAsignaturaDocenteId", "estudianteId"
          having count(*) > 1
        ) filas;

        if duplicados > 0 then
          raise exception
            'No se puede crear el índice único: existen % pares (grupoAsignaturaDocente, estudiante) duplicados. Desactiva o elimina los duplicados antes de ejecutar la migración.',
            duplicados;
        end if;
      end $$;
    `);

    await queryRunner.query(`
      create unique index if not exists uq_gace_gad_estudiante_activo
      on organizacion_escolar.grupo_asignatura_con_estudiantes
        ("grupoAsignaturaDocenteId", "estudianteId")
      where deleted_at is null
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `drop index if exists organizacion_escolar.uq_gace_gad_estudiante_activo`,
    );
  }
}
