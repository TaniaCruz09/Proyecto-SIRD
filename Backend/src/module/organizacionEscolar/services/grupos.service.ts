import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Grupos } from '../entities/grupos.entity';
import { In, Repository } from 'typeorm';
import { CreateGrupoDto } from '../../organizacionEscolar/dtos/grupos.dto';
import { UpdateGrupoDto } from '../../organizacionEscolar/dtos/Update-grupo.dto';
import { GrupoAsignaturaDocente } from '../entities/GrupoAsignaturaDocente.entity';
import { GrupoAsignaturaConEstudiantes } from '../entities/grupo-asignatura-con-estudiantes.entity';
import { EsquelaHeadEntity } from 'src/module/calificaciones/esquela_head/entities/squela_head.entity';
import { EsquelaRow } from 'src/module/calificaciones/esquelas_rows/esquelas_rows.entity';
import {
    asegurarAnioActivoDeOrganizacion,
    asegurarAnioActivoDelGrupo,
} from 'src/common/anio-lectivo/anio-lectivo-activo';

@Injectable()
export class GruposService {
    constructor(
        @InjectRepository(Grupos)
        private grupoRepository: Repository<Grupos>
    ) { }

    /**
     * Un grupo se identifica por grado + sección dentro de una organización:
     * esa combinación no puede repetirse. El docente guía sí puede repetirse.
     */
    private async assertGrupoUnico(
        organizacionId: number,
        gradoId: number,
        seccionId: number,
        grupoIdExcluido?: number,
    ): Promise<void> {
        if (
            !Number.isFinite(organizacionId) ||
            !Number.isFinite(gradoId) ||
            !Number.isFinite(seccionId)
        ) {
            return;
        }

        const query = this.grupoRepository
            .createQueryBuilder('grupo')
            .leftJoin('grupo.organizacionEscolar', 'org')
            .leftJoin('grupo.grado', 'grado')
            .leftJoin('grupo.seccion', 'seccion')
            .where('org.id = :organizacionId', { organizacionId })
            .andWhere('grado.id = :gradoId', { gradoId })
            .andWhere('seccion.id = :seccionId', { seccionId });

        if (grupoIdExcluido) {
            query.andWhere('grupo.id != :grupoIdExcluido', { grupoIdExcluido });
        }

        const existente = await query.getOne();

        if (existente) {
            throw new BadRequestException(
                'Ya existe un grupo con ese grado y sección en esta organización escolar',
            );
        }
    }

    async createGrupo(createGrupoDto: CreateGrupoDto): Promise<Grupos> {
        await asegurarAnioActivoDeOrganizacion(
            this.grupoRepository,
            createGrupoDto.organizacionEscolar.id,
        );

        await this.assertGrupoUnico(
            Number(createGrupoDto.organizacionEscolar.id),
            Number(createGrupoDto.grado?.id),
            Number(createGrupoDto.seccion?.id),
        );

        const nuevoGrupo = this.grupoRepository.create(createGrupoDto);
        return await this.grupoRepository.save(nuevoGrupo)
    }

    async getGrupo(): Promise<Grupos[]> {
        const grupos = await this.grupoRepository
            .createQueryBuilder("grupo")
            .leftJoinAndSelect("grupo.organizacionEscolar", "organizacionEscolar")
            .leftJoinAndSelect("organizacionEscolar.anio_lectivo", "anio_lectivo")
            .leftJoinAndSelect("organizacionEscolar.turno", "turnoOrganizacion")
            .leftJoinAndSelect("turnoOrganizacion.modalidad", "modalidad")
            .leftJoinAndSelect("grupo.grado", "grado")
            .leftJoinAndSelect("grupo.seccion", "seccion")
            // .leftJoinAndSelect("grupo.docenteGuia", "docenteGuia")
            .leftJoinAndSelect("grupo.esquelaHead", "esquelaHead")
            .leftJoinAndSelect("grupo.docenteGuia", "docenteGuia", undefined, { withDeleted: true })
            .getMany();

        return grupos;
    }

