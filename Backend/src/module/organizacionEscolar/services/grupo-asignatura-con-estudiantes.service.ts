import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
    asegurarAnioActivo,
    asegurarAnioActivoDelGrupo,
} from 'src/common/anio-lectivo/anio-lectivo-activo';
import { Repository } from 'typeorm';
import { Grupos } from '../entities/grupos.entity';
import { GrupoAsignaturaConEstudiantes } from '../entities/grupo-asignatura-con-estudiantes.entity';
import { ActualizarEstadoEstudianteGrupoDto, AsignarEstudianteAGrupoDto } from '../dtos/grupos-asignatura-con-estudiantes.dto';
import { GrupoAsignaturaDocente } from '../entities/GrupoAsignaturaDocente.entity';
import { EsquelaHeadEntity } from '../../calificaciones/esquela_head/entities/squela_head.entity';
import { EsquelaRow } from '../../calificaciones/esquelas_rows/esquelas_rows.entity';

@Injectable()
export class GrupoAsignaturaConEstudiantesService {
    constructor(
        @InjectRepository(GrupoAsignaturaConEstudiantes)
        private grupoConEstudianteRepo: Repository<GrupoAsignaturaConEstudiantes>,

        @InjectRepository(Grupos)
        private grupoRepo: Repository<Grupos>,

        @InjectRepository(GrupoAsignaturaDocente)
        private grupoAsignaturaDocenteRepo: Repository<GrupoAsignaturaDocente>,

        @InjectRepository(EsquelaHeadEntity)
        private esquelaHeadRepo: Repository<EsquelaHeadEntity>,

        @InjectRepository(EsquelaRow)
        private esquelaRowRepo: Repository<EsquelaRow>,
    ) { }

    private async obtenerRelacionesActivasPorGrupoYEstudiante(idEstudiante: number, idGrupo: number) {
        const relaciones = await this.grupoConEstudianteRepo
            .createQueryBuilder('gce')
            .innerJoin('gce.estudiante', 'estudiante')
            .innerJoin('gce.grupoAsignaturaDocente', 'gad')
            .innerJoin('gad.grupo', 'grupo')
            .where('estudiante.id = :idEstudiante', { idEstudiante })
            .andWhere('gce.deleted_at IS NULL')
            .andWhere('grupo.id = :idGrupo', { idGrupo })
            .select(['gce.id'])
            .getMany();

        if (relaciones.length === 0) {
            throw new NotFoundException('El estudiante no tiene asignaturas en este grupo');
        }

        return relaciones;
    }

    async saveEstudianteAGrupo(dto: AsignarEstudianteAGrupoDto): Promise<GrupoAsignaturaConEstudiantes> {
        // 1️⃣ Buscar GrupoAsignaturaDocente con su grupo y año escolar
        const gca = await this.grupoAsignaturaDocenteRepo
            .createQueryBuilder('gca')
            .leftJoinAndSelect('gca.grupo', 'grupo')
            .leftJoinAndSelect('grupo.organizacionEscolar', 'org')
            .leftJoinAndSelect('org.anio_lectivo', 'anio')
            .where('gca.id = :id', { id: dto.grupoAsignaturaDocente.id })
            .getOne();

        if (!gca) {
            throw new NotFoundException('El grupo-asignatura-docente no existe');
        }

        asegurarAnioActivo(gca.grupo.organizacionEscolar.anio_lectivo);

        const anioId = gca.grupo.organizacionEscolar.anio_lectivo.id;

        // 2️⃣ Verificar si el estudiante ya está en otro grupo del mismo año (pero permitir dentro del mismo grupo)
        const existe = await this.grupoConEstudianteRepo
            .createQueryBuilder('gce')
            .innerJoin('gce.grupoAsignaturaDocente', 'gca')
            .innerJoin('gca.grupo', 'grupo')
            .innerJoin('grupo.organizacionEscolar', 'org')
            .innerJoin('org.anio_lectivo', 'anio')
            .where('gce.estudiante = :estudianteId', { estudianteId: dto.estudiante.id })
            .andWhere('gce.deleted_at IS NULL')
            .andWhere('anio.id = :anioId', { anioId })
            .andWhere('grupo.id != :grupoId', { grupoId: gca.grupo.id }) // ❌ no permitir en OTRO grupo del mismo año
            .getOne();

        if (existe) {
            throw new Error('El estudiante ya está asignado a otro grupo en este año escolar');
        }

        // 2️⃣ Verificar si el estudiante ya está asignado a ESTE grupo-asignatura-docente
        const yaAsignado = await this.grupoConEstudianteRepo
            .createQueryBuilder('gce')
            .where('gce.estudiante = :estudianteId', { estudianteId: dto.estudiante.id })
            .andWhere('gce.deleted_at IS NULL')
            .andWhere('gce.grupoAsignaturaDocente = :gadId', { gadId: dto.grupoAsignaturaDocente.id })
            .getOne();

        if (yaAsignado) {
            throw new Error('El estudiante ya está asignado a esta asignatura en este grupo');
        }

        // 3️⃣ Crear y guardar la relación
        const asignacion = this.grupoConEstudianteRepo.create({
            ...dto,
            activo: dto.activo ?? true,
        });
        return await this.grupoConEstudianteRepo.save(asignacion);
    }

