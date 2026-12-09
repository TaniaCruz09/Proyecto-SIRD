/**
 * Dentro de una organización escolar un grupo se identifica por su grado y su
 * sección, así que solo esa combinación es la que no puede repetirse. El
 * docente guía puede compartirse entre varios grupos.
 */

type GrupoConGradoSeccion = {
  id?: number | null;
  grado?: { id?: number | null } | null;
  seccion?: { id?: number | null } | null;
};

type ConId = { id: number };

/** Clave grado-sección que identifica un grupo. */
export const claveGrupo = (
  gradoId?: number | null,
  seccionId?: number | null,
): string => `${Number(gradoId ?? 0)}-${Number(seccionId ?? 0)}`;

/**
 * Combinaciones grado-sección ya ocupadas por los grupos existentes.
 * `grupoIdExcluido` mantiene libre la combinación del grupo que se está editando.
 */
export function combinacionesOcupadas(
  grupos: GrupoConGradoSeccion[] | null | undefined,
  grupoIdExcluido?: number | null,
): Set<string> {
  const ocupadas = new Set<string>();

  for (const grupo of grupos ?? []) {
    const gradoId = Number(grupo?.grado?.id);
    const seccionId = Number(grupo?.seccion?.id);

    if (!Number.isFinite(gradoId) || !Number.isFinite(seccionId)) {
      continue;
    }

    if (grupoIdExcluido != null && grupo?.id === grupoIdExcluido) {
      continue;
    }

    ocupadas.add(claveGrupo(gradoId, seccionId));
  }

  return ocupadas;
}

/** Grados que todavía tienen al menos una sección libre. */
export function gradosSinOcupar<G extends ConId>(
  grados: G[],
  secciones: ConId[],
  ocupadas: Set<string>,
): G[] {
  if (ocupadas.size === 0 || secciones.length === 0) {
    return grados;
  }

  return grados.filter((grado) =>
    secciones.some((seccion) => !ocupadas.has(claveGrupo(grado.id, seccion.id))),
  );
}

/**
 * Secciones que aún no se han usado con el grado elegido. Sin grado no hay
 * nada que ofrecer: la sección depende siempre del grado.
 */
export function seccionesSinOcupar<S extends ConId>(
  secciones: S[],
  gradoId: number | null | undefined,
  ocupadas: Set<string>,
): S[] {
  const grado = Number(gradoId);

  if (!Number.isFinite(grado) || grado <= 0) {
    return [];
  }

  if (ocupadas.size === 0) {
    return secciones;
  }

  return secciones.filter(
    (seccion) => !ocupadas.has(claveGrupo(grado, seccion.id)),
  );
}
