import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Impide que el mismo estudiante tenga dos notas para la misma asignatura y corte
 * dentro del mismo acta (esquelaHead). Sin esta llave, mover a un estudiante entre
 * grupos (A -> B -> A) o guardar dos veces la misma nota duplicaba filas y ensuciaba
 * promedios y rendimiento.
 *
 * Es un indice PARCIAL: solo aplica a filas vivas, de modo que el borrado logico
 * (deleted_at) sigue permitiendo volver a registrar la nota.
 */
export class AddUniqueIndexToEsquelaRow20261202000100 implements MigrationInterface {
    name = 'AddUniqueIndexToEsquelaRow20261202000100';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS ux_esquela_row_head_estudiante_asignatura_corte
            ON calificaciones.esquela_row ("esquelaHead_id", estudiante_id, asignatura_id, corte_id)
            WHERE deleted_at IS NULL
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query('DROP INDEX IF EXISTS calificaciones.ux_esquela_row_head_estudiante_asignatura_corte');
    }
}
