import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cortes } from '../entities/corte.entity';
import { CreateCortesDto } from '../dtos/create-corte.dto';
import { EsquelaRow } from '../../calificaciones/esquelas_rows/esquelas_rows.entity';
import { AnioLectivoCorte } from '../entities/anioLectivoCorte.entity';
import { PeriodoLectivoCorte } from '../entities/periodoLectivoCorte.entity';

@Injectable()
export class CortesService {
  constructor(
    @InjectRepository(Cortes)
    private readonly corteRepository: Repository<Cortes>,
  ) { }

  async createcorte(payload: CreateCortesDto): Promise<Cortes> {
    const corte = await this.corteRepository.create(payload);
    return await this.corteRepository.save(corte);
  }

  async findOne(id: number): Promise<Cortes> {
    const corte = await this.corteRepository.findOne({ where: { id } });
    return corte;
  }

  async findAll(): Promise<Cortes[]> {
    const corte = await this.corteRepository.find();
    return corte;
  }

  async update(id: number, payload: Partial<Cortes>): Promise<Cortes> {
    const corte = await this.corteRepository.findOne({
      where: { id }
    });

    Object.assign(corte, payload);

    corte.update_at = new Date();
    corte.user_updated_id;

    return await this.corteRepository.save(corte);
  }

  async delete(id: number, userId: number): Promise<Cortes> {
    return await this.corteRepository.manager.transaction(async (manager) => {
      const corte = await manager.getRepository(Cortes).findOne({
        where: { id },
      });

      if (!corte) {
        throw new NotFoundException('Corte no encontrado');
      }

      // El historial academico nunca se destruye. Si el corte ya tiene
      // calificaciones registradas se bloquea el borrado en lugar de eliminarlas.
      const totalCalificaciones = await manager
        .getRepository(EsquelaRow)
        .createQueryBuilder('esquelaRow')
        .where('esquelaRow.corte_id = :id', { id })
        .getCount();

      const aniosAfectados = await manager
        .getRepository(AnioLectivoCorte)
        .count({ where: { corteId: id } });

      const periodosAfectados = await manager
        .getRepository(PeriodoLectivoCorte)
        .count({ where: { corteId: id } });

      if (totalCalificaciones > 0) {
        throw new ConflictException(
          `No se puede eliminar el corte "${corte.corte}" porque tiene ${totalCalificaciones} calificacion(es) registrada(s) y forma parte de ${aniosAfectados} anio(s) lectivo y ${periodosAfectados} periodo(s). Las calificaciones son historial academico: no se borran ni se pasan a otro corte al eliminar este, por eso el corte se conserva.`,
        );
      }

      // Sin calificaciones solo se retira del catalogo activo (borrado logico).
      // Se conservan las relaciones con anios lectivos, periodos y calendarizaciones
      // para no reescribir la historia de los anios lectivos ya guardados. Se dejan
      // intactas las calendarizaciones para no bloquear la edicion de esquelas
      // historicas que dependen de las fechas de este corte.

      corte.delete_at = new Date();
      corte.delete_at_id = userId;

      return await manager.getRepository(Cortes).save(corte);
    });
  }
}
