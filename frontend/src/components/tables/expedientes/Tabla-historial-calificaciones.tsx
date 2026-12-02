"use client"

import { useMemo, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import Pagination from "@/components/paginacion/paginacion"
import { ChevronDown, ChevronRight, GraduationCap, Info } from "lucide-react"
import { cn } from "@/lib/utils"
import type { HistorialCalificacion } from "@/interfaces/calificaciones/EsquelaRow"

/* ------------------------------------------------------------------ */
/* Modelo del boletín                                                  */
/* ------------------------------------------------------------------ */

interface CorteBoletin {
    id: number
    abreviatura: string
    nombre: string
    orden: number
}

interface NotaCelda {
    nota: number | null
    cualitativa: string | null
}

interface MateriaBoletin {
    asignaturaId: number
    asignatura: string
    /** Notas indexadas por id de corte. */
    notas: Record<number, NotaCelda>
    promedio: number | null
}

interface GrupoBoletin {
    key: string
    grupoNombre: string
    enGrupoActual: boolean
    materias: MateriaBoletin[]
    promedio: number | null
}

interface AnioBoletin {
    anio: number | null
    cortes: CorteBoletin[]
    grupos: GrupoBoletin[]
    totalNotas: number
}

/* ------------------------------------------------------------------ */
/* Paginación del boletín                                              */
/* ------------------------------------------------------------------ */

/** Una fila del boletín = una materia dentro de un grupo de un año lectivo. */
interface FilaBoletin {
    anio: number | null
    grupoKey: string
    grupoNombre: string
    enGrupoActual: boolean
    cortes: CorteBoletin[]
    materia: MateriaBoletin
    /** Promedio y tamaño del grupo completo (no de la página). */
    promedioGrupo: number | null
    materiasEnGrupo: number
    totalNotasAnio: number
}

/** Tramo contiguo de filas que pertenecen al mismo grupo, para dibujar una sola tabla. */
interface SeccionBoletin {
    key: string
    anio: number | null
    grupoNombre: string
    enGrupoActual: boolean
    cortes: CorteBoletin[]
    materias: MateriaBoletin[]
    promedioGrupo: number | null
    materiasEnGrupo: number
    totalNotasAnio: number
}

const FILAS_POR_PAGINA_INICIAL = 5
const OPCIONES_FILAS_POR_PAGINA = [5, 10, 20]

/**
 * Aplana año → grupo → materia en una sola lista ordenada, que es la unidad
 * que se pagina (una fila = una materia). Así el alto de la tarjeta es estable.
 */
function aplanarBoletin(boletines: AnioBoletin[]): FilaBoletin[] {
    const filas: FilaBoletin[] = []

    boletines.forEach((boletin) => {
        boletin.grupos.forEach((grupo) => {
            grupo.materias.forEach((materia) => {
                filas.push({
                    anio: boletin.anio,
                    grupoKey: grupo.key,
                    grupoNombre: grupo.grupoNombre,
                    enGrupoActual: grupo.enGrupoActual,
                    cortes: boletin.cortes,
                    materia,
                    promedioGrupo: grupo.promedio,
                    materiasEnGrupo: grupo.materias.length,
                    totalNotasAnio: boletin.totalNotas,
                })
            })
        })
    })

    return filas
}

/** Vuelve a agrupar las filas de la página actual en secciones (una tabla por grupo). */
function agruparPagina(filas: FilaBoletin[]): SeccionBoletin[] {
    const secciones: SeccionBoletin[] = []

    filas.forEach((fila) => {
        const key = `${fila.anio ?? "sin-anio"}-${fila.grupoKey}`
        const ultima = secciones[secciones.length - 1]

        if (ultima && ultima.key === key) {
            ultima.materias.push(fila.materia)
            return
        }

        secciones.push({
            key,
            anio: fila.anio,
            grupoNombre: fila.grupoNombre,
            enGrupoActual: fila.enGrupoActual,
            cortes: fila.cortes,
            materias: [fila.materia],
            promedioGrupo: fila.promedioGrupo,
            materiasEnGrupo: fila.materiasEnGrupo,
            totalNotasAnio: fila.totalNotasAnio,
        })
    })

    return secciones
}

function promedioDe(valores: number[]): number | null {
    if (valores.length === 0) return null
    return valores.reduce((acc, v) => acc + v, 0) / valores.length
}

function formatearNota(valor: number | null): string {
    if (valor === null || Number.isNaN(valor)) return "—"
    return Number.isInteger(valor) ? String(valor) : valor.toFixed(1)
}

/**
 * Convierte la lista plana de notas (una fila por materia + corte) en un boletín:
 * año lectivo → grupo → materia, con los cortes como columnas y el promedio calculado
 * solo sobre los cortes que tienen nota registrada.
 */
function construirBoletin(notas: HistorialCalificacion[]): AnioBoletin[] {
    const anios = new Map<
        number,
        {
            cortes: Map<number, CorteBoletin>
            grupos: Map<string, { enGrupoActual: boolean; grupoNombre: string; materias: Map<number, MateriaBoletin> }>
            totalNotas: number
        }
    >()

    notas.forEach((nota) => {
        const anio = nota.anioLectivo ?? 0

        if (!anios.has(anio)) {
            anios.set(anio, { cortes: new Map(), grupos: new Map(), totalNotas: 0 })
        }
        const bloqueAnio = anios.get(anio)!
        bloqueAnio.totalNotas += 1

        const corteId = nota.corte?.id ?? 0
        if (!bloqueAnio.cortes.has(corteId)) {
            bloqueAnio.cortes.set(corteId, {
                id: corteId,
                abreviatura: nota.corte?.abreviatura ?? nota.corte?.corte ?? "—",
                nombre: nota.corte?.corte ?? "Sin corte",
                orden: nota.corte?.orden ?? corteId,
            })
        }

        /* El grupo de la nota: `grupoId` lo resuelve el backend desde el acta (esquela head).
           `enGrupoActual = false` significa que la nota quedó archivada en el acta de otro grupo. */
        const grupoKey = `${nota.grupoId ?? "sin-grupo"}`
        if (!bloqueAnio.grupos.has(grupoKey)) {
            bloqueAnio.grupos.set(grupoKey, {
                enGrupoActual: nota.enGrupoActual,
                grupoNombre: nota.grupoNombre || "Grupo no identificado",
                materias: new Map(),
            })
        }
        const bloqueGrupo = bloqueAnio.grupos.get(grupoKey)!

        const asignaturaId = nota.asignatura?.id ?? 0
        if (!bloqueGrupo.materias.has(asignaturaId)) {
            bloqueGrupo.materias.set(asignaturaId, {
                asignaturaId,
                asignatura: nota.asignatura?.asignatura ?? "Sin asignatura",
                notas: {},
                promedio: null,
            })
        }
        const materia = bloqueGrupo.materias.get(asignaturaId)!

        materia.notas[corteId] = {
            nota: nota.notaCuantitativa ?? null,
            cualitativa: nota.notaCualitativa?.abreviatura ?? null,
        }
    })

    const resultado: AnioBoletin[] = []

    anios.forEach((bloqueAnio, anio) => {
        const cortes = Array.from(bloqueAnio.cortes.values()).sort(
            (a, b) => a.orden - b.orden || a.id - b.id
        )

        const grupos: GrupoBoletin[] = Array.from(bloqueAnio.grupos.entries()).map(
            ([key, bloqueGrupo]) => {
                const materias = Array.from(bloqueGrupo.materias.values())
                    .map((materia) => ({
                        ...materia,
                        promedio: promedioDe(
                            cortes
                                .map((corte) => materia.notas[corte.id]?.nota)
                                .filter((valor): valor is number => typeof valor === "number")
                        ),
                    }))
                    .sort((a, b) => a.asignatura.localeCompare(b.asignatura, "es"))

                return {
                    key,
                    grupoNombre: bloqueGrupo.grupoNombre,
                    enGrupoActual: bloqueGrupo.enGrupoActual,
                    materias,
                    promedio: promedioDe(
                        materias
                            .map((materia) => materia.promedio)
                            .filter((valor): valor is number => typeof valor === "number")
                    ),
                }
            }
        )

        /* El grupo actual primero; después las notas que quedaron en grupos anteriores. */
        grupos.sort((a, b) => Number(b.enGrupoActual) - Number(a.enGrupoActual) || a.grupoNombre.localeCompare(b.grupoNombre, "es"))

        resultado.push({ anio: anio === 0 ? null : anio, cortes, grupos, totalNotas: bloqueAnio.totalNotas })
    })

    /* Año lectivo más reciente primero. */
    resultado.sort((a, b) => (b.anio ?? 0) - (a.anio ?? 0))

    return resultado
}

/* ------------------------------------------------------------------ */
/* Componente                                                          */
/* ------------------------------------------------------------------ */

interface TablaHistorialCalificacionesProps {
    notas: HistorialCalificacion[]
}

export function TablaHistorialCalificaciones({ notas }: TablaHistorialCalificacionesProps) {
    const [expandida, setExpandida] = useState(true)
    const [pagina, setPagina] = useState(1)
    const [filasPorPagina, setFilasPorPagina] = useState(FILAS_POR_PAGINA_INICIAL)

    const boletines = useMemo(() => construirBoletin(notas), [notas])
    const filas = useMemo(() => aplanarBoletin(boletines), [boletines])

    const totalMaterias = useMemo(
        () =>
            new Set(
                notas.map(
                    (nota) => `${nota.anioLectivo ?? 0}-${nota.grupoId ?? 0}-${nota.asignatura?.id ?? 0}`
                )
            ).size,
        [notas]
    )

    const notasArchivadas = boletines.reduce(
        (acc, boletin) =>
            acc +
            boletin.grupos
                .filter((grupo) => !grupo.enGrupoActual)
                .reduce(
                    (suma, grupo) =>
                        suma +
                        grupo.materias.reduce(
                            (m, materia) =>
                                m +
                                Object.values(materia.notas).filter(
                                    (celda) => typeof celda.nota === "number"
                                ).length,
                            0
                        ),
                    0
                ),
        0
    )

    const totalFilas = filas.length
    const totalPaginas = Math.max(1, Math.ceil(totalFilas / filasPorPagina))
    /* Clamp: si cambian las notas o el tamaño de página, nunca queda una página vacía. */
    const paginaActual = Math.min(Math.max(pagina, 1), totalPaginas)
    const indiceInicial = (paginaActual - 1) * filasPorPagina
    const secciones = useMemo(
        () => agruparPagina(filas.slice(indiceInicial, indiceInicial + filasPorPagina)),
        [filas, indiceInicial, filasPorPagina]
    )

    const cambiarFilasPorPagina = (valor: number) => {
        setFilasPorPagina(valor)
        setPagina(1)
    }

    return (
        <Card className="mt-6 border-0 shadow-lg">
            <CardHeader
                className="cursor-pointer select-none pb-4"
                onClick={() => setExpandida((valor) => !valor)}
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex flex-wrap items-center gap-3 text-xl font-semibold text-slate-800">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                            <GraduationCap className="h-5 w-5" />
                        </span>
                        Historial de Calificaciones
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                            {totalMaterias} materia{totalMaterias === 1 ? "" : "s"}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                            {notas.length} nota{notas.length === 1 ? "" : "s"}
                        </span>
                    </CardTitle>

                    <div className="flex items-center gap-2 text-sm text-slate-500">
                        <span className="hidden sm:inline">
                            {expandida ? "Ocultar detalle" : "Ver detalle"}
                        </span>
                        {expandida ? (
                            <ChevronDown className="h-5 w-5 text-slate-400" />
                        ) : (
                            <ChevronRight className="h-5 w-5 text-slate-400" />
                        )}
                    </div>
                </div>

                <p className="mt-2 flex items-start gap-2 text-sm text-slate-500">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span>
                        Una fila por materia y una columna por corte evaluativo. El promedio solo
                        considera los cortes que ya tienen nota registrada.
                        {notasArchivadas > 0 && (
                            <>
                                {" "}
                                Las filas marcadas en{" "}
                                <span className="font-medium text-amber-700">ámbar</span> quedaron en el
                                acta de un grupo anterior porque esa materia no se cursa en el grupo
                                actual.
                            </>
                        )}
                    </span>
                </p>
            </CardHeader>

            {expandida && (
                <CardContent className="space-y-8">
                    {totalFilas === 0 ? (
                        <p className="py-8 text-center text-sm text-slate-400">
                            Este estudiante todavía no tiene calificaciones registradas.
                        </p>
                    ) : (
                        <>
                            {secciones.map((seccion, indice) => {
                                const anterior = secciones[indice - 1]
                                const mostrarAnio = !anterior || anterior.anio !== seccion.anio
                                const parcial = seccion.materias.length < seccion.materiasEnGrupo

                                return (
                                    <section key={`${seccion.key}-${indice}`}>
                                        {/* Encabezado del año lectivo (solo cuando cambia dentro de la página) */}
                                        {mostrarAnio && (
                                            <div className="mb-3 flex flex-wrap items-center gap-3">
                                                <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                                                    Año lectivo {seccion.anio ?? "sin año"}
                                                </h3>
                                                <span className="h-px flex-1 bg-slate-200" />
                                                <span className="text-xs text-slate-400">
                                                    {seccion.totalNotasAnio} nota
                                                    {seccion.totalNotasAnio === 1 ? "" : "s"}
                                                </span>
                                            </div>
                                        )}

                                        <div
                                            className={cn(
                                                "overflow-hidden rounded-xl border",
                                                seccion.enGrupoActual
                                                    ? "border-slate-200"
                                                    : "border-amber-200"
                                            )}
                                        >
                                            {/* Banda del grupo */}
                                            <div
                                                className={cn(
                                                    "flex flex-wrap items-center justify-between gap-2 px-4 py-2.5",
                                                    seccion.enGrupoActual ? "bg-slate-50" : "bg-amber-50"
                                                )}
                                            >
                                                <div className="flex flex-wrap items-center gap-2 text-sm">
                                                    <span className="font-semibold text-slate-700">
                                                        {seccion.grupoNombre}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                                                            seccion.enGrupoActual
                                                                ? "bg-green-100 text-green-700"
                                                                : "bg-amber-100 text-amber-800"
                                                        )}
                                                    >
                                                        {seccion.enGrupoActual
                                                            ? "Grupo actual"
                                                            : "Quedó en grupo anterior"}
                                                    </span>
                                                </div>
                                                <span className="text-xs text-slate-500">
                                                    {parcial
                                                        ? `${seccion.materias.length} de ${seccion.materiasEnGrupo} materias`
                                                        : `${seccion.materiasEnGrupo} materia${
                                                              seccion.materiasEnGrupo === 1 ? "" : "s"
                                                          }`}
                                                </span>
                                            </div>

                                            <div className="overflow-x-auto">
                                                <Table className="min-w-[600px]">
                                                    <TableHeader>
                                                        <TableRow className="border-slate-200 bg-white hover:bg-white">
                                                            <TableHead className="h-10 px-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                                Materia
                                                            </TableHead>
                                                            {seccion.cortes.map((corte) => (
                                                                <TableHead
                                                                    key={corte.id}
                                                                    className="h-10 w-24 px-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500"
                                                                    title={corte.nombre}
                                                                >
                                                                    {corte.abreviatura}
                                                                </TableHead>
                                                            ))}
                                                            <TableHead className="h-10 w-24 px-3 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">
                                                                Promedio
                                                            </TableHead>
                                                        </TableRow>
                                                    </TableHeader>

                                                    <TableBody>
                                                        {seccion.materias.map((materia) => (
                                                            <TableRow
                                                                key={materia.asignaturaId}
                                                                className={cn(
                                                                    "border-slate-100 transition-colors",
                                                                    seccion.enGrupoActual
                                                                        ? "hover:bg-green-50/40"
                                                                        : "bg-amber-50/40 hover:bg-amber-50/70"
                                                                )}
                                                            >
                                                                <TableCell className="whitespace-normal px-4 py-3 font-medium text-slate-800">
                                                                    {materia.asignatura}
                                                                </TableCell>

                                                                {seccion.cortes.map((corte) => {
                                                                    const celda = materia.notas[corte.id]
                                                                    return (
                                                                        <TableCell
                                                                            key={corte.id}
                                                                            className="px-3 py-3 text-center"
                                                                        >
                                                                            {celda &&
                                                                            typeof celda.nota === "number" ? (
                                                                                <div className="flex flex-col items-center leading-tight">
                                                                                    <span className="tabular-nums font-semibold text-slate-800">
                                                                                        {formatearNota(
                                                                                            celda.nota
                                                                                        )}
                                                                                    </span>
                                                                                    {celda.cualitativa && (
                                                                                        <span className="text-[11px] text-slate-400">
                                                                                            {
                                                                                                celda.cualitativa
                                                                                            }
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                            ) : (
                                                                                <span className="text-slate-300">
                                                                                    —
                                                                                </span>
                                                                            )}
                                                                        </TableCell>
                                                                    )
                                                                })}

                                                                <TableCell className="px-3 py-3 text-center">
                                                                    <span
                                                                        className={cn(
                                                                            "inline-flex min-w-12 justify-center rounded-md px-2 py-1 tabular-nums text-sm font-semibold",
                                                                            materia.promedio === null
                                                                                ? "text-slate-300"
                                                                                : materia.promedio >= 70
                                                                                  ? "bg-green-50 text-green-700"
                                                                                  : "bg-amber-50 text-amber-700"
                                                                        )}
                                                                    >
                                                                        {formatearNota(materia.promedio)}
                                                                    </span>
                                                                </TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </div>

                                            {/* Pie del grupo: promedio general */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
                                                <span>
                                                    {parcial
                                                        ? "Promedio del grupo completo"
                                                        : "Promedio general del grupo"}
                                                </span>
                                                <span className="tabular-nums text-sm font-semibold text-slate-700">
                                                    {formatearNota(seccion.promedioGrupo)}
                                                </span>
                                            </div>
                                        </div>
                                    </section>
                                )
                            })}

                            {/* Paginación: una fila = una materia */}
                            <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <label
                                        htmlFor="boletin-filas-por-pagina"
                                        className="font-medium text-slate-600"
                                    >
                                        Materias por página
                                    </label>
                                    <select
                                        id="boletin-filas-por-pagina"
                                        value={filasPorPagina}
                                        onChange={(event) =>
                                            cambiarFilasPorPagina(Number(event.target.value))
                                        }
                                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
                                    >
                                        {OPCIONES_FILAS_POR_PAGINA.map((opcion) => (
                                            <option key={opcion} value={opcion}>
                                                {opcion}
                                            </option>
                                        ))}
                                    </select>
                                    <span className="ml-1">
                                        Mostrando {indiceInicial + 1}–
                                        {Math.min(indiceInicial + filasPorPagina, totalFilas)} de{" "}
                                        {totalFilas} materia{totalFilas === 1 ? "" : "s"}
                                    </span>
                                </div>

                                {/* Paginación: solo cuando hay más de una página */}
                                {totalPaginas > 1 && (
                                    <Pagination
                                        currentPage={paginaActual}
                                        totalItems={totalFilas}
                                        itemsPerPage={filasPorPagina}
                                        onPageChange={setPagina}
                                        className="px-0 py-0 [&_button]:min-h-10 [&_button]:rounded-md [&_button]:px-4"
                                    />
                                )}
                            </div>
                        </>
                    )}
                </CardContent>
            )}
        </Card>
    )
}
