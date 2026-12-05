import { GrupoResumen } from './interfaces/promocion.interfaces';

/**
 * Elige el grupo que se propone por defecto para un estudiante. Prioriza la
 * misma organización escolar (modalidad + turno) y la misma sección, pero no
 * restringe: si no existe un grupo de la misma modalidad, sugiere otro para que
 * el cambio de modalidad siga siendo posible.
 */
export const elegirGrupoSugerido = (
  gruposDisponibles: GrupoResumen[],
  origen: {
    seccionId: number | null
    turno?: string | null
    modalidad?: string | null
  },
): GrupoResumen | null => {
  const normalizar = (valor?: string | null) =>
    (valor ?? "").trim().toLocaleLowerCase()

  const turno = normalizar(origen.turno)
  const modalidad = normalizar(origen.modalidad)

  const esMismaOrganizacion = (grupo: GrupoResumen) =>
    normalizar(grupo.turno) === turno &&
    normalizar(grupo.modalidad) === modalidad
  const esMismaSeccion = (grupo: GrupoResumen) =>
    grupo.seccionId === origen.seccionId

  return (
    gruposDisponibles.find(
      (grupo) => esMismaOrganizacion(grupo) && esMismaSeccion(grupo),
    ) ??
    gruposDisponibles.find(esMismaOrganizacion) ??
    gruposDisponibles.find(esMismaSeccion) ??
    gruposDisponibles[0] ??
    null
  )
};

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
 * Cuando no se puede resolver devuelve `null` junto al motivo; quien llama
 * decide qué hacer (la clonación copia el grupo con su mismo grado).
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
