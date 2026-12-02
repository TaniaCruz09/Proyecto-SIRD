import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Garantiza que todos los grados activos tengan una secuencia académica única.
 *
 * La promoción de estudiantes calcula el grado siguiente como
 * `orden + 1`, así que un grado con `orden` nulo bloquea el traslado con el
 * mensaje "no tiene una secuencia configurada". La migración anterior
 * (20261113000100) rellenó solo las filas que existían en ese momento y no
 * dejó ningún camino que escribiera el valor, por eso los grados creados
 * después quedaron en nulo.
 */
export class BackfillGradesOrden20261203000100 implements MigrationInterface {
  name = 'BackfillGradesOrden20261203000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      alter table catalogos.grades
      add column if not exists orden int4 null
    `);

    // Asigna secuencia a los grados que no la tengan, continuando después de
    // la última posición usada y respetando el orden de creación (id).
    await queryRunner.query(`
      with base as (
        select coalesce(max(orden), 0) as ultimo
        from catalogos.grades
        where deleted_at is null
      ),
      pendientes as (
        select id, row_number() over (order by id) as posicion
        from catalogos.grades
        where deleted_at is null
          and orden is null
      )
      update catalogos.grades grades
      set orden = base.ultimo + pendientes.posicion
      from base, pendientes
      where grades.id = pendientes.id
    `);

    // Dos grados activos no pueden compartir posición en la secuencia.
    await queryRunner.query(`
      create unique index if not exists ux_grades_orden
      on catalogos.grades (orden)
      where deleted_at is null
        and orden is not null
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`drop index if exists catalogos.ux_grades_orden`);
  }
}
