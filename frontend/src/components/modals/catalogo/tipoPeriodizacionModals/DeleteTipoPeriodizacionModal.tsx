"use client";

import BtnDelete from "@/components/Buttons/BtnDelete";
import React, { useState } from "react";
import ConfirmDeletModal from "../../modalConfirmDeletion";
import { deleteTipoPeriodizacion } from "@/actions/catalogos/tipoPeriodizacionMethods";
import { useToast } from "@/hooks/use-toast";

interface DeleteTipoPeriodizacionModalProps {
  idEliminar: number;
  nombre?: string;
  aniosEnUso?: number;
  periodosEnUso?: number;
  fetchTiposPeriodizacion: () => Promise<void>;
}

export default function DeleteTipoPeriodizacionModal({
  idEliminar,
  nombre,
  aniosEnUso = 0,
  periodosEnUso = 0,
  fetchTiposPeriodizacion,
}: DeleteTipoPeriodizacionModalProps) {
  const { toast } = useToast();
  const [itemToDelete, setItemToDelete] = useState<number | null>(null);
  const [showConfirm, setShowConfirm] = useState<boolean>(false);

  // Un tipo en uso define la periodización de años lectivos ya guardados. El botón
  // queda habilitado siempre y aquí se explica el motivo con un toast, en lugar de
  // mostrar un botón deshabilitado que el usuario no sabe interpretar.
  const enUso = aniosEnUso > 0 || periodosEnUso > 0;
  const detalleUso =
    aniosEnUso > 0
      ? `por ${aniosEnUso} año(s) lectivo(s) ya guardado(s)`
      : "por años lectivos ya guardados";

  const handleDeleteClick = (id: number) => {
    if (enUso) {
      toast({
        title: "No se puede eliminar",
        description: `El tipo de periodización "${nombre ?? "seleccionado"}" está en uso ${detalleUso} y no se puede eliminar mientras lo usen.`,
        variant: "destructive",
      });
      return;
    }

    setItemToDelete(id);
    setShowConfirm(true);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;

    try {
      await deleteTipoPeriodizacion(itemToDelete);
      await fetchTiposPeriodizacion();
      toast({
        title: "Registro eliminado",
        description: "El tipo de periodo se retiro del catalogo.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "No se pudo eliminar",
        description: error instanceof Error ? error.message : "Ocurrio un error inesperado.",
        variant: "destructive",
      });
    } finally {
      setShowConfirm(false);
      setItemToDelete(null);
    }
  };

  return (
    <div>
      <BtnDelete
        onClick={() => handleDeleteClick(idEliminar)}
        title={`Eliminar ${nombre ?? "tipo de periodo"}`}
      />
      <ConfirmDeletModal
        onshow={showConfirm}
        onCancel={() => setShowConfirm(false)}
        onConfirm={confirmDelete}
        title={`¿Eliminar ${nombre ?? "este tipo de periodo"}?`}
        description="Se retira del catálogo con borrado lógico: los años lectivos que ya lo usan conservan su periodización. Si lo necesitas de nuevo, crea un tipo con el mismo nombre y se reactiva el mismo registro."
      />
    </div>
  );
}
