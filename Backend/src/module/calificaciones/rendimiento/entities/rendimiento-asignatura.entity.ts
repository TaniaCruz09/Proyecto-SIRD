import { Asignatura } from 'src/module/catalogos/entities/asignatura.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { RendimientoGrupo } from './rendimiento-grupo.entity';

/** Detalle por asignatura del reporte de rendimiento de un grupo. */
@Entity({ schema: 'calificaciones', name: 'rendimiento_asignatura' })
export class RendimientoAsignatura {
  @PrimaryGeneratedColumn({ name: 'id', type: 'int4' })
  id?: number;

  @ManyToOne(() => RendimientoGrupo, (rendimiento) => rendimiento.asignaturas, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'rendimiento_id' })
  rendimiento: RendimientoGrupo;

  @ManyToOne(() => Asignatura, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'asignatura_id' })
  asignatura: Asignatura;

  @Column({ name: 'aprobados', type: 'int4', default: 0 })
  aprobados: number;

  @Column({ name: 'aprobados_f', type: 'int4', default: 0 })
  aprobadosF: number;

  @Column({ name: 'reprobados', type: 'int4', default: 0 })
  reprobados: number;

  @Column({ name: 'reprobados_f', type: 'int4', default: 0 })
  reprobadosF: number;

  @Column({ name: 'porcentaje_aprob', type: 'int4', default: 0 })
  porcentajeAprob: number;

  @Column({ name: 'porcentaje_reprob', type: 'int4', default: 0 })
  porcentajeReprob: number;
}
