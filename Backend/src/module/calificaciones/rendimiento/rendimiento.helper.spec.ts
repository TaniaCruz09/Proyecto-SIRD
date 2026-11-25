import {
  clasificarAplazado,
  contarPorSexo,
  esMateriaReprobada,
  porcentaje,
  valorVista,
  vistaTieneNotas,
} from './rendimiento.helper';

const ASIGNATURA = {
  cortes: [
    { corteId: 1, cuant: 56, registrado: true },
    { corteId: 2, cuant: 100, registrado: true },
    { corteId: 3, cuant: 0, registrado: false },
  ],
  periodos: [
    { periodoId: 5, cuant: 78, cortes: [1, 2] },
    { periodoId: 6, cuant: 0, cortes: [3] },
  ],
  final: 39,
};

describe('rendimiento.helper', () => {
  describe('esMateriaReprobada', () => {
    it('reprueba por debajo de 60 y aprueba desde 60', () => {
      expect(esMateriaReprobada(59)).toBe(true);
      expect(esMateriaReprobada(60)).toBe(false);
      expect(esMateriaReprobada(100)).toBe(false);
    });

    it('una nota ausente cuenta como reprobada', () => {
      expect(esMateriaReprobada(null)).toBe(true);
      expect(esMateriaReprobada(undefined)).toBe(true);
      expect(esMateriaReprobada(Number.NaN)).toBe(true);
    });
  });

  describe('porcentaje', () => {
    it('redondea el porcentaje', () => {
      expect(porcentaje(23, 37)).toBe(62);
      expect(porcentaje(17, 23)).toBe(74);
      expect(porcentaje(9, 23)).toBe(39);
    });

    it('devuelve 0 cuando no hay base', () => {
      expect(porcentaje(0, 0)).toBe(0);
      expect(porcentaje(5, 0)).toBe(0);
    });
  });

  describe('contarPorSexo', () => {
    it('separa el total y las femeninas', () => {
      const estudiantes = [
        { id: 1, femenino: true },
        { id: 2, femenino: false },
        { id: 3, femenino: true },
      ];

      expect(contarPorSexo(estudiantes, (e) => e.femenino)).toEqual({
        as: 3,
        f: 2,
      });
    });

    it('devuelve ceros sin estudiantes', () => {
      expect(contarPorSexo([], () => true)).toEqual({ as: 0, f: 0 });
    });
  });

  describe('valorVista', () => {
    it('devuelve la nota del corte, del período o la final', () => {
      expect(valorVista(ASIGNATURA, 'C-1')).toBe(56);
      expect(valorVista(ASIGNATURA, 'C-2')).toBe(100);
      expect(valorVista(ASIGNATURA, 'C-3')).toBe(0);
      expect(valorVista(ASIGNATURA, 'S-5')).toBe(78);
      expect(valorVista(ASIGNATURA, 'S-6')).toBe(0);
      expect(valorVista(ASIGNATURA, 'FINAL')).toBe(39);
    });

    it('devuelve 0 cuando el corte o período no existe', () => {
      expect(valorVista(ASIGNATURA, 'C-99')).toBe(0);
      expect(valorVista(ASIGNATURA, 'S-99')).toBe(0);
    });
  });

  describe('vistaTieneNotas', () => {
    it('solo cuenta los cortes capturados de la vista', () => {
      expect(vistaTieneNotas(ASIGNATURA, 'C-1')).toBe(true);
      expect(vistaTieneNotas(ASIGNATURA, 'C-3')).toBe(false);
      expect(vistaTieneNotas(ASIGNATURA, 'S-5')).toBe(true);
      expect(vistaTieneNotas(ASIGNATURA, 'S-6')).toBe(false);
    });
  });

  describe('clasificarAplazado', () => {
    it('separa limpio, de 1 a 2 y de 3 o más', () => {
      expect(clasificarAplazado(0)).toBe('limpio');
      expect(clasificarAplazado(1)).toBe('1a2');
      expect(clasificarAplazado(2)).toBe('1a2');
      expect(clasificarAplazado(3)).toBe('3mas');
      expect(clasificarAplazado(8)).toBe('3mas');
    });
  });
});
