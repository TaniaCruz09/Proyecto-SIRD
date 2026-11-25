"use client"

import { Fragment, useCallback, useEffect, useState } from "react"
import Image from "next/image"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Loader2, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getRendimientoGrupo } from "@/actions/calificaciones/rendimientoMethods/rendimientoMethods"
import type {
    ConteoPorSexo,
    RendimientoAsignatura,
    RendimientoGrupoReporte,
} from "@/interfaces/calificaciones/RendimientoGrupo"

const rotuloVertical = "[writing-mode:vertical-rl] rotate-180"
const asignaturasPorTabla = 6
const estilosAprobados = ["bg-[#fbe5d6]", "bg-[#fbe5d6]", "bg-[#f4b183]"]
const estilosReprobados = ["bg-[#dbe5f1]", "bg-[#dbe5f1]", "bg-[#b4c7e7]"]
const estilosAsignatura = [...estilosAprobados, ...estilosReprobados]

const metricasGenerales = [
    "MAT. INICIAL",
    "MAT. ACTUAL",
    "APROB. EN LIMP",
    "APLAZ. DE 1 A 2",
    "APLAZ. 3 O +",
    "% DE RETENCIÓN",
    "% DE APROB.",
]

function Field({
    label,
    value,
    align = "left",
}: {
    label: string
    value?: string | number | null
    align?: "left" | "right"
}) {
    return (
        <p className={`flex items-baseline gap-1 ${align === "right" ? "justify-end" : ""}`}>
            <span className="whitespace-nowrap uppercase">{label}:</span>
            <span className={`${align === "right" ? "w-28" : "flex-1"} truncate border-b border-slate-950 px-1`}>
                {value ?? " "}
            </span>
        </p>
    )
}

function GeneralCells({
    general,
    mostrar,
}: {
    general: RendimientoGrupoReporte["general"]
    mostrar: boolean
}) {
    const conteos: ConteoPorSexo[] = [
        general.matriculaInicial,
        general.matriculaActual,
        general.aprobadosLimpio,
        general.aplazados1a2,
        general.aplazados3mas,
        general.retencion,
        general.porcentajeAprob,
    ]

    return (
        <>
            {conteos.map((conteo, index) => (
                <Fragment key={index}>
                    <td className="h-8 border border-slate-950 text-center">{mostrar ? conteo.as : ""}</td>
                    <td className="h-8 border border-slate-950 text-center">{mostrar ? conteo.f : ""}</td>
                </Fragment>
            ))}
        </>
    )
}

function SubjectCells({
    asignaturas,
    mostrar,
}: {
    asignaturas: RendimientoAsignatura[]
    mostrar: boolean
}) {
    return (
        <>
            {asignaturas.map((asignatura) => {
                const valores = [
                    asignatura.aprobados.as,
                    asignatura.aprobados.f,
                    asignatura.porcentajeAprob,
                    asignatura.reprobados.as,
                    asignatura.reprobados.f,
                    asignatura.porcentajeReprob,
                ]

                return (
                    <Fragment key={asignatura.id}>
                        {valores.map((valor, index) => (
                            <td
                                key={index}
                                className={`h-8 border border-slate-950 text-center ${estilosAsignatura[index]} ${
                                    index === 0 || index === 3 ? "border-l-2 border-l-slate-950" : ""
                                } ${index === valores.length - 1 ? "border-r-2 border-r-slate-950" : ""}`}
                            >
                                {mostrar ? valor : ""}
                            </td>
                        ))}
                    </Fragment>
                )
            })}
        </>
    )
}

