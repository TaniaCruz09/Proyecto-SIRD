/**
 * Color estable por modalidad educativa. Se usa para pintar los destinos de la
 * promoción y distinguir de un vistazo la modalidad regular de jóvenes y adultos.
 */
export interface ColorModalidad {
  /** Color del punto indicador. */
  base: string
  /** Color del texto legible sobre fondo claro. */
  texto: string
  /** Fondo suave de la etiqueta. */
  fondo: string
  /** Borde suave de la etiqueta. */
  borde: string
}

const SIN_MODALIDAD: ColorModalidad = {
  base: "#94a3b8",
  texto: "#475569",
  fondo: "#f8fafc",
  borde: "#e2e8f0",
}

/** Tonos fijos para las modalidades conocidas; el resto se reparte por hash. */
const TONOS_CONOCIDOS: Record<string, number> = {
  regular: 145,
  "modalidad regular": 145,
  "jovenes y adultos": 265,
  "educacion de adultos": 265,
  tecnico: 30,
  bilingue: 200,
  "modalidad bilingue": 200,
}

const normalizar = (modalidad: string): string =>
  modalidad
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()

const tonoModalidad = (nombre: string): number => {
  const conocido = TONOS_CONOCIDOS[normalizar(nombre)]
  if (conocido !== undefined) return conocido

  let hash = 5381
  for (const caracter of normalizar(nombre)) {
    hash = ((hash << 5) + hash + caracter.charCodeAt(0)) >>> 0
  }

  return (hash * 47) % 360
}

/** Paleta de la modalidad, con un gris neutro cuando el grupo no la define. */
export function colorModalidad(modalidad?: string | null): ColorModalidad {
  const nombre = modalidad?.trim()
  if (!nombre) return SIN_MODALIDAD

  const tono = tonoModalidad(nombre)

  return {
    base: `hsl(${tono} 62% 45%)`,
    texto: `hsl(${tono} 62% 30%)`,
    fondo: `hsl(${tono} 75% 96%)`,
    borde: `hsl(${tono} 62% 82%)`,
  }
}

/** Nombre visible de la modalidad, incluso cuando el grupo no la tiene. */
export function etiquetaModalidad(modalidad?: string | null): string {
  return modalidad?.trim() || "Sin modalidad"
}
