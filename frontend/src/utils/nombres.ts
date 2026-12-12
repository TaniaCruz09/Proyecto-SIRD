interface PartesNombre {
  nombres?: string | null;
  apellido_paterno?: string | null;
  apellido_materno?: string | null;
}

/** Une nombres y apellidos ignorando las partes nulas o vacías. */
export const nombreCompleto = ({
  nombres,
  apellido_paterno,
  apellido_materno,
}: PartesNombre): string =>
  [nombres, apellido_paterno, apellido_materno]
    .map((parte) => parte?.trim())
    .filter(Boolean)
    .join(" ");
