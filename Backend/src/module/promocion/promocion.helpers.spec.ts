import { GrupoResumen } from './interfaces/promocion.interfaces';
import {
  elegirGrupoSugerido,
  etiquetaGrupo,
  indexarGradosPorOrden,
  resolverGradoSiguiente,
} from './promocion.helpers';

const grupo = (id: number, seccionId: number | null, seccion: string): GrupoResumen => ({
  id,
  label: `${seccion}`,
  gradoId: 2,
  grado: 'Octavo',
  ordenGrado: 2,
  seccionId,
  seccion,
  turno: 'matutino',
  modalidad: 'Modalidad regular',
});

describe('promocion helpers', () => {
  describe('elegirGrupoSugerido', () => {
    const disponibles = [grupo(10, 1, 'A'), grupo(11, 2, 'B')];

    it('elige el grupo de la misma sección', () => {
      expect(elegirGrupoSugerido(disponibles, 2)?.id).toBe(11);
    });

    it('usa el primer grupo cuando no existe la misma sección', () => {
      expect(elegirGrupoSugerido(disponibles, 3)?.id).toBe(10);
    });

    it('no sugiere nada si no hay grupos disponibles', () => {
      expect(elegirGrupoSugerido([], 1)).toBeNull();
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