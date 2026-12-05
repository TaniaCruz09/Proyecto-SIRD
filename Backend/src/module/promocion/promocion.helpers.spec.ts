import { GrupoResumen } from './interfaces/promocion.interfaces';
import {
  elegirGrupoSugerido,
  etiquetaGrupo,
  indexarGradosPorOrden,
  resolverGradoSiguiente,
} from './promocion.helpers';

const grupo = (
  id: number,
  seccionId: number | null,
  seccion: string,
  turno = 'matutino',
  modalidad = 'Modalidad regular',
): GrupoResumen => ({
  id,
  label: `${seccion}`,
  gradoId: 2,
  grado: 'Octavo',
  ordenGrado: 2,
  seccionId,
  seccion,
  turno,
  modalidad,
});

describe('promocion helpers', () => {
  describe('elegirGrupoSugerido', () => {
    const disponibles = [grupo(10, 1, 'A'), grupo(11, 2, 'B')];

    it('elige el grupo de la misma sección', () => {
      expect(elegirGrupoSugerido(disponibles, { seccionId: 2 })?.id).toBe(11);
    });

    it('usa el primer grupo cuando no existe la misma sección', () => {
      expect(elegirGrupoSugerido(disponibles, { seccionId: 3 })?.id).toBe(10);
    });

    it('no sugiere nada si no hay grupos disponibles', () => {
      expect(elegirGrupoSugerido([], { seccionId: 1 })).toBeNull();
    });

    it('prioriza la misma modalidad y turno sobre la misma sección', () => {
      const destinos = [
        grupo(20, 1, 'A', 'sabatino', 'Jóvenes y adultos'),
        grupo(21, 2, 'B', 'matutino', 'Modalidad regular'),
      ];

      const sugerido = elegirGrupoSugerido(destinos, {
        seccionId: 1,
        turno: 'matutino',
        modalidad: 'Modalidad regular',
      });

      expect(sugerido?.id).toBe(21);
    });

    it('prefiere misma modalidad, turno y sección cuando existe', () => {
      const destinos = [
        grupo(20, 1, 'A', 'matutino', 'Jóvenes y adultos'),
        grupo(21, 1, 'A', 'matutino', 'Modalidad regular'),
        grupo(22, 2, 'B', 'matutino', 'Modalidad regular'),
      ];

      const sugerido = elegirGrupoSugerido(destinos, {
        seccionId: 1,
        turno: 'matutino',
        modalidad: 'Modalidad regular',
      });

      expect(sugerido?.id).toBe(21);
    });

    it('sugiere otra modalidad cuando no hay grupos de la misma', () => {
      const destinos = [grupo(20, 1, 'A', 'sabatino', 'Jóvenes y adultos')];

      const sugerido = elegirGrupoSugerido(destinos, {
        seccionId: 1,
        turno: 'matutino',
        modalidad: 'Modalidad regular',
      });

      expect(sugerido?.id).toBe(20);
    });
  });

  describe('etiquetaGrupo', () => {
    it('incluye turno y modalidad cuando existen', () => {
      expect(etiquetaGrupo('Octavo', 'A', 'matutino', 'Modalidad regular')).toBe(
        'Octavo A · matutino · Modalidad regular',
      );
    });

    it('omite la modalidad cuando no existe', () => {
      expect(etiquetaGrupo('Octavo', 'A', 'matutino')).toBe('Octavo A · matutino');
    });

    it('omite turno y modalidad cuando no existen', () => {
      expect(etiquetaGrupo('Octavo', 'A')).toBe('Octavo A');
    });

    it('recorta los espacios sobrantes que traen los catálogos', () => {
      expect(etiquetaGrupo('Octavo', 'A', ' matutino', 'Modalidad regular ')).toBe(
        'Octavo A · matutino · Modalidad regular',
      );
    });
  });

  describe('resolverGradoSiguiente', () => {
    const grado = (grades: string, orden: number | null) => ({ grades, orden });

    const secuencia = [
      grado('Séptimo', 1),
      grado('Octavo', 2),
      grado('Noveno', 3),
      grado('Décimo', 4),
    ];

    const porOrden = indexarGradosPorOrden(secuencia);

    it('devuelve el grado inmediatamente superior, no el mismo', () => {
      const resultado = resolverGradoSiguiente(grado('Séptimo', 1), porOrden);

      expect(resultado.grado?.grades).toBe('Octavo');
      expect(resultado.motivo).toBeUndefined();
    });

    it('recorre toda la secuencia sin saltos', () => {
      expect(resolverGradoSiguiente(grado('Octavo', 2), porOrden).grado?.grades).toBe(
        'Noveno',
      );
      expect(resolverGradoSiguiente(grado('Noveno', 3), porOrden).grado?.grades).toBe(
        'Décimo',
      );
    });

    it('no resuelve grado para el último de la secuencia y explica el motivo', () => {
      const resultado = resolverGradoSiguiente(grado('Décimo', 4), porOrden);

      expect(resultado.grado).toBeNull();
      expect(resultado.motivo).toContain('último de la secuencia');
    });

    it('rechaza grados sin orden configurado en lugar de inventar uno', () => {
      const resultado = resolverGradoSiguiente(grado('Once', null), porOrden);

      expect(resultado.grado).toBeNull();
      expect(resultado.motivo).toContain('no tiene posición (orden)');
    });

    it('ignora los grados sin orden al indexar y conserva el primero repetido', () => {
      const indice = indexarGradosPorOrden([
        grado('Sin orden', null),
        grado('Octavo', 2),
        grado('Octavo duplicado', 2),
      ]);

      expect(indice.size).toBe(1);
      expect(indice.get(2)?.grades).toBe('Octavo');
      expect(indice.has(1)).toBe(false);
    });
  });
});