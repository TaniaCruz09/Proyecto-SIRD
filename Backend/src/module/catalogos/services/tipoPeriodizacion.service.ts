import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TipoPeriodizacion } from '../entities/tipoPeriodizacion.entity';
import { PeriodoLectivo } from '../entities/periodoLectivo.entity';
import { CreateTipoPeriodizacionDto } from '../dtos/tipoPeriodizacion.dto';

/** Uso real de un tipo de periodizacion dentro de los anios lectivos. */
export interface TipoPeriodizacionUso {
  periodos: number;
  anios: number;
}

export type TipoPeriodizacionConUso = TipoPeriodizacion & {
  periodos_en_uso: number;
  anios_en_uso: number;
};

@Injectable()
export class TipoPeriodizacionService {
  constructor(
    @InjectRepository(TipoPeriodizacion)
    private readonly tipoPeriodizacionRepository: Repository<TipoPeriodizacion>,
    @InjectRepository(PeriodoLectivo)
    private readonly periodoLectivoRepository: Repository<PeriodoLectivo>,
  ) {}

  /**
   * Catalogo de tipos vigentes (el borrado logico los oculta via
   * @DeleteDateColumn) junto con el uso real de cada uno, para que la interfaz
   * pueda impedir el borrado de los que estan en uso antes de intentarlo.
   */
  async findAll(): Promise<TipoPeriodizacionConUso[]> {
    const [tipos, usoPorTipo] = await Promise.all([
      this.tipoPeriodizacionRepository.find({ order: { id: 'ASC' } }),
      this.usoAgrupado(),
    ]);

    return tipos.map((tipo) => {
      const uso = usoPorTipo.get(tipo.id);

      return {
        ...tipo,
        periodos_en_uso: uso?.periodos ?? 0,
        anios_en_uso: uso?.anios ?? 0,
      };
    });
  }

  async findOne(id: number): Promise<TipoPeriodizacion> {
    const tipo = await this.tipoPeriodizacionRepository.findOne({ where: { id } });

    if (!tipo) {
      throw new NotFoundException('Tipo de periodizacion no encontrado');
    }

    return tipo;
  }

  /**
   * Registra un tipo de periodizacion.
   *
   * Si el nombre pertenece a un tipo que fue eliminado con borrado logico, se
   * reactiva esa misma fila (mismo id) en lugar de crear un duplicado: los
   * anios lectivos que todavia la referencian recuperan un tipo valido y no
   * queda un registro huerfano en la base.
   */
  async create(payload: CreateTipoPeriodizacionDto): Promise<TipoPeriodizacion> {
    const nombre = this.normalizarNombre(payload.nombre);
    const cantidadPeriodos = this.normalizarCantidad(payload.cantidad_periodos);
    const prefijo = this.normalizarPrefijo(payload.prefijo_abreviatura);
    const existente = await this.buscarPorNombre(nombre);

    if (existente && !existente.delete_at) {
      throw new ConflictException(
        `Ya existe un tipo de periodizacion con el nombre "${existente.nombre || nombre}". Edita el registro existente en lugar de crear otro.`,
      );
    }

    if (existente?.delete_at) {
      existente.nombre = nombre;
      existente.cantidad_periodos = cantidadPeriodos;
      existente.prefijo_abreviatura = prefijo;
      existente.isActive = payload.isActive ?? true;
      // Reactivacion: se limpia la auditoria del borrado logico para que el
      // registro vuelva a ser seleccionable en los anios lectivos.
      existente.delete_at = null;
      existente.delete_at_id = null;
      existente.user_updated_id = payload.user_update_id ?? existente.user_updated_id;

      return await this.tipoPeriodizacionRepository.save(existente);
    }

    const nuevo = this.tipoPeriodizacionRepository.create({
      nombre,
      cantidad_periodos: cantidadPeriodos,
      prefijo_abreviatura: prefijo,
      isActive: payload.isActive ?? true,
      user_create_id: payload.user_create_id,
    });

    return await this.tipoPeriodizacionRepository.save(nuevo);
  }

  /**
   * Actualiza solo los campos enviados. Un PUT parcial no borra el prefijo ya
   * guardado: para limpiarlo el cliente debe enviar la cadena vacia.
   */
  async update(
    id: number,
    payload: Partial<CreateTipoPeriodizacionDto>,
  ): Promise<TipoPeriodizacion> {
    const tipo = await this.findOne(id);

    if (payload.nombre !== undefined) {
      const nombre = this.normalizarNombre(payload.nombre);
      const duplicado = await this.buscarPorNombre(nombre);

      if (duplicado && duplicado.id !== id) {
        throw new ConflictException(
          `Ya existe un tipo de periodizacion con el nombre "${duplicado.nombre || nombre}".`,
        );
      }

      tipo.nombre = nombre;
    }

    if (payload.cantidad_periodos !== undefined) {
      tipo.cantidad_periodos = this.normalizarCantidad(payload.cantidad_periodos);
    }

    if (payload.prefijo_abreviatura !== undefined) {
      tipo.prefijo_abreviatura = this.normalizarPrefijo(payload.prefijo_abreviatura);
    }

    if (payload.isActive !== undefined) {
      tipo.isActive = payload.isActive;
    }

    tipo.user_updated_id = payload.user_update_id ?? tipo.user_updated_id;

    return await this.tipoPeriodizacionRepository.save(tipo);
  }

