"use client";
import { moverEstudianteDeGrupo } from "@/actions/organizacionEscolarMethods/asignacionEstudiantesMethods";
import { getGruposPorAnioYGrado } from "@/actions/organizacionEscolarMethods/GrupoEscolarMethods/GrupoEscolarMethods";
import { useToast } from "@/hooks/use-toast";
import { GrupoEscolar } from "@/interfaces";
import { useEffect, useState } from "react";

interface MoveStudentModalProps {
  onSuccess: () => void;
  gradoId: number
  idAnioLectivo: number;
  estudianteId: number;
  anioLectivo: number
  grupoOrigenId: number
}

export default function MoveStudentToGroupForm({
  onSuccess,
  gradoId,
  idAnioLectivo,
  estudianteId,
  anioLectivo,
  grupoOrigenId
}: MoveStudentModalProps) {
  const [nuevoGrupoId, setNuevoGrupoId] = useState<number | "">("");
  const [grupos, setGrupos] = useState<GrupoEscolar[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {toast} = useToast();

  useEffect(() => {
    const fetchGrupos = async () => {
      try {
        const gruposData = await getGruposPorAnioYGrado(idAnioLectivo, gradoId);
        setGrupos(gruposData);
      } catch (error) {
        /* error ignorado: no se registra en consola */
      }
    };
    fetchGrupos();
  }, [idAnioLectivo, gradoId]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!nuevoGrupoId || nuevoGrupoId === 0) {
      toast({
        title: "Grupo inválido",
        description: "Por favor selecciona un grupo válido.",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const result = await moverEstudianteDeGrupo(estudianteId, grupoOrigenId, nuevoGrupoId as number);

      onSuccess();

      // Las notas de materias que no se dictan en el grupo destino se quedan archivadas
      // en el acta del grupo anterior: se informa para que no parezca que se perdieron.
      const resumen = result?.resumen;
      const partes = ["El estudiante se movió exitosamente al nuevo grupo."];
      if (resumen?.notasMovidas > 0) {
        partes.push(`${resumen.notasMovidas} calificación(es) se trasladaron al nuevo grupo.`);
      }
      if (resumen?.notasEnGrupoAnterior > 0) {
        partes.push(
          `${resumen.notasEnGrupoAnterior} calificación(es) quedaron en el grupo anterior porque esa materia no se dicta en el nuevo grupo.`,
        );
      }
      if (resumen?.advertencia) {
        partes.push(resumen.advertencia);
      }

      toast({
        title: "Estudiante movido",
        description: partes.join(" "),
        variant: "success",
      });
    } catch (error: any) {
      const mensaje = error?.response?.data?.message || error?.message || "Ocurrió un error al mover al estudiante.";
      toast({
        title: "No se pudo mover al estudiante",
        description: mensaje,
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-2 text-left">
      <h2 className="text-xl font-semibold text-center text-gray-700 mb-5">Mover estudiante a otra sección</h2>
      <p className="text-center text-gray-600 mb-6">
        Año lectivo: <span className="font-semibold text-blue-900">{anioLectivo}</span>
      </p>

      <label className="text-left block mt-10 mb-2 text-sm font-medium">
        Selecciona el nuevo grupo:
      </label>
      <select
        className="w-full pl-10 pr-4 py-3 border border-slate-300 rounded-xl text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-transparent transition-all duration-200 bg-slate-50 hover:bg-white mb-10 text-sm"
        value={nuevoGrupoId}
        onChange={(e) => setNuevoGrupoId(e.target.value === "" ? "" : Number(e.target.value))}
        required
      >
        <option value="">-- Seleccionar --</option>
        {grupos.map((grupo) => (
          <option key={grupo.id} value={grupo.id}>
            {`${grupo.grado?.grades ?? "Sin grado"} - ${grupo.seccion.seccion} - ${grupo.organizacionEscolar?.turno?.turno} de ${grupo.organizacionEscolar?.turno?.modalidad?.modalidad}`}
          </option>
        ))}
      </select>

      <div className="flex justify-end gap-2">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-semibold py-3 px-6 rounded-xl shadow-lg hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:shadow-lg flex items-center justify-center gap-2"
        >
          {isSubmitting ? "Moviendo..." : "Confirmar"}
        </button>
      </div>
    </form>
  );
}