function ReporteTable({
    general,
    grados,
    gradoActualId,
    asignaturas,
    incluirRendimientoGeneral = false,
}: {
    general: RendimientoGrupoReporte["general"]
    grados: RendimientoGrupoReporte["grados"]
    gradoActualId: number | null
    asignaturas: RendimientoAsignatura[]
    incluirRendimientoGeneral?: boolean
}) {
    return (
        <table className="w-full table-fixed border-collapse text-[8px] font-bold">
            <colgroup>
                <col className="w-20" />
            </colgroup>
            <thead>
                <tr>
                    <th
                        rowSpan={3}
                        scope="col"
                        className={`border-2 border-slate-950 bg-[#c6e0b4] px-1 text-center align-middle text-[9px] tracking-widest ${rotuloVertical}`}
                    >
                        GRADO
                    </th>
                    {incluirRendimientoGeneral && (
                        <th
                            colSpan={metricasGenerales.length * 2}
                            className="h-8 border-2 border-slate-950 bg-[#c6e0b4] text-center text-sm font-black uppercase"
                        >
                            Rendimiento Académico General
                        </th>
                    )}
                    {asignaturas.map((asignatura) => (
                        <th
                            key={asignatura.id}
                            colSpan={6}
                            className="border-2 border-slate-950 bg-[#c6e0b4] px-1 text-center text-[9px] uppercase"
                        >
                            {asignatura.nombre}
                        </th>
                    ))}
                </tr>
                <tr>
                    {incluirRendimientoGeneral &&
                        metricasGenerales.map((metrica) => (
                            <th
                                key={metrica}
                                colSpan={2}
                                className="border border-slate-950 bg-[#c6e0b4] px-0.5 py-1 text-center text-[7px] leading-tight"
                            >
                                {metrica}
                            </th>
                        ))}
                    {asignaturas.map((asignatura) => (
                        <Fragment key={asignatura.id}>
                            <th
                                colSpan={3}
                                className="border border-l-2 border-slate-950 border-l-slate-950 bg-[#c6e0b4] px-0.5 text-[7px]"
                            >
                                APROBADOS
                            </th>
                            <th
                                colSpan={3}
                                className="border border-r-2 border-slate-950 border-r-slate-950 bg-[#c6e0b4] px-0.5 text-[7px]"
                            >
                                REPROBADOS
                            </th>
                        </Fragment>
                    ))}
                </tr>
                <tr>
                    {incluirRendimientoGeneral &&
                        metricasGenerales.map((metrica) => (
                            <Fragment key={metrica}>
                                <th className={`h-20 border border-slate-950 text-[7px] ${rotuloVertical}`}>AS</th>
                                <th className={`h-20 border border-slate-950 text-[7px] ${rotuloVertical}`}>F</th>
                            </Fragment>
                        ))}
                    {asignaturas.map((asignatura) => (
                        <Fragment key={asignatura.id}>
                            <th
                                className={`h-20 border border-l-2 border-slate-950 border-l-slate-950 text-[7px] ${rotuloVertical}`}
                            >
                                AS
                            </th>
                            <th className={`h-20 border border-slate-950 text-[7px] ${rotuloVertical}`}>F</th>
                            <th className={`h-20 border border-slate-950 text-[6px] ${rotuloVertical}`}>% APROB.</th>
                            <th
                                className={`h-20 border border-l-2 border-slate-950 border-l-slate-950 text-[7px] ${rotuloVertical}`}
                            >
                                AS
                            </th>
                            <th className={`h-20 border border-slate-950 text-[7px] ${rotuloVertical}`}>F</th>
                            <th
                                className={`h-20 border border-r-2 border-slate-950 border-r-slate-950 text-[6px] ${rotuloVertical}`}
                            >
                                % REPROB.
                            </th>
                        </Fragment>
                    ))}
                </tr>
            </thead>
            <tbody>
                {grados.map((grado) => {
                    const esGrupoActual = grado.id === gradoActualId

                    return (
                        <tr key={grado.id}>
                            <td className="h-8 border-2 border-slate-950 px-1 text-center text-[9px]">
                                {grado.nombre}
                            </td>
                            {incluirRendimientoGeneral && (
                                <GeneralCells general={general} mostrar={esGrupoActual} />
                            )}
                            <SubjectCells asignaturas={asignaturas} mostrar={esGrupoActual} />
                        </tr>
                    )
                })}
                <tr>
                    <td className="h-9 border-2 border-slate-950 text-center text-[10px]">TOTAL</td>
                    {incluirRendimientoGeneral && (
                        <GeneralCells general={general} mostrar />
                    )}
                    <SubjectCells asignaturas={asignaturas} mostrar />
                </tr>
            </tbody>
        </table>
    )
}