    async getAllGruposAsignaturasConEstudiantes(): Promise<GrupoAsignaturaConEstudiantes[]> {
        const gruposConEstudiantes = await this.grupoConEstudianteRepo
            .createQueryBuilder('gce')
            .leftJoinAndSelect('gce.grupoAsignaturaDocente', 'gca')
            .leftJoinAndSelect('gca.asignatura', 'asignatura')
            .leftJoinAndSelect('gca.docente', 'docente')
            .leftJoinAndSelect('gca.grupo', 'grupo')
            .leftJoinAndSelect('grupo.organizacionEscolar', 'organizacionEscolar')
            .leftJoinAndSelect('organizacionEscolar.anio_lectivo', 'anio_lectivo')
            .leftJoinAndSelect('organizacionEscolar.turno', 'turnoOrganizacion')
            .leftJoinAndSelect('turnoOrganizacion.modalidad', 'modalidad')
            .leftJoinAndSelect('grupo.grado', 'grado')
            .leftJoinAndSelect('grupo.seccion', 'seccion')
            .leftJoinAndSelect('grupo.docenteGuia', 'docenteGuia')
            .leftJoinAndSelect('gce.estudiante', 'estudiante')
            .where('gce.deleted_at IS NULL')
            .getMany();

        return gruposConEstudiantes;
    }

    async obtenerEstudiantesAsignados(grupoId: number) {
        const data = await this.grupoConEstudianteRepo
            .createQueryBuilder('gce')
            .leftJoinAndSelect('gce.grupoAsignaturaDocente', 'gca')
            .leftJoinAndSelect('gca.asignatura', 'asignatura')
            .leftJoinAndSelect('gca.docente', 'docente')
            .leftJoinAndSelect('gca.grupo', 'grupo')
            .leftJoinAndSelect('grupo.organizacionEscolar', 'organizacionEscolar')
            .leftJoinAndSelect('organizacionEscolar.anio_lectivo', 'anio_lectivo')
            .leftJoinAndSelect('organizacionEscolar.turno', 'turnoOrganizacion')
            .leftJoinAndSelect('turnoOrganizacion.modalidad', 'modalidad')
            .leftJoinAndSelect('grupo.grado', 'grado')
            .leftJoinAndSelect('grupo.seccion', 'seccion')
            .leftJoinAndSelect('grupo.docenteGuia', 'docenteGuia')
            .leftJoinAndSelect('gce.estudiante', 'estudiante')
            .leftJoinAndSelect('estudiante.gender', 'gender')
            .where('gce.deleted_at IS NULL')
            .andWhere("grupo.id = :grupoId", { grupoId })
            .getMany();

        // return data.map(item => ({
        //     asignatura: item.grupoAsignaturaDocente.asignatura,
        //     estudiante: item.estudiante,
        // }))

        return data;
    }

