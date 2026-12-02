"use client"

import React, { useEffect, useState } from "react"
import EstudianteRow from "./EstudianteRow"
import { getEsquelaRowByEstudianteAndAnio } from "@/actions/calificaciones/esquelasRowsMethods/esquelasRowsMethods"

export default function ListaEstudiantes({
    estudiantes,
    asignatura,
    corteActivo,
    guardando,
    getInitials,
    anioLectivo,
    handleGuardarIndividual,
    handleEliminarNota,
    isAnioActivo,
    isCorteEditable,
    corteBloqueadoMensaje,
}: any) {
    const [notasBD, setNotasBD] = useState<{ [estId: number]: any }>({})

    useEffect(() => {
        async function fetchNotas() {
            const allNotas: { [estId: number]: any } = {}
            for (const est of estudiantes) {
                try {
                    const rows = await getEsquelaRowByEstudianteAndAnio(est.id, anioLectivo)
                    allNotas[est.id] = rows // guardar todas las notas por estudiante
                } catch (error) {
                    /* error ignorado: no se registra en consola */
                }
            }
            setNotasBD(allNotas)
        }

        fetchNotas()
    }, [estudiantes, anioLectivo])

    return (
        <div className="space-y-4">
            <div className="hidden md:grid md:grid-cols-12 gap-4 pb-3 border-b font-semibold text-sm text-muted-foreground">
                <div className="col-span-1 text-center">Foto</div>
                <div className="col-span-4">Nombre Completo</div>
                <div className="col-span-2">Código</div>
                <div className="col-span-1 text-center">Sexo</div>
                <div className="col-span-4">Calificación</div>
            </div>

            {/* Leyenda de colores de la fila según la nota */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm border border-red-300 bg-red-100" aria-hidden="true" />
                    Menos de 60
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm border border-blue-300 bg-blue-100" aria-hidden="true" />
                    De 60 a 89
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm border border-emerald-300 bg-emerald-100" aria-hidden="true" />
                    De 90 a 100
                </span>
            </div>

            {estudiantes.map((est: any) => (
                <EstudianteRow
                    key={est.id}
                    estudiante={est}
                    asignaturaId={asignatura.id}
                    corteActivo={corteActivo}
                    guardando={guardando}
                    getInitials={getInitials}
                    onGuardar={handleGuardarIndividual}                    onEliminar={handleEliminarNota}                    notaBD={notasBD[est.id]?.find(
                        (r: any) =>
                            r?.asignatura?.id === asignatura.id &&
                            r?.corte?.id === corteActivo
                    )}
                    isAnioActivo={isAnioActivo}
                    isCorteEditable={isCorteEditable}
                    corteBloqueadoMensaje={corteBloqueadoMensaje}
                />
            ))}
        </div>
    )
}