    async getGrupoById(id: number): Promise<Grupos> {
        const grupo = await this.grupoRepository
            .createQueryBuilder("grupo")
            .leftJoinAndSelect("grupo.organizacionEscolar", "organizacionEscolar")
            .leftJoinAndSelect("organizacionEscolar.anio_lectivo", "anio_lectivo")
            .leftJoinAndSelect("organizacionEscolar.turno", "turnoOrganizacion")
            .leftJoinAndSelect("turnoOrganizacion.modalidad", "modalidad")
            .leftJoinAndSelect("grupo.grado", "grado")
            .leftJoinAndSelect("grupo.seccion", "seccion")
            .leftJoinAndSelect("grupo.docenteGuia", "docenteGuia")
            .leftJoinAndSelect("grupo.grupoAsignaturaDocente", "grupoAsignaturaDocente")
            .leftJoinAndSelect("grupoAsignaturaDocente.asignatura", "asignatura")
            .leftJoinAndSelect("asignatura.calificacion", "calificacion")
            .leftJoinAndSelect("calificacion.corte", "corte")
            .leftJoinAndSelect("grupoAsignaturaDocente.docente", "docente")
            .leftJoinAndSelect("grupoAsignaturaDocente.gruposConEstudiantes", "gruposConEstudiantes")
            .leftJoinAndSelect("gruposConEstudiantes.estudiante", "estudiante")
            .leftJoinAndSelect("estudiante.gender", "gender")
            .where("grupo.id = :id", { id })
            .getOne();

        return grupo;
    }

    async getStudentByGrupoId(id: number): Promise<Grupos[]> {
        const estudiantes = await this.grupoRepository
            .createQueryBuilder("grupo")
            .getMany()
        return estudiantes
    }

    async getGruposPorAnioYGrado(anioId: number, gradoId: number) {
        const grupos = await this.grupoRepository
            .createQueryBuilder('grupo')
            .leftJoinAndSelect('grupo.organizacionEscolar', 'org')
            .leftJoinAndSelect('org.anio_lectivo', 'anio')
            .leftJoinAndSelect('org.turno', 'turnoOrganizacion')
            .leftJoinAndSelect('turnoOrganizacion.modalidad', 'modalidad')
            .leftJoinAndSelect('grupo.grado', 'grado')
            .leftJoinAndSelect('grupo.seccion', 'seccion')
            .where('anio.id = :anioId', { anioId })
            .andWhere('grado.id = :gradoId', { gradoId }) // <-- filtro por grado
            .getMany();

        return grupos;
    }

    async deleteGrupos(id: number): Promise<Grupos> {
        await asegurarAnioActivoDelGrupo(this.grupoRepository, id);

        const grupos = await this.grupoRepository.findOne({
            where: { id: id }
        });

        if (!grupos) {
            throw new NotFoundException(`Grupo con ID ${id} no encontrado`);
        }

        await this.grupoRepository.manager.transaction(async (manager) => {
            const esquelaHeads = await manager.getRepository(EsquelaHeadEntity).find({
                select: ['id'],
                where: { grupo_asignatura: { id } },
            });

            const esquelaHeadIds = esquelaHeads.map((item) => item.id);

            if (esquelaHeadIds.length > 0) {
                await manager.getRepository(EsquelaRow).delete({
                    esquelaHead: { id: In(esquelaHeadIds) },
                });
            }

            await manager.getRepository(EsquelaHeadEntity).delete({
                grupo_asignatura: { id },
            });

            await manager
                .createQueryBuilder()
                .delete()
                .from(GrupoAsignaturaConEstudiantes)
                .where(`"grupoAsignaturaDocenteId" IN (
                    SELECT gad.id
                    FROM "organizacion_escolar"."grupo_asignatura_docente" gad
                    WHERE gad."grupo_id" = :grupoId
                )`, { grupoId: id })
                .execute();

            await manager
                .getRepository(GrupoAsignaturaDocente)
                .delete({ grupo: { id } });

            await manager
                .getRepository(Grupos)
                .remove(grupos);
        });

        return grupos;
    }

    async updateGrupos(id: number, payload: UpdateGrupoDto, userId?: number): Promise<Grupos> {
        await asegurarAnioActivoDelGrupo(this.grupoRepository, id);

        const grupoActual = await this.grupoRepository.findOne({
            where: { id },
            relations: ['organizacionEscolar', 'grado', 'seccion'],
        });
        if (!grupoActual) {
            throw new NotFoundException(`Grupos con ID ${id} no encontrado`);
        }

        await this.assertGrupoUnico(
            Number(grupoActual.organizacionEscolar?.id),
            Number(payload.grado?.id ?? grupoActual.grado?.id),
            Number(payload.seccion?.id ?? grupoActual.seccion?.id),
            id,
        );

        const grupos = await this.grupoRepository.preload({ id, ...payload });
        if (!grupos) throw new NotFoundException(`Grupos con ID ${id} no encontrado`);

        grupos.update_at = new Date();
        if (userId) grupos.user_update_id = userId;

        return await this.grupoRepository.save(grupos);
    }
}