    async moverEstudianteDeGrupo(
        estudianteId: number,
        grupoOrigenId: number,
        grupoDestinoId: number,
    ) {
            if (grupoOrigenId === grupoDestinoId) {
                throw new Error('El grupo destino debe ser diferente al grupo origen');
            }

            await asegurarAnioActivoDelGrupo(this.grupoRepo, grupoOrigenId);
            await asegurarAnioActivoDelGrupo(this.grupoRepo, grupoDestinoId);

            // 1. Validar que el grupo origen exista
            const grupoOrigen = await this.grupoRepo.findOne({ where: { id: grupoOrigenId } });
            if (!grupoOrigen) {
                throw new NotFoundException('El grupo de origen no existe');
            }

            // 2. Validar que el grupo destino exista
            const grupoDestino = await this.grupoRepo.findOne({ where: { id: grupoDestinoId } });
            if (!grupoDestino) {
                throw new NotFoundException('El grupo de destino no existe');
            }

            // 3. Validar que el estudiante pertenezca al grupo origen
            const perteneceOrigen = await this.grupoConEstudianteRepo
                .createQueryBuilder('gce')
                .innerJoin('gce.grupoAsignaturaDocente', 'gad')
                .where('gce.estudiante = :estudianteId', { estudianteId })
                .andWhere('gce.deleted_at IS NULL')
                .andWhere('gad.grupo = :grupoOrigenId', { grupoOrigenId })
                .getOne();

            if (!perteneceOrigen) {
                throw new Error('El estudiante no pertenece al grupo de origen');
            }

            // 4. Validar que el estudiante NO esté ya en el grupo destino
            const yaEnDestino = await this.grupoConEstudianteRepo
                .createQueryBuilder('gce')
                .innerJoin('gce.grupoAsignaturaDocente', 'gad')
                .where('gce.estudiante = :estudianteId', { estudianteId })
                .andWhere('gce.deleted_at IS NULL')
                .andWhere('gad.grupo = :grupoDestinoId', { grupoDestinoId })
                .getOne();

            if (yaEnDestino) {
                throw new Error('El estudiante ya está asignado al grupo de destino');
            }

            // 5. Validar que ambos grupos sean del mismo año lectivo y grado
            const [grupoOrigenFull, grupoDestinoFull] = await Promise.all([
                this.grupoRepo
                    .createQueryBuilder('grupo')
                    .leftJoinAndSelect('grupo.organizacionEscolar', 'org')
                    .leftJoinAndSelect('org.anio_lectivo', 'anio')
                    .leftJoinAndSelect('grupo.grado', 'grado')
                    .where('grupo.id = :id', { id: grupoOrigenId })
                    .getOne(),
                this.grupoRepo
                    .createQueryBuilder('grupo')
                    .leftJoinAndSelect('grupo.organizacionEscolar', 'org')
                    .leftJoinAndSelect('org.anio_lectivo', 'anio')
                    .leftJoinAndSelect('grupo.grado', 'grado')
                    .where('grupo.id = :id', { id: grupoDestinoId })
                    .getOne(),
            ]);

            const anioOrigen = grupoOrigenFull?.organizacionEscolar?.anio_lectivo?.id;
            const anioDestino = grupoDestinoFull?.organizacionEscolar?.anio_lectivo?.id;
            const gradoOrigen = grupoOrigenFull?.grado?.id;
            const gradoDestino = grupoDestinoFull?.grado?.id;

            if (!anioOrigen || !anioDestino) {
                throw new Error('No se pudo determinar el año lectivo de los grupos');
            }

            if (anioOrigen !== anioDestino) {
                throw new Error('Los grupos deben pertenecer al mismo año lectivo');
            }

            if (gradoOrigen !== gradoDestino) {
                throw new Error('Los grupos deben ser del mismo grado');
            }

            // Resumen de lo ocurrido con las notas para poder informarlo al usuario:
            // no todas las notas se trasladan, las de materias que no se dictan en el
            // grupo destino se quedan archivadas en el acta del grupo anterior.
            const resumen = {
                notasMovidas: 0,
                notasEnGrupoAnterior: 0,
                esquelaDestinoCreada: false,
                advertencia: null as string | null,
            };

            const resultado = await this.grupoConEstudianteRepo.manager.transaction(async (manager) => {
                const grupoAsignaturasDestino = await manager
                    .getRepository(GrupoAsignaturaDocente)
                    .createQueryBuilder('gad')
                    .leftJoinAndSelect('gad.grupo', 'grupo')
                    .leftJoinAndSelect('gad.asignatura', 'asignatura')
                    .where('grupo.id = :grupoDestinoId', { grupoDestinoId })
                    .getMany();

                if (!grupoAsignaturasDestino.length) {
                    throw new Error('El grupo destino no tiene asignaturas asignadas');
                }

                await manager
                    .createQueryBuilder()
                    .update(GrupoAsignaturaConEstudiantes)
                    .set({ deleted_at: new Date() })
                    .where('estudianteId = :estudianteId', { estudianteId })
                    .andWhere('deleted_at IS NULL')
                    .andWhere(
                        `grupoAsignaturaDocenteId IN (
            SELECT gad.id
            FROM "organizacion_escolar"."grupo_asignatura_docente" gad
            WHERE gad."grupo_id" = :grupoOrigenId
        )`,
                        { grupoOrigenId },
                    )
                    .execute();

                const nuevasAsignaciones = grupoAsignaturasDestino.map((gad) =>
                    manager.getRepository(GrupoAsignaturaConEstudiantes).create({
                        grupoAsignaturaDocente: { id: gad.id },
                        estudiante: { id: estudianteId },
                        activo: true,
                    }),
                );

                const guardadas = await manager.getRepository(GrupoAsignaturaConEstudiantes).save(nuevasAsignaciones);

                const esquelaHeadOrigen = await manager.getRepository(EsquelaHeadEntity).findOne({
                    where: { grupo_asignatura: { id: grupoOrigenId } },
                });

                if (!esquelaHeadOrigen) {
                    // El grupo origen nunca tuvo acta: el estudiante se mueve pero no existe
                    // registro previo de notas. Se informa en lugar de fallar en silencio.
                    resumen.advertencia =
                        'El grupo origen no tenia acta de calificaciones, por lo que no habia notas que trasladar.';
                    return guardadas;
                }

                let esquelaHeadDestino = await manager.getRepository(EsquelaHeadEntity).findOne({
                    where: { grupo_asignatura: { id: grupoDestinoId } },
                });

                if (!esquelaHeadDestino) {
                    esquelaHeadDestino = await manager.getRepository(EsquelaHeadEntity).save({
                        grupo_asignatura: { id: grupoDestinoId },
                        user_create_id: 1,
                    });
                    resumen.esquelaDestinoCreada = true;
                }

                const calificacionesOrigen = await manager
                    .getRepository(EsquelaRow)
                    .createQueryBuilder('er')
                    .leftJoinAndSelect('er.asignatura', 'asignatura')
                    .where('er.estudiante = :estudianteId', { estudianteId })
                    .andWhere('er.esquelaHead = :esquelaHeadId', { esquelaHeadId: esquelaHeadOrigen.id })
                    .getMany();

                const asignaturasDestino = new Set(
                    grupoAsignaturasDestino
                        .map((gad) => Number(gad.asignatura?.id))
                        .filter((id) => Number.isFinite(id)),
                );

                for (const calif of calificacionesOrigen) {
                    const asignaturaId = Number(calif.asignatura?.id);

                    // Una fila sin asignatura no se puede clasificar: se deja intacta en el
                    // acta origen en lugar de romper toda la transaccion.
                    if (!Number.isFinite(asignaturaId)) {
                        resumen.notasEnGrupoAnterior += 1;
                        continue;
                    }

                    if (asignaturasDestino.has(asignaturaId)) {
                        calif.esquelaHead = esquelaHeadDestino;
                        await manager.getRepository(EsquelaRow).save(calif);
                        resumen.notasMovidas += 1;
                    } else {
                        resumen.notasEnGrupoAnterior += 1;
                    }
                }

                return guardadas;
            });

            return {
                message: 'Estudiante movido exitosamente',
                data: resultado,
                resumen,
            };
    }

