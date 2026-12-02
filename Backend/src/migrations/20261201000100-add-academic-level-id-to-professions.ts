import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAcademicLevelIdToProfessions20261201000100
  implements MigrationInterface
{
  name = 'AddAcademicLevelIdToProfessions20261201000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      alter table catalogos.professions
      add column if not exists academic_level_id integer null
    `);

    // La tabla del catálogo se llama catalogos."academicLevel" (camelCase entre comillas).
    await queryRunner.query(`
      do $$
      begin
        if not exists (
          select 1
          from information_schema.table_constraints tc
          join information_schema.key_column_usage kcu
            on kcu.constraint_name = tc.constraint_name
           and kcu.constraint_schema = tc.constraint_schema
          where tc.constraint_schema = 'catalogos'
            and tc.table_name = 'professions'
            and tc.constraint_type = 'FOREIGN KEY'
            and kcu.column_name = 'academic_level_id'
        ) then
          alter table catalogos.professions
          add constraint fk_professions_academic_level
          foreign key (academic_level_id)
          references catalogos."academicLevel"(id)
          on delete set null;
        end if;
      end $$;
    `);

    await queryRunner.query(`
      create index if not exists idx_professions_academic_level_id
      on catalogos.professions(academic_level_id)
    `);
  }


  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'drop index if exists catalogos.idx_professions_academic_level_id',
    );
    await queryRunner.query(`
      alter table catalogos.professions
      drop constraint if exists fk_professions_academic_level
    `);
    await queryRunner.query(`
      alter table catalogos.professions
      drop column if exists academic_level_id
    `);
  }
}
