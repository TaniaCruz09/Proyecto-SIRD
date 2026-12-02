import { saveGrado, updateGrado } from "@/actions/catalogos/gradoMethods";
import { useToast } from "@/hooks/use-toast";
import { Grado } from "@/interfaces";
import React, { useEffect, useState } from "react";

interface GradoFormProps {
  defaultValues?: Grado | null;
  onSuccess: () => void;
}

export default function GradoForm({
  defaultValues,
  onSuccess,
}: GradoFormProps) {
  const { toast } = useToast();
  const [grado, setGrado] = useState<string>("");
  const [orden, setOrden] = useState<string>("");

  const isEdit = Boolean(defaultValues?.id);

  //rellenar los campos si va a editar
  useEffect(() => {
    if (defaultValues) {
      setGrado(defaultValues.grades || "");
      setOrden(defaultValues.orden != null ? String(defaultValues.orden) : "");
    }
  }, [defaultValues]);

  //funcion que gaurda o edita
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // La secuencia es opcional: si se deja vacía el servidor la asigna al
    // final. Si se escribe, tiene que ser un entero positivo.
    const secuencia = orden.trim() === "" ? undefined : Number(orden);

    if (
      secuencia !== undefined &&
      (!Number.isInteger(secuencia) || secuencia < 1)
    ) {
      toast({
        title: "Secuencia inválida",
        description: "La secuencia debe ser un número entero mayor o igual a 1.",
        variant: "destructive",
      });
      return;
    }

    try {
      if (isEdit && defaultValues?.id) {
        await updateGrado(defaultValues.id, { grades: grado, orden: secuencia })
        toast({
          title: "Registro actualizado",
          description: "El grado se actualizo correctamente.",
          variant: "success",
        });
      } else {
        await saveGrado({ grades: grado, orden: secuencia })
        toast({
          title: "Registro guardado",
          description: "El grado se guardo correctamente.",
          variant: "success",
        });
      }
      onSuccess();

    } catch (error) {
      // El servidor rechaza secuencias repetidas: hay que mostrarlo para que
      // el usuario sepa qué corregir en lugar de dejar el formulario mudo.
      toast({
        title: "No se pudo guardar el grado",
        description:
          error instanceof Error
            ? error.message
            : "Ocurrió un error al guardar el grado.",
        variant: "destructive",
      });
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
       className="w-full max-w-md mx-auto space-y-6 px-2 py-2 text-left animate-fade-in"
    >
      <h2 className="text-2xl font-bold text-center text-indigo-800 mb-4">
        {isEdit ? "✏️ Editar Grado" : "📘 Agregar Grado"}
      </h2>

      <div>
        <input
          type="text"
          placeholder="Escriba el grado"
          value={grado}
          onChange={(e) => setGrado(e.target.value)}
          className="w-full p-3 border rounded-2xl border-gray-300 text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-all duration-300 placeholder-gray-400"
          required
        />
      </div>

      <div>
        <label
          htmlFor="orden-grado"
          className="block mb-1 text-sm font-medium text-gray-700"
        >
          Secuencia académica
        </label>
        <input
          id="orden-grado"
          type="number"
          min={1}
          step={1}
          inputMode="numeric"
          placeholder="Ej. 1 para el primer grado"
          value={orden}
          onChange={(e) => setOrden(e.target.value)}
          className="w-full p-3 border rounded-2xl border-gray-300 text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-all duration-300 placeholder-gray-400"
        />
        <p className="mt-1 text-xs text-gray-500">
          Define el orden de promoción: el grado siguiente se calcula con esta
          secuencia + 1. Si la dejas vacía se asigna al final.
        </p>
      </div>

      <div className="flex justify-center">
        <button
          type="submit"
          className="px-12 py-3 bg-indigo-500 text-white font-semibold rounded-xl shadow-md hover:bg-indigo-600 hover:shadow-lg transition-all duration-200"
        >
          <span>
            {isEdit ? "Actualizar" : "Guardar"}
          </span>
        </button>
      </div>
    </form>
  );
}