export default function ReporteRendimiento() {
    const router = useRouter()
    const params = useParams<{ grupoId: string }>()
    const grupoId = Number(params?.grupoId)
    const [reporte, setReporte] = useState<RendimientoGrupoReporte | null>(null)
    const [vista, setVista] = useState("FINAL")
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)

    const cargar = useCallback(async () => {
        if (!Number.isFinite(grupoId) || grupoId <= 0) {
            setError("Grupo no válido")
            setCargando(false)
            return
        }

        setCargando(true)
        setError(null)

        try {
            setReporte(await getRendimientoGrupo(grupoId, vista))
        } catch (err) {
            setReporte(null)
            setError(err instanceof Error ? err.message : "No se pudo cargar el rendimiento del grupo")
        } finally {
            setCargando(false)
        }
    }, [grupoId, vista])

    useEffect(() => {
        void cargar()
    }, [cargar])

    const grados = reporte?.grados?.length
        ? reporte.grados
        : [{ id: reporte?.grupo.gradoId ?? 0, nombre: reporte?.grupo.grado ?? "" }]

    const asignaturas = reporte?.asignaturas ?? []
    const primeraTabla = asignaturas.slice(0, asignaturasPorTabla)
    const segundaTabla = asignaturas.slice(asignaturasPorTabla)

    return (
        <div className="min-h-screen bg-slate-100 px-3 py-5 print:bg-white print:p-0">
            <div className="mx-auto mb-4 flex max-w-[1450px] items-center justify-between print:hidden">
                <Button variant="outline" onClick={() => router.back()} className="bg-white">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Regresar
                </Button>
                <div className="flex items-center gap-3">
                    <select
                        value={vista}
                        onChange={(event) => setVista(event.target.value)}
                        className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700"
                        aria-label="Corte o semestre a consultar"
                    >
                        <option value={reporte?.vistas.final.id ?? "FINAL"}>
                            {reporte?.vistas.final.nombre ?? "Nota final (anual)"}
                        </option>
                        {reporte?.vistas.periodos.map((periodo) => (
                            <optgroup key={periodo.id} label={periodo.nombre}>
                                <option value={periodo.id}>Promedio del semestre</option>
                                {periodo.cortes.map((corte) => (
                                    <option key={corte.id} value={corte.id}>
                                        {corte.nombre}
                                    </option>
                                ))}
                            </optgroup>
                        ))}
                    </select>
                    {cargando && reporte ? (
                        <span className="flex items-center gap-2 text-xs text-slate-500">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Actualizando...
                        </span>
                    ) : (
                        reporte?.actualizadoEn && (
                            <span className="text-xs text-slate-500">Actualizado: {reporte.actualizadoEn}</span>
                        )
                    )}
                    <Button
                        onClick={() => window.print()}
                        disabled={!reporte}
                        className="bg-slate-800 text-white hover:bg-slate-700"
                    >
                        <Printer className="mr-2 h-4 w-4" />
                        Imprimir
                    </Button>
                </div>
            </div>

            <main className="mx-auto max-w-[1450px] overflow-x-auto bg-white p-3 print:max-w-none print:overflow-visible print:p-0">
                {cargando && (
                    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-slate-600">
                        <Loader2 className="h-8 w-8 animate-spin" />
                        <p className="text-sm font-medium">Calculando rendimiento del grupo...</p>
                    </div>
                )}

                {!cargando && error && (
                    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
                        <p className="text-sm font-semibold text-red-600">{error}</p>
                        <p className="text-xs text-slate-500">
                            El reporte solo está disponible para el docente guía del grupo.
                        </p>
                        <Button variant="outline" onClick={() => void cargar()}>
                            Reintentar
                        </Button>
                    </div>
                )}

                {!cargando && !error && reporte && (
                    <div className="min-w-[1180px]">
                        <header className="relative border-b-2 border-slate-300 pb-3 text-slate-950">
                            <div className="absolute left-0 top-0 h-20 w-24">
                                <Image
                                    src="/logo_actual_instituto_ruben_dario.png"
                                    alt="Instituto Rubén Darío"
                                    fill
                                    className="object-contain"
                                />
                            </div>
                            <div className="pt-1 text-center">
                                <p className="text-sm font-bold">Gobierno de Reconciliación</p>
                                <p className="text-sm font-bold">y Unidad Nacional</p>
                                <p className="mt-1 text-xl font-black">MINISTERIO DE EDUCACIÓN</p>
                            </div>
                            <div className="absolute right-0 top-4 text-right">
                                <p className="text-sm font-bold">Instituto Nacional</p>
                                <p className="text-sm font-bold">&quot;Rubén Darío&quot;</p>
                            </div>
                        </header>

                        <section className="grid grid-cols-3 gap-8 py-3 text-[11px] font-bold">
                            <div className="space-y-2">
                                <Field label="Nombre del centro escolar" value={reporte.centro.nombreCentro} />
                                <Field
                                    label="Código de establecimiento"
                                    value={reporte.centro.codigoEstablecimiento}
                                />
                                <Field label="Turno" value={reporte.grupo.turno} />
                            </div>
                            <div className="space-y-2">
                                <p className="flex items-baseline gap-2">
                                    <span className="whitespace-nowrap uppercase">Matrícula actual:</span>
                                    <span className="flex items-baseline gap-1 whitespace-nowrap">
                                        AS
                                        <span className="inline-block w-10 border-b border-slate-950 px-1 text-center">
                                            {reporte.general.matriculaActual.as}
                                        </span>
                                    </span>
                                    <span className="flex items-baseline gap-1 whitespace-nowrap">
                                        F
                                        <span className="inline-block w-10 border-b border-slate-950 px-1 text-center">
                                            {reporte.general.matriculaActual.f}
                                        </span>
                                    </span>
                                </p>
                                <Field label="Código de centro" value={reporte.centro.codigoCentro} />
                            </div>
                            <div className="space-y-2">
                                <Field label="Año lectivo" value={reporte.grupo.anioLectivo} align="right" />
                                <Field label="Modalidad" value={reporte.grupo.modalidad} align="right" />
                            </div>
                        </section>

                        <p className="mb-1 text-center text-[10px] font-bold uppercase tracking-wide">
                            {reporte.vista.nombre}
                        </p>

                        <section>
                            <ReporteTable
                                general={reporte.general}
                                grados={grados}
                                gradoActualId={reporte.grupo.gradoId}
                                asignaturas={primeraTabla}
                                incluirRendimientoGeneral
                            />
                        </section>

                        {segundaTabla.length > 0 && (
                            <section className="mt-5">
                                <ReporteTable
                                    general={reporte.general}
                                    grados={grados}
                                    gradoActualId={reporte.grupo.gradoId}
                                    asignaturas={segundaTabla}
                                />
                            </section>
                        )}
                    </div>
                )}
            </main>
        </div>
    )
}
