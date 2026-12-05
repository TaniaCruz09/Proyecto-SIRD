import {
  anioMasReciente,
  calcularCambiosAnioActivo,
  ordenarAniosPorReciente,
} from './anioLectivo-activo.helper';

type AnioPrueba = { id: number; anio_lectivo: number; isActive: boolean };

const crear = (
  id: number,
  anio_lectivo: number,
  isActive: boolean,
): AnioPrueba => ({ id, anio_lectivo, isActive });

describe('anioLectivo-activo.helper', () => {
  describe('ordenarAniosPorReciente', () => {
    it('ordena del año mayor al menor sin mutar el arreglo original', () => {
      const anios = [
        crear(1, 2025, false),
        crear(2, 2027, false),
        crear(3, 2026, true),
      ];

      const ordenados = ordenarAniosPorReciente(anios);

      expect(ordenados.map((a) => a.anio_lectivo)).toEqual([2027, 2026, 2025]);
      expect(anios.map((a) => a.anio_lectivo)).toEqual([2025, 2027, 2026]);
    });

    it('desempata por id descendente cuando repiten año', () => {
      const ordenados = ordenarAniosPorReciente([
        crear(4, 2026, false),
        crear(9, 2026, false),
      ]);

      expect(ordenados.map((a) => a.id)).toEqual([9, 4]);
    });
  });

  describe('anioMasReciente', () => {
    it('devuelve el año de mayor valor', () => {
      const reciente = anioMasReciente([
        crear(1, 2025, true),
        crear(2, 2026, false),
      ]);

      expect(reciente?.anio_lectivo).toBe(2026);
    });

    it('devuelve null sin años', () => {
      expect(anioMasReciente([])).toBeNull();
    });
  });

  describe('calcularCambiosAnioActivo', () => {
    it('desactiva el año anterior cuando el clonado es mayor', () => {
      const cambios = calcularCambiosAnioActivo([
        crear(1, 2025, false),
        crear(2, 2026, true),
        crear(3, 2027, false),
      ]);

      expect(cambios).toEqual([
        { anio: crear(2, 2026, true), isActive: false },
        { anio: crear(3, 2027, false), isActive: true },
      ]);
    });

    it('no propone cambios cuando ya solo el año mayor está activo', () => {
      const cambios = calcularCambiosAnioActivo([
        crear(1, 2025, false),
        crear(2, 2026, true),
      ]);

      expect(cambios).toHaveLength(0);
    });

    it('no activa un año clonado más antiguo que el vigente', () => {
      const cambios = calcularCambiosAnioActivo([
        crear(1, 2024, false),
        crear(2, 2026, true),
      ]);

      expect(cambios).toHaveLength(0);
    });

    it('desactiva varios años activos a la vez y deja solo el mayor', () => {
      const cambios = calcularCambiosAnioActivo([
        crear(1, 2024, true),
        crear(2, 2025, true),
        crear(3, 2026, false),
      ]);

      expect(cambios).toEqual([
        { anio: crear(1, 2024, true), isActive: false },
        { anio: crear(2, 2025, true), isActive: false },
        { anio: crear(3, 2026, false), isActive: true },
      ]);
    });

    it('devuelve arreglo vacío sin años', () => {
      expect(calcularCambiosAnioActivo([])).toHaveLength(0);
    });
  });
});
