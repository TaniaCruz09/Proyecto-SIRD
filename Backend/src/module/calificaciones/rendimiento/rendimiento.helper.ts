export interface ConteoPorSexo {
  as: number;
  f: number;
}

export type CategoriaAplazado = 'limpio' | '1a2' | '3mas';

/** Nota mínima para aprobar una asignatura (catálogo: 0-59 = mal rendimiento). */
export const NOTA_MINIMA_APROBATORIA = 60;

/** Una asignatura sin nota cuenta como 0, igual que en la esquela. */
export function esMateriaReprobada(nota: number | null | undefined): boolean {
  const valor = Number(nota);
  return !Number.isFinite(valor) || valor < NOTA_MINIMA_APROBATORIA;
}

/** Porcentaje entero; sin matrícula el resultado es 0. */
export function porcentaje(parte: number, total: number): number {
  if (!total) return 0;
  return Math.round((parte * 100) / total);
}

export function contarPorSexo<T>(
  items: T[],
  esFemenino: (item: T) => boolean,
): ConteoPorSexo {
  let as = 0;
  let f = 0;

  for (const item of items) {
    as += 1;
    if (esFemenino(item)) f += 1;
  }

  return { as, f };
}

/**
 * Clasifica al estudiante según sus materias reprobadas:
 * - limpio: 0 reprobadas
 * - 1a2: de 1 a 2 reprobadas
 * - 3mas: 3 o más reprobadas
 */
export function clasificarAplazado(
  materiasReprobadas: number,
): CategoriaAplazado {
  if (materiasReprobadas <= 0) return 'limpio';
  if (materiasReprobadas <= 2) return '1a2';
  return '3mas';
}

export const VISTA_FINAL = 'FINAL';

export interface NotaVistaFuente {
  cortes: { corteId: number; cuant: number; registrado?: boolean }[];
  periodos: { periodoId: number; cuant: number; cortes: number[] }[];
  final: number;
}

/** Cortes que alimentan la vista seleccionada (corte, período o año). */
export function cortesDeVista(
  asignatura: NotaVistaFuente,
  vista: string,
): number[] {
  if (vista.startsWith('S-')) {
    const periodoId = Number(vista.slice(2));
    return (
      asignatura.periodos.find((periodo) => periodo.periodoId === periodoId)
        ?.cortes ?? []
    );
  }

  if (vista.startsWith('C-')) return [Number(vista.slice(2))];

  return asignatura.cortes.map((corte) => corte.corteId);
}

/**
 * Nota de la asignatura en la vista:
 * - `C-<id>`: nota del corte
 * - `S-<id>`: promedio del período
 * - `FINAL`: nota final del año
 */
export function valorVista(
  asignatura: NotaVistaFuente,
  vista: string,
): number {
  if (vista.startsWith('C-')) {
    const corteId = Number(vista.slice(2));
    return asignatura.cortes.find((corte) => corte.corteId === corteId)?.cuant ?? 0;
  }

  if (vista.startsWith('S-')) {
    const periodoId = Number(vista.slice(2));
    return (
      asignatura.periodos.find((periodo) => periodo.periodoId === periodoId)
        ?.cuant ?? 0
    );
  }

  return asignatura.final;
}

/** Sin al menos una nota capturada en la vista, el reporte se muestra en cero. */
export function vistaTieneNotas(
  asignatura: NotaVistaFuente,
  vista: string,
): boolean {
  const cortes = cortesDeVista(asignatura, vista);

  return asignatura.cortes.some(
    (corte) => corte.registrado && cortes.includes(corte.corteId),
  );
}