    async eliminarEstudianteDeGrupoAsignatura(
        idEstudiante: number,
        idGrupo: number,
    ) {
        await asegurarAnioActivoDelGrupo(this.grupoRepo, idGrupo);

        const relaciones = await this.obtenerRelacionesActivasPorGrupoYEstudiante(idEstudiante, idGrupo);

        const idsAEliminar = relaciones.map(r => r.id);

        await this.grupoConEstudianteRepo
            .createQueryBuilder()
            .update(GrupoAsignaturaConEstudiantes)
            .set({ deleted_at: new Date() })
            .whereInIds(idsAEliminar)
            .execute();

        return {
            message: `Estudiante eliminado de todas las asignaturas del grupo ${idGrupo}`,
            eliminados: idsAEliminar,
        };
    }

    async actualizarEstadoEstudianteEnGrupo(
        idEstudiante: number,
        idGrupo: number,
        payload: ActualizarEstadoEstudianteGrupoDto,
    ) {
        await asegurarAnioActivoDelGrupo(this.grupoRepo, idGrupo);

        const relaciones = await this.obtenerRelacionesActivasPorGrupoYEstudiante(idEstudiante, idGrupo);
        const idsActualizar = relaciones.map((relacion) => relacion.id);

        await this.grupoConEstudianteRepo
            .createQueryBuilder()
            .update(GrupoAsignaturaConEstudiantes)
            .set({ activo: payload.activo })
            .whereInIds(idsActualizar)
            .execute();

        return {
            message: `Estado del estudiante actualizado en el grupo ${idGrupo}`,
            activo: payload.activo,
            actualizados: idsActualizar,
        };
    }

}
