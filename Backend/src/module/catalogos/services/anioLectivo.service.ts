import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { In, IsNull, Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { AnioLectivo } from '../entities/anioLectivo.entity';
import { CreateAnioLectivoDTO } from '../dtos/anioLectivo.dto';
import { Cortes } from '../entities/corte.entity';
import { AnioLectivoCorte } from '../entities/anioLectivoCorte.entity';
import { AnioLectivoCalendarizacion } from '../entities/anioLectivoCalendarizacion.entity';
import { PeriodoLectivo } from '../entities/periodoLectivo.entity';
import { PeriodoLectivoCorte } from '../entities/periodoLectivoCorte.entity';
import { TipoPeriodizacion } from '../entities/tipoPeriodizacion.entity';
import { OrganizacionEscolar } from 'src/module/organizacionEscolar/entities/organizacionEscolar.entity';
import { Grupos } from 'src/module/organizacionEscolar/entities/grupos.entity';
import { GrupoAsignaturaDocente } from 'src/module/organizacionEscolar/entities/GrupoAsignaturaDocente.entity';
import { GrupoAsignaturaConEstudiantes } from 'src/module/organizacionEscolar/entities/grupo-asignatura-con-estudiantes.entity';
import {
    construirPlanDesdeCortes,
    normalizarCorteIds,
    PlanPeriodos,
    validarPlanExplicito,
} from './anioLectivo-periodos.helper';
import { calcularCambiosAnioActivo } from './anioLectivo-activo.helper';

@Injectable()
export class AnioLectivoService {
    constructor(
        @InjectRepository(AnioLectivo)
        private anioLectivoRepo: Repository<AnioLectivo>,
        @InjectRepository(AnioLectivoCorte)
        private anioLectivoCorteRepo: Repository<AnioLectivoCorte>,
        @InjectRepository(Cortes)
        private corteRepo: Repository<Cortes>,
        @InjectRepository(PeriodoLectivo)
        private periodoLectivoRepo: Repository<PeriodoLectivo>,
        @InjectRepository(PeriodoLectivoCorte)
        private periodoLectivoCorteRepo: Repository<PeriodoLectivoCorte>,
        @InjectRepository(TipoPeriodizacion)
        private tipoPeriodizacionRepo: Repository<TipoPeriodizacion>,
        @InjectRepository(AnioLectivoCalendarizacion)
        private anioLectivoCalendarizacionRepo: Repository<AnioLectivoCalendarizacion>,
    ) { }

    private async syncCalendarizacionesWithCortes(
        anioLectivoId: number,
        activeCorteIds: number[],
        userId?: number,
    ): Promise<void> {
        const currentRows = await this.anioLectivoCalendarizacionRepo.find({
            where: { anioLectivoId, isActive: true, delete_at: null },
        });

        const activeIdsSet = new Set(activeCorteIds);
        const rowsToInvalidate = currentRows.filter((item) => !activeIdsSet.has(item.corteId));

        if (rowsToInvalidate.length === 0) {
            return;
        }

        const deletedAt = new Date();
        for (const item of rowsToInvalidate) {
            item.isActive = false;
            item.delete_at = deletedAt;
            item.deleted_at_id = userId ?? item.deleted_at_id ?? null;
        }

        await this.anioLectivoCalendarizacionRepo.save(rowsToInvalidate);
    }

    private isMissingPeriodoTableError(error: unknown): boolean {
        const message = (error as { message?: string })?.message ?? '';
        return (
            message.includes('catalogos.periodo_lectivo') ||
            message.includes('periodo_lectivo_corte')
        );
    }

    private async syncOnlyHighestAnioLectivoActive(userId?: number): Promise<void> {
        const aniosLectivos = await this.anioLectivoRepo.find({
            where: { deleted_at: IsNull() },
            order: { anio_lectivo: 'DESC', id: 'DESC' },
        });

        const cambios = calcularCambiosAnioActivo(aniosLectivos);

        if (cambios.length === 0) {
            return;
        }

        const now = new Date();

        for (const { anio, isActive } of cambios) {
            anio.isActive = isActive;
            anio.update_at = now;
            anio.user_update_id = userId ?? anio.user_update_id;
        }

        await this.anioLectivoRepo.save(cambios.map(({ anio }) => anio));
    }

    private buildAnioLectivoQuery(includePeriodos: boolean) {
        const query = this.anioLectivoRepo
            .createQueryBuilder('anio_lectivo')
            .leftJoinAndSelect('anio_lectivo.cortesAnioLectivo', 'anioLectivoCorte')
            .leftJoinAndSelect('anioLectivoCorte.corte', 'corte')
            .leftJoinAndSelect('anio_lectivo.organizacionEscolar', 'organizacionEscolar')
            .leftJoinAndSelect('organizacionEscolar.turno', 'turno')
            .leftJoinAndSelect('turno.modalidad', 'modalidad');

        if (includePeriodos) {
            query
                .leftJoinAndSelect('anio_lectivo.periodosLectivos', 'periodoLectivo')
                .leftJoinAndSelect('periodoLectivo.tipoPeriodizacion', 'tipoPeriodizacion')
                .leftJoinAndSelect('periodoLectivo.cortesPeriodo', 'periodoLectivoCorte')
                .leftJoinAndSelect('periodoLectivoCorte.corte', 'cortePeriodo');
        }

        return query;
    }

    private attachCortes(anioLectivo: AnioLectivo | null): AnioLectivo | null {
        if (!anioLectivo) {
            return null;
        }
        const legacyCortes = anioLectivo.cortesAnioLectivo?.map((item) => item.corte) ?? [];
        const dynamicCortes =
            anioLectivo.periodosLectivos
                ?.flatMap((periodo) => periodo.cortesPeriodo?.map((item) => item.corte) ?? [])
                .filter(Boolean) ?? [];

        const mergedMap = new Map<number, Cortes>();
        for (const corte of [...legacyCortes, ...dynamicCortes]) {
            if (corte?.id != null && !mergedMap.has(corte.id)) {
                mergedMap.set(corte.id, corte);
            }
        }

        anioLectivo.cortes = Array.from(mergedMap.values());
        delete (anioLectivo as Partial<AnioLectivo>).cortesAnioLectivo;

        (anioLectivo as AnioLectivo & { periodos?: unknown[] }).periodos =
            (anioLectivo.periodosLectivos ?? [])
                .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
                .map((periodo) => ({
                    id: periodo.id,
                    tipo_periodizacion_id: periodo.tipoPeriodizacionId,
                    nombre: periodo.nombre,
                    abreviatura: periodo.abreviatura,
                    tipo: periodo.tipo,
                    orden: periodo.orden,
                    cortes: (periodo.cortesPeriodo ?? [])
                        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0))
                        .map((item) => ({
                            ...(item.corte ?? {}),
                            orden: item.orden,
                        })),
                }));

        delete (anioLectivo as Partial<AnioLectivo>).periodosLectivos;
        return anioLectivo;
    }

    private attachCortesList(anioLectivos: AnioLectivo[]): AnioLectivo[] {
        return anioLectivos.map((item) => this.attachCortes(item)).filter(Boolean) as AnioLectivo[];
    }

    private normalizeTipoPeriodizacion(tipo?: string): string {
        return (tipo || 'PERSONALIZADO').trim().toUpperCase();
    }

    private buildTipoPeriodizacionConfig(
        tipo: string,
        totalPeriodos: number,
        etiquetaPeriodo: string,
        prefijoAbreviatura: string,
        tipoPeriodizacionId?: number,
    ) {
        return {
            tipo,
            totalPeriodos,
            etiquetaPeriodo,
            prefijoAbreviatura,
            tipoPeriodizacionId,
        };
    }

    private resolveFallbackTipoConfig(tipo?: string, cantidadPeriodos?: number) {
        const tipoNormalizado = this.normalizeTipoPeriodizacion(tipo);

        switch (tipoNormalizado) {
            case 'SEMESTRE':
            case 'SEMESTRAL':
                return this.buildTipoPeriodizacionConfig('Semestral', 2, 'Semestral', 'S');
            case 'CUATRIMESTRE':
            case 'CUATRIMESTRAL':
                return this.buildTipoPeriodizacionConfig('Cuatrimestral', 3, 'Cuatrimestral', 'C');
            case 'TRIMESTRE':
            case 'TRIMESTRAL':
                return this.buildTipoPeriodizacionConfig('Trimestral', 4, 'Trimestral', 'T');
            case 'BIMESTRE':
            case 'BIMESTRAL':
                return this.buildTipoPeriodizacionConfig('Bimestral', 6, 'Bimestral', 'B');
            default:
                return this.buildTipoPeriodizacionConfig(
                    tipoNormalizado === 'PERSONALIZADO' ? 'Personalizado' : (tipo?.trim() || 'Periodo'),
                    Number.isFinite(cantidadPeriodos) && Number(cantidadPeriodos) > 0
                        ? Number(cantidadPeriodos)
                        : 1,
                    'Periodo',
                    'P',
                );
        }
    }

    private async resolveTipoPeriodizacionConfig(
        tipoPeriodizacionId?: number,
        tipo?: string,
        cantidadPeriodos?: number,
    ) {
        const normalizedId = Number.isFinite(tipoPeriodizacionId) ? Number(tipoPeriodizacionId) : undefined;

        if (normalizedId) {
            const tipoConfig = await this.tipoPeriodizacionRepo.findOne({
                where: { id: normalizedId, isActive: true, delete_at: null },
            });

            if (tipoConfig) {
                return this.buildTipoPeriodizacionConfig(
                    tipoConfig.nombre?.trim() || 'Periodo',
                    tipoConfig.cantidad_periodos || 1,
                    tipoConfig.nombre?.trim() || 'Periodo',
                    tipoConfig.prefijo_abreviatura?.trim() || 'P',
                    tipoConfig.id,
                );
            }
        }

        return this.resolveFallbackTipoConfig(tipo, cantidadPeriodos);
    }

    private buildPeriodoNombre(etiquetaPeriodo: string, prefijoAbreviatura: string, orden: number): { nombre: string; abreviatura: string } {
        const etiqueta = (etiquetaPeriodo || 'Periodo').trim();
        const prefijo = (prefijoAbreviatura || 'P').trim();

        return {
            nombre: `${etiqueta} ${orden}`,
            abreviatura: `${prefijo}${orden}`,
        };
    }

    /** Resuelve el tipo de periodización y valida los cortes antes de escribir. */
    private async planDesdeCortes(
        tipoPeriodizacionId: number | undefined,
        tipoPeriodizacion: string | undefined,
        cortes: { id: number }[],
        cantidadPeriodos?: number,
    ) {
        const tipoConfig = await this.resolveTipoPeriodizacionConfig(
            tipoPeriodizacionId,
            tipoPeriodizacion,
            cantidadPeriodos,
        );

        const plan = construirPlanDesdeCortes(tipoConfig, cortes);
        await this.assertCortesExisten(
            plan.periodos.flatMap((periodo) => periodo.cortes.map((corte) => corte.id)),
        );

        return { tipoConfig, plan };
    }

    private async assertCortesExisten(corteIds: number[], anioLectivoId?: number): Promise<void> {
        const ids = normalizarCorteIds(corteIds);
        if (ids.length === 0) {
            throw new BadRequestException('Debes seleccionar al menos un corte');
        }

        const validCortes = await this.corteRepo.find({
            where: { id: In(ids), delete_at: null },
            select: ['id'],
        });
        const validIds = new Set(validCortes.map((corte) => corte.id));

        // Un corte retirado del catalogo sigue siendo valido para el anio lectivo
        // que ya lo tenia asignado: editar ese anio no debe perder la asignacion
        // historica ni forzar la reconstruccion de su periodizacion.
        if (anioLectivoId) {
            const asignados = await this.anioLectivoCorteRepo.find({
                where: { anioLectivoId, corteId: In(ids) },
                select: ['corteId'],
            });
            asignados.forEach((row) => validIds.add(row.corteId));
        }

        const faltantes = ids.filter((id) => !validIds.has(id));
        if (faltantes.length > 0) {
            throw new BadRequestException('Uno o mas cortes no existen o estan eliminados');
        }
    }

    private async persistirPlanPeriodos(
        anioLectivoId: number,
        tipoConfig: {
            tipo: string;
            tipoPeriodizacionId?: number;
        },
        plan: PlanPeriodos,
    ): Promise<void> {
        await this.periodoLectivoRepo.delete({ anioLectivoId });

        const periodoRows = await this.periodoLectivoRepo.save(
            plan.periodos.map((periodo) =>
                this.periodoLectivoRepo.create({
                    anioLectivo: { id: anioLectivoId } as AnioLectivo,
                    nombre: periodo.nombre,
                    abreviatura: periodo.abreviatura,
                    tipo: tipoConfig.tipo,
                    tipoPeriodizacion: tipoConfig.tipoPeriodizacionId
                        ? ({ id: tipoConfig.tipoPeriodizacionId } as TipoPeriodizacion)
                        : undefined,
                    orden: periodo.orden,
                }),
            ),
        );

        const relationRows: PeriodoLectivoCorte[] = [];
        for (let i = 0; i < periodoRows.length; i++) {
            const periodo = periodoRows[i];
            for (const corte of plan.periodos[i].cortes) {
                relationRows.push(
                    this.periodoLectivoCorteRepo.create({
                        periodoLectivo: { id: periodo.id } as PeriodoLectivo,
                        corte: { id: corte.id } as Cortes,
                        orden: corte.orden,
                    }),
                );
            }
        }

        if (relationRows.length > 0) {
            await this.periodoLectivoCorteRepo.save(relationRows);
        }
    }

    private async generatePeriodosFromCortes(
        anioLectivoId: number,
        tipoPeriodizacionId: number | undefined,
        tipoPeriodizacion: string | undefined,
        cortes: { id: number }[],
        cantidadPeriodos?: number,
    ): Promise<void> {
        const { tipoConfig, plan } = await this.planDesdeCortes(
            tipoPeriodizacionId,
            tipoPeriodizacion,
            cortes,
            cantidadPeriodos,
        );

        await this.persistirPlanPeriodos(anioLectivoId, tipoConfig, plan);
    }

    /**
     * Preview sin escribir: devuelve la distribución que se guardaría y valida
     * el payload del cliente (cortes o periodos explícitos).
     */
    async previewPeriodos(payload: {
        tipo_periodizacion_id?: number;
        tipo_periodizacion?: string;
        cantidad_periodos?: number;
        cortes?: { id: number }[];
        periodos?: {
            orden?: number;
            nombre?: string;
            abreviatura?: string;
            cortes?: { id: number; orden?: number }[];
        }[];
    }): Promise<PlanPeriodos> {
        const tipoConfig = await this.resolveTipoPeriodizacionConfig(
            payload.tipo_periodizacion_id,
            payload.tipo_periodizacion,
            payload.cantidad_periodos,
        );

        const plan = Array.isArray(payload.periodos) && payload.periodos.length > 0
            ? validarPlanExplicito(tipoConfig, payload.periodos, payload.cortes)
            : construirPlanDesdeCortes(tipoConfig, payload.cortes);

        await this.assertCortesExisten(
            plan.periodos.flatMap((periodo) => periodo.cortes.map((corte) => corte.id)),
        );

        return plan;
    }

    /** Si el cliente envía periodos y cortes, ambos deben describir el mismo conjunto. */
    private assertPeriodosCoincidenConCortes(
        periodos?: { cortes?: { id: number }[] }[],
        cortes?: { id: number }[],
    ): void {
        if (!Array.isArray(periodos) || periodos.length === 0) return;
        if (!Array.isArray(cortes)) return;

        const enPeriodos = normalizarCorteIds(
            periodos.flatMap((periodo) => periodo?.cortes ?? []),
        );
        const enCortes = normalizarCorteIds(cortes);

        const faltantes = enCortes.filter((id) => !enPeriodos.includes(id));
        const sobrantes = enPeriodos.filter((id) => !enCortes.includes(id));

        if (faltantes.length > 0) {
            throw new BadRequestException(
                `Los cortes ${faltantes.join(', ')} no estan asignados a ningun periodo`,
            );
        }

        if (sobrantes.length > 0) {
            throw new BadRequestException(
                `Los cortes ${sobrantes.join(', ')} no pertenecen a la lista de cortes del anio lectivo`,
            );
        }
    }

    async createAnioLectivo(
        createAnioLectivoDto: CreateAnioLectivoDTO,
    ): Promise<AnioLectivo> {
        const {
            cortes,
            periodos,
            tipo_periodizacion,
            tipo_periodizacion_id,
            cantidad_periodos,
            cantidad_cortes,
            ...anioData
        } = createAnioLectivoDto;

        this.assertPeriodosCoincidenConCortes(periodos, cortes);

        if (Array.isArray(periodos) && periodos.length > 0) {
            const corteIds = normalizarCorteIds(periodos.flatMap((periodo) => periodo?.cortes ?? []));
            await this.assertCortesExisten(corteIds);
        } else if (Array.isArray(cortes)) {
            // Valida cortes y distribución antes de crear el año lectivo
            await this.planDesdeCortes(
                tipo_periodizacion_id,
                tipo_periodizacion,
                cortes,
                cantidad_periodos,
            );
        }

        const existingAnioLectivo = await this.anioLectivoRepo.findOne({
            where: { anio_lectivo: anioData.anio_lectivo },
        });

        if (existingAnioLectivo) {
            throw new BadRequestException(`El año lectivo ${anioData.anio_lectivo} ya existe`);
        }

        const nuevoAnioLectivo = await this.anioLectivoRepo.create(anioData);
        const saved = await this.anioLectivoRepo.save(nuevoAnioLectivo);

        if (Array.isArray(periodos) && periodos.length > 0) {
            await this.replacePeriodos(saved.id, periodos);
        } else if (Array.isArray(cortes)) {
            await this.generatePeriodosFromCortes(
                saved.id,
                tipo_periodizacion_id,
                tipo_periodizacion,
                cortes,
                cantidad_periodos,
            );
        }

        if (Array.isArray(cortes)) {
            await this.replaceCortes(saved.id, cortes, createAnioLectivoDto.user_create_id);
        }

        await this.syncOnlyHighestAnioLectivoActive(createAnioLectivoDto.user_create_id);

        return await this.getAnioLectivoById(saved.id);
    }

    async getAnioLectivo(): Promise<AnioLectivo[]> {
        try {
            const anioLectivo = await this.buildAnioLectivoQuery(true)
                .orderBy('anio_lectivo.anio_lectivo', 'DESC')
                .getMany();
            return this.attachCortesList(anioLectivo);
        } catch (error) {
            if (!this.isMissingPeriodoTableError(error)) {
                throw error;
            }

            const anioLectivo = await this.buildAnioLectivoQuery(false)
                .orderBy('anio_lectivo.anio_lectivo', 'DESC')
                .getMany();
            return this.attachCortesList(anioLectivo);
        }
    }

    async getAnioLectivoById(id: number): Promise<AnioLectivo> {
        try {
            const anioLectivo = await this.buildAnioLectivoQuery(true)
                .leftJoinAndSelect('organizacionEscolar.grupos', 'grupos')
                .where('anio_lectivo.id = :id', { id })
                .orderBy('anio_lectivo.anio_lectivo', 'DESC')
                .getOne();

            return this.attachCortes(anioLectivo)
        } catch (error) {
            if (!this.isMissingPeriodoTableError(error)) {
                throw error;
            }

            const anioLectivo = await this.buildAnioLectivoQuery(false)
                .leftJoinAndSelect('organizacionEscolar.grupos', 'grupos')
                .where('anio_lectivo.id = :id', { id })
                .orderBy('anio_lectivo.anio_lectivo', 'DESC')
                .getOne();

            return this.attachCortes(anioLectivo)
        }
    }

    async editAnioLectivo(
        id: number,
        payload: CreateAnioLectivoDTO,
    ): Promise<AnioLectivo> {
        const {
            cortes,
            periodos,
            tipo_periodizacion,
            tipo_periodizacion_id,
            cantidad_periodos,
            cantidad_cortes,
            ...anioData
        } = payload;
        const anioLectivo = await this.anioLectivoRepo.findOne({ where: { id } });
        if (!anioLectivo) {
            throw new NotFoundException('Año Lectivo no editado');
        }

        this.assertPeriodosCoincidenConCortes(periodos, cortes);

        if (Array.isArray(periodos) && periodos.length > 0) {
            const corteIds = normalizarCorteIds(periodos.flatMap((periodo) => periodo?.cortes ?? []));
            await this.assertCortesExisten(corteIds);
        } else if (Array.isArray(cortes)) {
            await this.planDesdeCortes(
                tipo_periodizacion_id,
                tipo_periodizacion,
                cortes,
                cantidad_periodos,
            );
        }

        const requestedAnioLectivo = anioData.anio_lectivo;
        if (
            Number.isFinite(requestedAnioLectivo) &&
            requestedAnioLectivo !== anioLectivo.anio_lectivo
        ) {
            const existingAnioLectivo = await this.anioLectivoRepo.findOne({
                where: { anio_lectivo: requestedAnioLectivo },
            });

            if (existingAnioLectivo && existingAnioLectivo.id !== id) {
                throw new BadRequestException(`El año lectivo ${requestedAnioLectivo} ya existe`);
            }
        }

        // Actualizar solo los campos enviados, conservando los valores previos
        Object.assign(anioLectivo, anioData);

        // Asignar la fecha de actualización y el usuario que modifica
        anioLectivo.update_at = new Date();
        anioLectivo.user_update_id;

        const saved = await this.anioLectivoRepo.save(anioLectivo);

        if (Array.isArray(periodos) && periodos.length > 0) {
            await this.replacePeriodos(saved.id, periodos);
        } else if (Array.isArray(cortes)) {
            await this.generatePeriodosFromCortes(
                saved.id,
                tipo_periodizacion_id,
                tipo_periodizacion,
                cortes,
                cantidad_periodos,
            );
        }

        if (Array.isArray(cortes)) {
            await this.replaceCortes(saved.id, cortes, payload.user_update_id);
        }

        await this.syncOnlyHighestAnioLectivoActive(payload.user_update_id);

        return await this.getAnioLectivoById(saved.id);
    }

    async assignCortes(
        id: number,
        cortes: { id: number }[],
    ): Promise<AnioLectivo> {
        const anioLectivo = await this.anioLectivoRepo.findOne({ where: { id } });
        if (!anioLectivo) {
            throw new NotFoundException('Año Lectivo no encontrado');
        }

        await this.replaceCortes(anioLectivo.id, cortes);

        return await this.getAnioLectivoById(id);
    }

    private async replaceCortes(anioLectivoId: number, cortes: { id: number }[], userId?: number): Promise<void> {
        const ids = (cortes ?? []).map((corte) => corte?.id).filter((id) => Number.isFinite(id));
        const uniqueIds = Array.from(new Set(ids));

        if (uniqueIds.length === 0) {
            await this.anioLectivoCorteRepo.delete({ anioLectivoId });
            await this.syncCalendarizacionesWithCortes(anioLectivoId, [], userId);
            return;
        }

        // Se valida antes de borrar las relaciones para reconocer los cortes que
        // ya estaban asignados a este anio, aunque esten fuera del catalogo activo.
        await this.assertCortesExisten(uniqueIds, anioLectivoId);

        await this.anioLectivoCorteRepo.delete({ anioLectivoId });

        const rows = uniqueIds.map((corteId) =>
            this.anioLectivoCorteRepo.create({
                anioLectivo: { id: anioLectivoId } as AnioLectivo,
                corte: { id: corteId } as Cortes,
            })
        );

        await this.anioLectivoCorteRepo.save(rows);
        await this.syncCalendarizacionesWithCortes(anioLectivoId, uniqueIds, userId);
    }

    private async replacePeriodos(
        anioLectivoId: number,
        periodos: {
            tipo_periodizacion_id?: number;
            nombre?: string;
            abreviatura?: string;
            tipo?: string;
            orden?: number;
            cortes?: { id: number; orden?: number }[];
        }[],
    ): Promise<void> {
        const tipoIds = Array.from(
            new Set(
                (periodos ?? [])
                    .map((periodo) => periodo?.tipo_periodizacion_id)
                    .filter((id) => Number.isFinite(id)),
            ),
        );

        const tipos = tipoIds.length > 0
            ? await this.tipoPeriodizacionRepo.find({
                where: { id: In(tipoIds), isActive: true, delete_at: null },
            })
            : [];
        const tiposMap = new Map(tipos.map((tipo) => [tipo.id, tipo]));
        if (tiposMap.size !== tipoIds.length) {
            throw new BadRequestException('Uno o mas periodos no existen o estan inactivos');
        }

        // Validar la estructura antes de borrar los periodos existentes.
        const tipoConfig = tipoIds.length === 1
            ? await this.resolveTipoPeriodizacionConfig(tipoIds[0])
            : undefined;

        const plan = tipoConfig
            ? validarPlanExplicito(tipoConfig, periodos)
            : undefined;

        if (plan) {
            await this.assertCortesExisten(
                plan.periodos.flatMap((periodo) => periodo.cortes.map((corte) => corte.id)),
            );
        } else {
            const corteIds = normalizarCorteIds(
                (periodos ?? []).flatMap((periodo) => periodo?.cortes ?? []),
            );
            if (corteIds.length === 0) {
                throw new BadRequestException(
                    'Cada periodo debe tener al menos un corte asignado',
                );
            }
            await this.assertCortesExisten(corteIds);
        }

        await this.periodoLectivoRepo.delete({ anioLectivoId });

        const normalized = (periodos ?? [])
            .map((periodo, index) => {
                const tipoPeriodizacionId = Number.isFinite(periodo?.tipo_periodizacion_id as number)
                    ? Number(periodo.tipo_periodizacion_id)
                    : undefined;
                const tipoCatalogo = tipoPeriodizacionId ? tiposMap.get(tipoPeriodizacionId) : undefined;

                return {
                    tipoPeriodizacionId,
                    nombre: tipoCatalogo?.nombre?.trim() || periodo?.nombre?.trim(),
                    abreviatura: tipoCatalogo?.prefijo_abreviatura?.trim() || periodo?.abreviatura?.trim() || null,
                    tipo: tipoCatalogo?.nombre?.trim() || periodo?.tipo?.trim() || 'Personalizado',
                    orden: Number.isFinite(periodo?.orden as number)
                        ? Number(periodo.orden)
                        : index + 1,
                    cortes: Array.isArray(periodo?.cortes) ? periodo.cortes : [],
                };
            })
            .filter((periodo) => Boolean(periodo.nombre));

        if (normalized.length === 0) {
            return;
        }

        const periodoRows = normalized.map((periodo) =>
            this.periodoLectivoRepo.create({
                anioLectivo: { id: anioLectivoId } as AnioLectivo,
                nombre: periodo.nombre,
                abreviatura: periodo.abreviatura,
                tipo: periodo.tipo,
                tipoPeriodizacion: periodo.tipoPeriodizacionId
                    ? ({ id: periodo.tipoPeriodizacionId } as TipoPeriodizacion)
                    : undefined,
                orden: periodo.orden,
            }),
        );

        const savedPeriodos = await this.periodoLectivoRepo.save(periodoRows);

        const corteIds = Array.from(
            new Set(
                normalized
                    .flatMap((periodo) => periodo.cortes)
                    .map((corte) => corte?.id)
                    .filter((id) => Number.isFinite(id)),
            ),
        );

        if (corteIds.length === 0) {
            return;
        }

        const validCortes = await this.corteRepo.find({
            where: { id: In(corteIds), delete_at: null },
            select: ['id'],
        });
        const validIds = new Set(validCortes.map((corte) => corte.id));
        if (validIds.size !== corteIds.length) {
            throw new BadRequestException('Uno o mas cortes no existen o estan eliminados');
        }

        const relationRows: PeriodoLectivoCorte[] = [];
        for (let i = 0; i < savedPeriodos.length; i++) {
            const savedPeriodo = savedPeriodos[i];
            const originalPeriodo = normalized[i];
            for (const corteRef of originalPeriodo.cortes) {
                const corteId = corteRef?.id;
                if (!Number.isFinite(corteId) || !validIds.has(corteId)) {
                    continue;
                }
                relationRows.push(
                    this.periodoLectivoCorteRepo.create({
                        periodoLectivo: { id: savedPeriodo.id } as PeriodoLectivo,
                        corte: { id: corteId } as Cortes,
                        orden: Number.isFinite(corteRef?.orden)
                            ? Number(corteRef.orden)
                            : undefined,
                    }),
                );
            }
        }

        if (relationRows.length > 0) {
            await this.periodoLectivoCorteRepo.save(relationRows);
        }
    }

    async deleteAnioLectivo(
        id: number,
        userId: number,
    ): Promise<AnioLectivo> {
        return await this.anioLectivoRepo.manager.transaction(async (manager) => {
            const anioLectivoRepo = manager.getRepository(AnioLectivo);
            const anioLectivo = await anioLectivoRepo.findOne({
                where: { id },
                relations: ['organizacionEscolar', 'organizacionEscolar.grupos'],
            });
            if (!anioLectivo) {
                throw new NotFoundException('Año lectivo no eliminado');
            }

            const organizacionIds = (anioLectivo.organizacionEscolar ?? [])
                .map((org) => org.id)
                .filter((orgId) => Number.isFinite(orgId));

            const grupoIds = (anioLectivo.organizacionEscolar ?? [])
                .flatMap((org) => org.grupos?.map((grupo) => grupo.id) ?? [])
                .filter((grupoId) => Number.isFinite(grupoId));

            if (grupoIds.length > 0) {
                const gadRows = await manager
                    .getRepository(GrupoAsignaturaDocente)
                    .createQueryBuilder('gad')
                    .select('gad.id', 'id')
                    .where('gad.grupo_id IN (:...grupoIds)', { grupoIds })
                    .getRawMany();

                const gadIds = gadRows.map((row) => row.id).filter((gadId) => Number.isFinite(gadId));

                if (gadIds.length > 0) {
                    // Borrado logico: las matriculas y las notas historicas deben
                    // poder recuperarse si el anio lectivo se restaura.
                    //
                    // La relacion se filtra por su propiedad (grupoAsignaturaDocente)
                    // y no por el nombre de columna: el FK real es camelCase
                    // ("grupoAsignaturaDocenteId"). Escribirlo en snake_case hacia
                    // fallar el DELETE con "column ... does not exist".
                    await manager
                        .getRepository(GrupoAsignaturaConEstudiantes)
                        .update(
                            {
                                grupoAsignaturaDocente: In(gadIds),
                                deleted_at: IsNull(),
                            },
                            { deleted_at: new Date(), deleted_at_id: userId },
                        );
                }

                await manager
                    .getRepository(GrupoAsignaturaDocente)
                    .createQueryBuilder()
                    .update()
                    .set({ deleted_at: new Date(), deleted_at_id: userId })
                    .where('grupo_id IN (:...grupoIds)', { grupoIds })
                    .andWhere('deleted_at IS NULL')
                    .execute();

                await manager.getRepository(Grupos).update(
                    { id: In(grupoIds) },
                    { deleted_at: new Date(), deleted_at_id: userId },
                );
            }

            if (organizacionIds.length > 0) {
                await manager.getRepository(OrganizacionEscolar).update(
                    { id: In(organizacionIds) },
                    { deleted_at: new Date(), deleted_at_id: userId },
                );
            }

            // Las relaciones anio-corte y los periodos lectivos se conservan para no
            // reescribir la configuracion del anio; solo se desactivan las
            // calendarizaciones vigentes.
            await manager.getRepository(AnioLectivoCalendarizacion).update(
                { anioLectivoId: id, delete_at: null },
                { isActive: false, delete_at: new Date(), deleted_at_id: userId },
            );

            // Registrar el usuario que eliminó y la fecha de eliminación
            anioLectivo.deleted_at = new Date();
            anioLectivo.deleted_at_id = userId;
            anioLectivo.isActive = false;

            const eliminado = await anioLectivoRepo.save(anioLectivo);
            const aniosRestantes = await anioLectivoRepo.find({
                where: { deleted_at: IsNull() },
                order: { anio_lectivo: 'DESC', id: 'DESC' },
            });
            const cambiosActivo = calcularCambiosAnioActivo(aniosRestantes);

            if (cambiosActivo.length > 0) {
                const now = new Date();
                for (const { anio, isActive } of cambiosActivo) {
                    anio.isActive = isActive;
                    anio.update_at = now;
                    anio.user_update_id = userId ?? anio.user_update_id;
                }
                await anioLectivoRepo.save(
                    cambiosActivo.map(({ anio }) => anio),
                );
            }

            return eliminado;
        });
    }
}
