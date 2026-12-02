export interface TipoPeriodizacion {
  id: number;
  nombre: string;
  cantidad_periodos: number;
  prefijo_abreviatura?: string;
  isActive?: boolean;
  /** Cantidad de periodos lectivos (de anios lectivos guardados) que usan este tipo. */
  periodos_en_uso?: number;
  /** Cantidad de anios lectivos distintos que usan este tipo. */
  anios_en_uso?: number;
}

export interface TipoPeriodizacionPayload {
  nombre: string;
  cantidad_periodos: number;
  prefijo_abreviatura?: string;
  isActive?: boolean;
}
