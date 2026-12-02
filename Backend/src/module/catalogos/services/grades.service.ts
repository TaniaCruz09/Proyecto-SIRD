import { Repository, IsNull } from "typeorm";
import { GradesDto } from "../dtos/grades.dto";
import { InjectRepository } from "@nestjs/typeorm";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { GradesEntity } from "../entities/grades.entity";
import { Grupos } from "src/module/organizacionEscolar/entities/grupos.entity";

@Injectable()
export class GradesService {
    constructor(
        @InjectRepository(GradesEntity)
        private readonly GradesRepo: Repository<GradesEntity>,
        @InjectRepository(Grupos)
        private readonly gruposRepo: Repository<Grupos>,
    ) { }

    async created(payload: GradesDto) {
        const orden = await this.resolverOrden(payload.orden);
        const grades = this.GradesRepo.create({ ...payload, orden });
        return await this.GradesRepo.save(grades);

    }

    async getGrades() {
        // Se ordenan por secuencia académica para que el catálogo y los
        // formularios muestren los grados en el orden real de promoción.
        const grades = await this.GradesRepo.find({
            where: { deleted_at: IsNull() },
            order: { orden: "ASC", id: "ASC" },
        });
        return grades;
    }

    async getGradesById(id: number): Promise<GradesEntity> {
        const grades = await this.GradesRepo.findOne({
            where: { id, deleted_at: IsNull() },
        });
        return grades;
    }

    async updateGrades(id: number, payload: GradesDto): Promise<GradesEntity> {
        const actual = await this.GradesRepo.findOne({
            where: { id, deleted_at: IsNull() },
        });

        if (!actual) {
            throw new NotFoundException('Grado no encontrado');
        }

        // Si el grado no tenía secuencia (datos antiguos) y solo se edita el
        // nombre, se le asigna una para que la promoción siga funcionando.
        const orden = await this.resolverOrden(
            payload.orden ?? actual.orden ?? undefined,
            id,
        );

        const grades = this.GradesRepo.create({
            ...actual,
            ...payload,
            id,
            orden,
        });
        return await this.GradesRepo.save(grades)
    }

    /**
     * Valida que la secuencia no esté ocupada por otro grado y, cuando no se
     * indica, la asigna al final. Así un grado nuevo nunca deja la promoción
     * bloqueada por falta de secuencia ni pisa una posición ya usada.
     */
    private async resolverOrden(
        orden: number | null | undefined,
        idExcluir?: number,
    ): Promise<number> {
        if (orden !== undefined && orden !== null) {
            const qb = this.GradesRepo.createQueryBuilder('grades')
                .where('grades.orden = :orden', { orden })
                .andWhere('grades.deleted_at IS NULL');

            if (idExcluir) {
                qb.andWhere('grades.id <> :idExcluir', { idExcluir });
            }

            const ocupado = await qb.getOne();
            if (ocupado) {
                throw new ConflictException(
                    `La secuencia ${orden} ya pertenece al grado "${ocupado.grades}". Asigna una secuencia diferente a uno de los dos.`,
                );
            }

            return orden;
        }

        const ultimo = await this.GradesRepo.createQueryBuilder('grades')
            .select('coalesce(max(grades.orden), 0)', 'maximo')
            .where('grades.deleted_at IS NULL')
            .getRawOne<{ maximo: string | number }>();

        return Number(ultimo?.maximo ?? 0) + 1;
    }

    async deleteGrades(id: number, userId: number): Promise<GradesEntity> {
        const grades = await this.GradesRepo.findOne({
            where: { id },
            relations: ['grupos'],
        });

        if (!grades) {
            throw new NotFoundException('Grado no encontrado');
        }

        // Soft delete de todos los grupos relacionados
        if (grades.grupos && grades.grupos.length > 0) {
            const now = new Date();
            for (const grupo of grades.grupos) {
                await this.gruposRepo.update(grupo.id, {
                    deleted_at: now,
                    deleted_at_id: userId,
                });
            }
        }

        // Soft delete del grado
        grades.deleted_at = new Date();
        grades.deleted_at_id = userId;
        return await this.GradesRepo.save(grades);
    }
}