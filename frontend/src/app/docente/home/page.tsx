"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  ArrowRight,
  BookCheck,
  BookOpen,
  CalendarDays,
  GraduationCap,
  UserX,
  Users,
} from "lucide-react"
import { FaBookOpen, FaClockRotateLeft } from "react-icons/fa6"
import Link from "next/link"
import { motion } from 'framer-motion'
import { useAuth } from "@/hooks/useAuth"
import { getDocenteById } from "@/actions/docentesMethods/docentesMethods"
import { GrupoEscolar } from "@/interfaces"
import Header from "@/components/Header"
import GenerarEsquelaButton from "@/components/calificaciones/GenerarEsquelaButton"


export default function HomePage() {
  const [grupos, setGrupos] = useState<GrupoEscolar[]>([])
  const { rol, docente } = useAuth()


  // Obtener las clases desde el backend
  useEffect(() => {
    if (!docente?.id) return;
    const fetchDocente = async (docenteId: number) => {
      try {
        const res = await getDocenteById(docenteId)

        if (!res || !res.id) throw new Error("Error al obtener datos del docente")

        const mappedClasses: GrupoEscolar[] = (res.grupos || [])
          .filter((g: any) => g.organizacionEscolar !== null)
          .map((g: any) => {
            const relacionesEstudiantes = (g.grupoAsignaturaDocente || [])
              .flatMap((rel: any) => rel?.gruposConEstudiantes || [])

            const materiasUnicas = new Set(
              (g.grupoAsignaturaDocente || [])
                .map((rel: any) => rel?.asignatura?.id)
                .filter((id: any) => Number.isFinite(Number(id)))
            )

            const estudiantesUnicos = new Set(
              relacionesEstudiantes
                .map((relacion: any) => relacion?.estudiante?.id)
                .filter((id: any) => Number.isFinite(Number(id)))
            )

            const estudiantesInactivos = new Set(
              relacionesEstudiantes
                .filter((relacion: any) => relacion?.activo === false)
                .map((relacion: any) => relacion?.estudiante?.id)
                .filter((id: any) => Number.isFinite(Number(id)))
            )

            return {
              id: g.id,
              grado: g.grado,
              seccion: g.seccion,
              turno: g.turno,
              numero_estudiantes: estudiantesUnicos.size,
              numero_estudiantes_inactivos: estudiantesInactivos.size,
              numero_materias: materiasUnicas.size,
              organizacionEscolar: g.organizacionEscolar,
              docenteGuia: g.docenteGuia,
              grupoAsignaturaDocente: g.grupoAsignaturaDocente,
              esquelaHead: g.esquelaHead,
            }
          })

        setGrupos(mappedClasses)
        // si el contexto no tiene docente, setearlo (opcional)
        // setDocente(res) // si tienes setter expuesto en useAuth podrías actualizar aquí
      } catch (error) {
        /* error ignorado: no se registra en consola */
      }
    }

    // Si cambiamos a rol Docente, intentar cargar docente desde localStorage (userId) y API
    if (rol !== 'Docente') return
    // Si ya tenemos docente en contexto, usar su id
    if (docente?.id) {
      fetchDocente(docente.id)
      return
    }
    const storedUserId = localStorage.getItem('userId')
    if (storedUserId) {
      fetchDocente(Number(storedUserId))
    }
  }, [docente?.id, rol])

  // Filtrar solo grupos activos
  const gruposActivos = grupos.filter(
    (c) => c.organizacionEscolar?.anio_lectivo?.isActive
  )


  const nombreDocente = [docente?.nombres, docente?.apellido_paterno]
    .filter(Boolean)
    .join(" ")

  const profesiones = (docente?.profession ?? [])
    .map((p: any) => p?.profession)
    .filter(Boolean)
    .join(", ")

  const aniosLectivos = Array.from(
    new Set(
      gruposActivos
        .map((g) => g.organizacionEscolar?.anio_lectivo?.anio_lectivo)
        .filter((a) => a !== null && a !== undefined && String(a).trim() !== "")
        .map((a) => String(a))
    )
  ).join(" · ")

  const capitalizar = (valor?: string | null) => {
    if (!valor) return ""
    return valor.charAt(0).toUpperCase() + valor.slice(1).toLowerCase()
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Header title="Sistema de Calificaciones SIRD" subTitle="Panel Docente" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="space-y-8">
          {/* Un solo titular grande en la página: no compite con el Header global */}
          <header className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {nombreDocente ? `Bienvenid@, Prof. ${nombreDocente}` : "Bienvenid@ al panel docente"}
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-balance text-slate-600">
              {profesiones
                ? `Docente de ${profesiones}. Accede a tus grados y registra las calificaciones de tus estudiantes.`
                : "Accede a tus grados guía y registra las calificaciones de tus estudiantes."}
            </p>
          </header>

          {/* Accesos directos: mismas proporciones y tipografía en ambas tarjetas */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Card 1 - Calificaciones */}
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Card className="flex h-full flex-col rounded-2xl border border-emerald-100 bg-emerald-50/70 p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 ring-1 ring-inset ring-emerald-200">
                    <FaBookOpen className="text-base" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold tracking-tight text-slate-900">
                      Calificaciones
                    </h3>
                    <p className="mt-0.5 text-sm leading-snug text-slate-600">
                      Asignar calificaciones a los estudiantes
                    </p>
                  </div>
                </div>
                <Link href="/docente/gruposAsignados" className="mt-auto block pt-4">
                  <Button className="h-10 w-full rounded-lg bg-emerald-600 font-medium text-white hover:bg-emerald-700">
                    Ir a Calificaciones
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </Card>
            </motion.div>

            {/* Card 2 - Historial de Grados */}
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Card className="flex h-full flex-col rounded-2xl border border-amber-100 bg-amber-50/70 p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-lg">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 ring-1 ring-inset ring-amber-200">
                    <FaClockRotateLeft className="text-base" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold tracking-tight text-slate-900">
                      Historial de Grados
                    </h3>
                    <p className="mt-0.5 text-sm leading-snug text-slate-600">
                      Ver grados guía de años anteriores
                    </p>
                  </div>
                </div>
                <Link href="/docente/historialGrados" className="mt-auto block pt-4">
                  <Button
                    variant="outline"
                    className="h-10 w-full rounded-lg border-amber-300 bg-white/60 font-medium text-amber-800 hover:bg-amber-100/70"
                  >
                    Ver Historial
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </Card>
            </motion.div>
          </div>

          {/* Grados guía del año activo */}
          {gruposActivos.length === 0 ? (
            <Card className="rounded-2xl border border-dashed border-slate-300 bg-white py-10 text-center shadow-none">
              <CardContent className="flex flex-col items-center gap-1.5">
                <BookOpen className="mb-1 h-8 w-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-600">
                  Aún no tienes asignado ningún grado en un año activo.
                </p>
                <p className="text-xs text-slate-500">
                  Cuando coordinación te asigne un grupo guía aparecerá en esta sección.
                </p>
              </CardContent>
            </Card>
          ) : (
            <section>
              {/* Encabezado de sección con su dato de contexto a la derecha */}
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-slate-200 pb-3">
                <h3 className="text-lg font-semibold tracking-tight text-slate-900">
                  Grados guía
                </h3>
                <p className="text-sm text-slate-500">
                  {gruposActivos.length} {gruposActivos.length === 1 ? "grupo" : "grupos"}
                  {aniosLectivos ? ` · Año lectivo ${aniosLectivos}` : ""}
                </p>
              </div>

              <div
                className={`grid gap-5 ${gruposActivos.length === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}
              >
                {gruposActivos.map((grupo) => {
                  const gradoNombre = grupo.grado?.grades ?? "Sin grado"
                  const seccion = grupo.seccion?.seccion ?? "—"
                  const modalidad = capitalizar(grupo.organizacionEscolar?.turno?.modalidad?.modalidad)
                  const turno = capitalizar(grupo.organizacionEscolar?.turno?.turno)
                  const inactivos = grupo.numero_estudiantes_inactivos ?? 0

                  return (
                    <Card
                      key={grupo.id}
                      className="rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:border-slate-300 hover:shadow-md"
                    >
                      <CardContent className="p-5">
                        {/* Encabezado del grupo: título en una sola línea y estado como texto, sin píldora */}
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                              <GraduationCap className="h-5 w-5" />
                            </span>
                            <div>
                              <h4 className="text-base font-semibold tracking-tight text-slate-900">
                                {gradoNombre} · Sección {seccion}
                              </h4>
                              <p className="mt-0.5 text-sm text-slate-500">
                                {[modalidad, turno].filter(Boolean).join(" · ") || "Sin modalidad"}
                              </p>
                            </div>
                          </div>
                          <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Activo
                          </span>
                        </div>

                        {/* Indicadores del grupo: cada métrica con icono y texto en su propio matiz pastel */}
                        <div className="my-4 grid grid-cols-2 gap-y-2 border-y border-slate-100 py-3 sm:grid-cols-4 sm:divide-x sm:divide-slate-100">
                          <div className="flex items-center justify-center gap-2 px-1">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-blue-100 bg-blue-50 text-blue-600">
                              <Users className="h-4 w-4" />
                            </span>
                            <span className="text-base font-semibold tabular-nums text-blue-700">
                              {grupo.numero_estudiantes ?? 0}
                            </span>
                            <span className="text-xs font-medium text-blue-600/90">Estudiantes</span>
                          </div>
                          <div className="flex items-center justify-center gap-2 px-1">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-violet-100 bg-violet-50 text-violet-600">
                              <BookCheck className="h-4 w-4" />
                            </span>
                            <span className="text-base font-semibold tabular-nums text-violet-700">
                              {grupo.numero_materias ?? 0}
                            </span>
                            <span className="text-xs font-medium text-violet-600/90">Materias</span>
                          </div>
                          <div className="flex items-center justify-center gap-2 px-1">
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                                inactivos > 0
                                  ? "border-amber-100 bg-amber-50 text-amber-600"
                                  : "border-slate-100 bg-slate-50 text-slate-400"
                              }`}
                            >
                              <UserX className="h-4 w-4" />
                            </span>
                            <span
                              className={`text-base font-semibold tabular-nums ${inactivos > 0 ? "text-amber-700" : "text-slate-500"}`}
                            >
                              {inactivos}
                            </span>
                            <span
                              className={`text-xs font-medium ${inactivos > 0 ? "text-amber-600/90" : "text-slate-500"}`}
                            >
                              Inactivos
                            </span>
                          </div>
                          <div className="flex items-center justify-center gap-2 px-1">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-teal-100 bg-teal-50 text-teal-600">
                              <CalendarDays className="h-4 w-4" />
                            </span>
                            <span className="text-base font-semibold tabular-nums text-teal-700">
                              {grupo.organizacionEscolar?.anio_lectivo?.anio_lectivo ?? "—"}
                            </span>
                            <span className="text-xs font-medium text-teal-600/90">Año</span>
                          </div>
                        </div>

                        <GenerarEsquelaButton grupoId={grupo.id} />
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
