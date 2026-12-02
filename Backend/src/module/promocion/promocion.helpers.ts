import { GrupoResumen } from './interfaces/promocion.interfaces';

/**
 * Elige el grupo que se propone por defecto para un estudiante: el del grado
 * siguiente con la misma sección (Séptimo A -> Octavo A). Si no existe esa
 * sección, usa el primer grupo disponible; si no hay ninguno, no sugiere nada.
 */
export const elegirGrupoSugerido = (
  gruposDisponibles: GrupoResumen[],
  seccionId: number | null,
): GrupoResumen | null =>
  gruposDisponibles.find((grupo) => grupo.seccionId === seccionId) ??
  gruposDisponibles[0] ??
  null;

/** Grado del catálogo con su posición dentro de la secuencia académica. */
export interface GradoConOrden {
  grades: string;
  orden?: number | null;
}

/**
 * Indexa los grados por su `orden` para poder buscar el grado siguiente sin
 * recorrer el arreglo por cada grupo. Se ignoran los grados sin orden y se
 * conserva el primero cuando hay órdenes repetidos.
 */
export const indexarGradosPorOrden = <T extends GradoConOrden>(
  grados: T[],
): Map<number, T> => {
  const indice = new Map<number, T>();

  for (const grado of grados) {
    if (grado.orden === null || grado.orden === undefined) continue;
    if (!indice.has(grado.orden)) indice.set(grado.orden, grado);
  }

  return indice;
};

/**
 * Resuelve el grado siguiente en la secuencia académica (Séptimo -> Octavo).
 * Cuando no se puede resolver devuelve el motivo, para que quien llama reporte
 * el grupo como omitido en lugar de crearlo con el grado equivocado.
 */
export const resolverGradoSiguiente = <T extends GradoConOrden>(
  gradoOrigen: T,
  gradosPorOrden: Map<number, T>,
): { grado: T | null; motivo?: string } => {
  const ordenOrigen = gradoOrigen.orden;

  if (ordenOrigen === null || ordenOrigen === undefined) {
    return {
      grado: null,
      motivo: `El grado ${gradoOrigen.grades} no tiene posición (orden) en la secuencia académica`,
    };
  }

  const siguiente = gradosPorOrden.get(ordenOrigen + 1);

  if (!siguiente) {
    return {
      grado: null,
      motivo: `El grado ${gradoOrigen.grades} es el último de la secuencia académica y no tiene grado siguiente`,
    };
  }

  return { grado: siguiente };
};

/** Etiqueta legible de un grupo: "Octavo A · matutino · Modalidad regular". */
export const etiquetaGrupo = (
  grado?: string | null,
  seccion?: string | null,
  turno?: string | null,
  modalidad?: string | null,
): string =>
  [
    [grado?.trim(), seccion?.trim()].filter(Boolean).join(' '),
    turno?.trim(),
    modalidad?.trim(),
  ]
    .filter(Boolean)
    .join(' · ');
