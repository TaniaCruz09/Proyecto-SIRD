"use client";

import {
  saveProfesion,
  updateProfesion,
} from "@/actions/catalogos/profesionMethods";
import { getNivelesAcademicos } from "@/actions/catalogos/academicLevelMethods";
import { useToast } from "@/hooks/use-toast";
import { NivelAcademico, Profesion } from "@/interfaces";
import Link from "next/link";
import React, { useEffect, useState } from "react";

interface ProfesionFormProps {
  defaultValues?: Profesion | null;
  onSuccess: () => void;
}

export default function ProfesionForm({
  defaultValues,
  onSuccess,
}: ProfesionFormProps) {
  const { toast } = useToast();
  const [profesion, setProfesion] = useState<string>("");
  const [nivelAcademicoId, setNivelAcademicoId] = useState<string>("");
  const [niveles, setNiveles] = useState<NivelAcademico[]>([]);
  const [loadingNiveles, setLoadingNiveles] = useState<boolean>(true);

  const isEdit = Boolean(defaultValues?.id);

  //rellenar los campos si va a editar
  useEffect(() => {
    if (defaultValues) {
      setProfesion(defaultValues.profession || "");
      const nivelId =
        defaultValues.academic_level_id ?? defaultValues.academic_level?.id;
      setNivelAcademicoId(nivelId ? nivelId.toString() : "");
    }
  }, [defaultValues]);

  //cargar el catalogo de niveles academicos disponibles
  useEffect(() => {
    let activo = true;

    const fetchNiveles = async () => {
      try {
        const data: NivelAcademico[] = await getNivelesAcademicos();
        if (activo) setNiveles(data ?? []);
      } catch (error) {
        if (activo) {
          toast({
            title: "No se pudieron cargar los niveles académicos",
            description:
              error instanceof Error
                ? error.message
                : "Verifique la conexión con el servidor.",
            variant: "destructive",
          });
        }
      } finally {
        if (activo) setLoadingNiveles(false);
      }
    };

    fetchNiveles();

    return () => {
      activo = false;
    };
  }, [toast]);

  //funcion que gaurda o edita
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const nombre = profesion.trim();
    if (!nombre) {
      toast({
        title: "Profesión requerida",
        description: "Escriba el nombre de la profesión.",
        variant: "destructive",
      });
      return;
    }

    if (!nivelAcademicoId) {
      toast({
        title: "Nivel académico requerido",
        description: "Seleccione el nivel académico de la profesión.",
        variant: "destructive",
      });
      return;
    }

    const payload = {
      profession: nombre,
      academic_level_id: Number(nivelAcademicoId),
    };

    try {
      if (isEdit && defaultValues?.id) {
        await updateProfesion(defaultValues.id, payload);
        toast({
          title: "Profesión actualizada",
          description: "La profesión se actualizó correctamente.",
          variant: "success",
        });
      } else {
        await saveProfesion(payload);
        toast({
          title: "Profesión creada",
          description: "La profesión se creó correctamente.",
          variant: "success",
        });
      }
      onSuccess();
    } catch (error) {
      toast({
        title: "Error al guardar",
        description:
          error instanceof Error
            ? error.message
            : "No se pudo guardar la profesión.",
        variant: "destructive",
      });
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="w-full max-w-md mx-auto space-y-6 px-2 py-2 text-left animate-fade-in"
    >
      <h2 className="text-2xl font-bold text-center text-indigo-800 mb-4">
        {isEdit ? "✏️ Editar Profesion" : "📘 Agregar Profesion"}
      </h2>

      <div>
        <input
          type="text"
          placeholder="Escriba la profesion"
          value={profesion}
          onChange={(e) => setProfesion(e.target.value)}
          className="w-full p-3 border rounded-2xl border-gray-300 text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-all duration-300 placeholder-gray-400"
          required
        />
      </div>

      <div>
        <label
          htmlFor="nivel-academico"
          className="block text-sm font-semibold text-gray-700 mb-1"
        >
          Nivel académico
        </label>
        <select
          id="nivel-academico"
          value={nivelAcademicoId}
          onChange={(e) => setNivelAcademicoId(e.target.value)}
          disabled={loadingNiveles || niveles.length === 0}
          required
          className="w-full p-3 border rounded-2xl border-gray-300 text-gray-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-all duration-300 disabled:bg-gray-100 disabled:text-gray-500"
        >
          <option value="">
            {loadingNiveles
              ? "Cargando niveles académicos..."
              : "Seleccione un nivel académico"}
          </option>
          {niveles.map((nivel) => (
            <option key={nivel.id} value={nivel.id}>
              {nivel.academicLevel}
            </option>
          ))}
        </select>

        {!loadingNiveles && niveles.length === 0 && (
          <p className="mt-2 text-sm text-amber-700">
            No hay niveles académicos registrados.{" "}
            <Link
              href="/catalogo/nivelAcademico"
              className="font-semibold underline"
            >
              Créelos primero en el catálogo
            </Link>
            .
          </p>
        )}
      </div>

      <div className="flex justify-center">
        <button
          type="submit"
          disabled={loadingNiveles || niveles.length === 0}
          className="px-12 py-3 bg-indigo-500 text-white font-semibold rounded-xl shadow-md hover:bg-indigo-600 hover:shadow-lg transition-all duration-200 disabled:bg-indigo-300 disabled:shadow-none disabled:cursor-not-allowed"
        >
          <span>{isEdit ? "Actualizar" : "Guardar"}</span>
        </button>
      </div>
    </form>
  );
}