  /**
   * Retira el tipo del catalogo con borrado logico (nunca DELETE fisico).
   *
   * El tipo define la periodizacion de los anios lectivos ya guardados, por eso
   * el borrado se bloquea mientras exista al menos un periodo lectivo que lo
   * use: eliminarlo dejaria esos anios con una periodizacion no referenciable.
   */
  async delete(id: number, userId?: number): Promise<TipoPeriodizacion> {
    return await this.tipoPeriodizacionRepository.manager.transaction(async (manager) => {
      const tipoRepo = manager.getRepository(TipoPeriodizacion);
      const periodoRepo = manager.getRepository(PeriodoLectivo);

      const tipo = await tipoRepo.findOne({ where: { id } });

      if (!tipo) {
        throw new NotFoundException('Tipo de periodización no encontrado');
      }

      const uso = await this.contarUso(id, periodoRepo);

      if (uso.periodos > 0) {
        throw new ConflictException(
          `No se puede eliminar el tipo de periodización "${tipo.nombre}": está en uso por ${uso.anios} año(s) lectivo(s) ya guardado(s). Esos años conservan su periodización histórica, por eso primero debes asignarles otra periodización antes de eliminar este tipo.`,
        );
      }

      tipo.delete_at = new Date();
      tipo.delete_at_id = userId ?? null;
      tipo.isActive = false;

      return await tipoRepo.save(tipo);
    });
  }

  /** Uso de cada tipo de periodizacion, agrupado por tipo. */
  private async usoAgrupado(): Promise<Map<number, TipoPeriodizacionUso>> {
    const filas = await this.periodoLectivoRepository
      .createQueryBuilder('periodo')
      .select('periodo.tipo_periodizacion_id', 'tipo_id')
      .addSelect('COUNT(*)', 'periodos')
      .addSelect('COUNT(DISTINCT periodo.anio_lectivo_id)', 'anios')
      .where('periodo.tipo_periodizacion_id IS NOT NULL')
      .groupBy('periodo.tipo_periodizacion_id')
      .getRawMany<{ tipo_id: string; periodos: string; anios: string }>();

    return new Map(
      (filas ?? []).map((fila) => [
        Number(fila.tipo_id),
        { periodos: Number(fila.periodos), anios: Number(fila.anios) },
      ]),
    );
  }

  private async contarUso(
    tipoPeriodizacionId: number,
    repo: Repository<PeriodoLectivo> = this.periodoLectivoRepository,
  ): Promise<TipoPeriodizacionUso> {
    const fila = await repo
      .createQueryBuilder('periodo')
      .select('COUNT(*)', 'periodos')
      .addSelect('COUNT(DISTINCT periodo.anio_lectivo_id)', 'anios')
      .where('periodo.tipo_periodizacion_id = :tipoPeriodizacionId', {
        tipoPeriodizacionId,
      })
      .getRawOne<{ periodos: string; anios: string }>();

    return {
      periodos: Number(fila?.periodos ?? 0),
      anios: Number(fila?.anios ?? 0),
    };
  }

  /**
   * Busca por nombre sin distinguir mayusculas ni espacios sobrantes, incluyendo
   * las filas con borrado logico para poder reactivarlas.
   */
  private async buscarPorNombre(nombre: string): Promise<TipoPeriodizacion | undefined> {
    return await this.tipoPeriodizacionRepository
      .createQueryBuilder('tipo')
      .withDeleted()
      .where('LOWER(TRIM(tipo.nombre)) = LOWER(TRIM(:nombre))', { nombre })
      .getOne();
  }

  private normalizarNombre(nombre?: string): string {
    const limpio = (nombre ?? '').trim().replace(/\s+/g, ' ');

    if (!limpio) {
      throw new BadRequestException('El nombre del tipo de periodizacion es obligatorio');
    }

    return limpio;
  }

  private normalizarCantidad(cantidad?: number): number {
    const valor = Number(cantidad);

    if (!Number.isInteger(valor) || valor < 1) {
      throw new BadRequestException(
        'La cantidad de periodos debe ser un numero entero mayor o igual a 1',
      );
    }

    return valor;
  }

  private normalizarPrefijo(prefijo?: string): string | null {
    const limpio = (prefijo ?? '').trim();

    return limpio.length > 0 ? limpio : null;
  }
}
