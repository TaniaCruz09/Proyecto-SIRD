import * as moment from 'moment-timezone';
import { User } from 'src/module/auth/entities';
import { Grupos } from 'src/module/organizacionEscolar/entities/grupos.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { RendimientoAsignatura } from './rendimiento-asignatura.entity';

/**
 * Último cálculo guardado del reporte de rendimiento de un grupo.
 * Se recalcula y actualiza cada vez que se consulta el reporte.
 */
@Entity({ schema: 'calificaciones', name: 'rendimiento_grupo' })
@Unique('uq_rendimiento_grupo', ['grupo', 'alcance'])
export class RendimientoGrupo {
  @PrimaryGeneratedColumn({ name: 'id', type: 'int4' })
  id?: number;

  @ManyToOne(() => Grupos, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'grupo_id' })
  grupo: Grupos;

  @OneToMany(
    () => RendimientoAsignatura,
    (asignatura) => asignatura.rendimiento,
    { cascade: true },
  )
  asignaturas?: RendimientoAsignatura[];

  /** Vista guardada: FINAL (año), S-<periodo> (semestre) o C-<corte>. */
  @Column({ name: 'alcance', type: 'varchar', length: 20, default: 'FINAL' })
  alcance: string;

  @Column({ name: 'esquela_head_id', type: 'int4', nullable: true })
  esquelaHeadId: number | null;

  // Matrícula inicial: todos los estudiantes del grupo, sin importar el estado
  @Column({ name: 'matricula_inicial', type: 'int4', default: 0 })
  matriculaInicial: number;

  @Column({ name: 'matricula_inicial_f', type: 'int4', default: 0 })
  matriculaInicialF: number;

  // Matrícula actual: solo estudiantes activos
  @Column({ name: 'matricula_actual', type: 'int4', default: 0 })
  matriculaActual: number;

  @Column({ name: 'matricula_actual_f', type: 'int4', default: 0 })
  matriculaActualF: number;

  // Aprobados en limpio: estudiantes activos sin materias reprobadas
  @Column({ name: 'aprobados_limpio', type: 'int4', default: 0 })
  aprobadosLimpio: number;

  @Column({ name: 'aprobados_limpio_f', type: 'int4', default: 0 })
  aprobadosLimpioF: number;

  // Aplazados de 1 a 2 materias
  @Column({ name: 'aplazados_1_2', type: 'int4', default: 0 })
  aplazados1a2: number;

  @Column({ name: 'aplazados_1_2_f', type: 'int4', default: 0 })
  aplazados1a2F: number;

  // Aplazados de 3 materias o más
  @Column({ name: 'aplazados_3_mas', type: 'int4', default: 0 })
  aplazados3mas: number;

  @Column({ name: 'aplazados_3_mas_f', type: 'int4', default: 0 })
  aplazados3masF: number;

  // Porcentajes ya calculados (enteros)
  @Column({ name: 'retencion', type: 'int4', default: 0 })
  retencion: number;

  @Column({ name: 'retencion_f', type: 'int4', default: 0 })
  retencionF: number;

  @Column({ name: 'porcentaje_aprob', type: 'int4', default: 0 })
  porcentajeAprob: number;

  @Column({ name: 'porcentaje_aprob_f', type: 'int4', default: 0 })
  porcentajeAprobF: number;

  @Column({ name: 'user_create_id', type: 'int4', nullable: true })
  user_create_id: number;

  @CreateDateColumn({
    name: 'created_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
    transformer: {
      to: (value: Date) => value,
      from: (value: Date) =>
        moment(value).tz('America/Managua').format('YYYY-MM-DD hh:mm A'),
    },
  })
  created_at: Date;

  @UpdateDateColumn({
    name: 'update_at',
    type: 'timestamp',
    onUpdate: 'CURRENT_TIMESTAMP',
    transformer: {
      to: (value: Date) => value,
      from: (value: Date) =>
        moment(value).tz('America/Managua').format('YYYY-MM-DD hh:mm A'),
    },
  })
  update_at: Date;

  @Column({ name: 'user_update_id', type: 'int4', nullable: true })
  user_update_id: number;

  @ManyToOne(() => User, (user) => user.id)
  @JoinColumn({ name: 'user_create_id' })
  user_create: User;

  @ManyToOne(() => User, (user) => user.id)
  @JoinColumn({ name: 'user_update_id' })
  user_update: User;
}
