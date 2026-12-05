/**
 * Regla única de "año lectivo activo" del sistema: solo el año más reciente
 * (mayor `anio_lectivo`, desempate por `id`) queda con `isActive = true`.
 *
 * Vive fuera de los servicios porque hay dos caminos que crean años lectivos y
 * ambos deben aplicar exactamente la misma regla:
 *   1) Catálogo de años lectivos (AnioLectivoService.createAnioLectivo / editAnioLectivo).
 *   2) Clonación del año desde Promoción (PromocionService.clonarEstructura).
 */

export type AnioActivable = {
  id: number;
  anio_lectivo: number;
  isActive: boolean;
};

export type CambioAnioActivo<T extends AnioActivable> = {
  anio: T;
  isActive: boolean;
};

/** Ordena del año más reciente al más antiguo sin mutar el arreglo recibido. */
export function ordenarAniosPorReciente<T extends AnioActivable>(
  anios: T[],
): T[] {
  return [...anios].sort(
    (a, b) => Number(b.anio_lectivo) - Number(a.anio_lectivo) || b.id - a.id,
  );
}

export function anioMasReciente<T extends AnioActivable>(
  anios: T[],
): T | null {
  const [primero] = ordenarAniosPorReciente(anios);
  return primero ?? null;
}

/**
 * Devuelve únicamente las filas cuyo `isActive` no coincide con la regla,
 * junto al valor que deberían tener. Un arreglo vacío significa "ya está bien".
 */
export function calcularCambiosAnioActivo<T extends AnioActivable>(
  anios: T[],
): CambioAnioActivo<T>[] {
  const reciente = anioMasReciente(anios);

  if (!reciente) {
    return [];
  }

  return anios
    .map((anio) => ({ anio, isActive: anio.id === reciente.id }))
    .filter(({ anio, isActive }) => Boolean(anio.isActive) !== isActive);
}
