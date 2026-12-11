"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  CheckCircle2,
  Loader2,
  PencilLine,
  TriangleAlert,
  Users,
} from "lucide-react"

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  colorModalidad,
  etiquetaModalidad,
} from "@/components/promocion/colorModalidad"

import {
  aplicarPromocion,
  getSugerenciasPromocion,
} from "@/actions/promocionMethods/promocionMethods"
import {
  AnioLectivoResumen,
  DecisionPromocion,
  GrupoConAnio,
  GrupoResumen,
  ResultadoPromocion,
  SugerenciasPromocion,
} from "@/interfaces/promocionInterface"
import {
  FiltrosGrupoOrigen,
  filtrarGruposOrigen,
  opcionesAnio,
  opcionesGrado,
  opcionesOrganizacion,
  resolverAnioDestino,
  resolverAnioOrigen,
} from "@/components/promocion/filtrosOrigen"

interface PromocionEstudiantesCardProps {
  anios: AnioLectivoResumen[]
  grupos: GrupoConAnio[]
  onAplicado: () => void
}

const claseSelect =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-green-500 focus:outline-none focus:ring-1 focus:ring-green-400"

/** '' significa "no continúa": el estudiante no se inscribe en el año destino. */
type Decisiones = Record<number, string>

/** Radix no admite opciones con valor vacío; este es el valor de "sin destino". */
const SIN_DESTINO = "__sin__"

/** Opción inicial del selector de grupo de origen (ningún grupo elegido). */
const SIN_GRUPO = "__grupo__"

function PuntoModalidad({ modalidad }: { modalidad?: string | null }) {
  const color = colorModalidad(modalidad)
  return (
    <span
      aria-hidden
      className="h-2.5 w-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: color.base }}
    />
  )
}

function OpcionDestino({ grupo }: { grupo: GrupoResumen }) {
  return (
    <span className="flex items-center gap-2">
      <PuntoModalidad modalidad={grupo.modalidad} />
      <span>{grupo.label}</span>
    </span>
  )
}

function OpcionGrupoOrigen({
  grupo,
  mostrarAnio,
}: {
  grupo: GrupoConAnio
  mostrarAnio: boolean
}) {
  const texto = `${
    mostrarAnio ? `${grupo.label} · ${grupo.anio}` : grupo.label
  } (${grupo.estudiantes} inscrito(s), ${grupo.pendientes} pendiente(s))`

  return (
    <span className="flex items-center gap-2">
      <PuntoModalidad modalidad={grupo.modalidad} />
      <span>{texto}</span>
    </span>
  )
}

function ChipModalidad({
  modalidad,
  activa = false,
}: {
  modalidad?: string | null
  activa?: boolean
}) {
  const color = colorModalidad(modalidad)

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs ${
        activa ? "font-semibold" : "font-medium"
      }`}
      style={{
        color: color.texto,
        backgroundColor: color.fondo,
        borderColor: activa ? color.base : color.borde,
      }}
    >
      <PuntoModalidad modalidad={modalidad} />
      {etiquetaModalidad(modalidad)}
    </span>
  )
}

export function PromocionEstudiantesCard({
  anios,
  grupos,
  onAplicado,
}: PromocionEstudiantesCardProps) {
  const [grupoOrigenId, setGrupoOrigenId] = useState<number | null>(null)
  const [anioDestinoId, setAnioDestinoId] = useState<number | null>(null)
  const [filtroAnioId, setFiltroAnioId] = useState<number | null>(null)
  const [filtroGradoId, setFiltroGradoId] = useState<number | null>(null)
  const [filtroOrganizacion, setFiltroOrganizacion] = useState<string | null>(
    null,
  )
  const [sugerencias, setSugerencias] = useState<SugerenciasPromocion | null>(
    null,
  )
  const [decisiones, setDecisiones] = useState<Decisiones>({})
  const [cargando, setCargando] = useState(false)
  const [aplicando, setAplicando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoPromocion | null>(null)
  const [destinoMasivo, setDestinoMasivo] = useState("")

  const gruposOrigen = grupos

  // El origen no se elige: siempre es el año lectivo anterior al año activo, que
  // es el año que se está cerrando. Así no se puede promover por error desde el
  // año en curso ni desde un año ya cerrado.
  const anioOrigen = useMemo(() => resolverAnioOrigen(anios), [anios])

  // El destino tampoco se elige cuando hay un año activo: los estudiantes quedan
  // inscritos en el año abierto, nunca en uno ya cerrado ni en uno futuro. Si no
  // existe año activo se vuelve al selector manual, sin ofrecer el año de origen.
  const anioDestinoFijo = useMemo(() => resolverAnioDestino(anios), [anios])
  const anioDestinoEfectivo = anioDestinoFijo
    ? anioDestinoFijo.id
    : anioDestinoId

  const aniosDestinoDisponibles = useMemo(
    () => anios.filter((anio) => anio.id !== anioOrigen?.id),
    [anios, anioOrigen],
  )

  // Cada filtro se alimenta de los grupos que cumplen los demás filtros activos,
  // así las opciones se reducen a medida que se elige año, grado u organización.
  const filtros = useMemo<FiltrosGrupoOrigen>(
    () => ({
      anioId: anioOrigen ? anioOrigen.id : filtroAnioId,
      gradoId: filtroGradoId,
      organizacion: filtroOrganizacion,
    }),
    [anioOrigen, filtroAnioId, filtroGradoId, filtroOrganizacion],
  )

  /** Año que realmente acota la lista de grupos de origen. */
  const anioFiltroEfectivo = anioOrigen ? anioOrigen.id : filtroAnioId

  const aniosFiltro = useMemo(
    () => opcionesAnio(gruposOrigen, filtros),
    [gruposOrigen, filtros],
  )

  const gradosFiltro = useMemo(
    () => opcionesGrado(gruposOrigen, filtros),
    [gruposOrigen, filtros],
  )

  const organizacionesFiltro = useMemo(
    () => opcionesOrganizacion(gruposOrigen, filtros),
    [gruposOrigen, filtros],
  )

  const gruposFiltrados = useMemo(
    () => filtrarGruposOrigen(gruposOrigen, filtros),
    [gruposOrigen, filtros],
  )
  const gruposPendientes = gruposFiltrados.filter(
    (grupo) => grupo.pendientes > 0,
  ).length

  // Los grupos de origen se agrupan por modalidad para no confundir turnos ni
  // modalidades distintas al elegir el grupo que se va a promover.
  const gruposPorModalidad = useMemo(() => {
    const porModalidad = new Map<string, GrupoConAnio[]>()

    for (const grupo of gruposFiltrados) {
      const modalidad = etiquetaModalidad(grupo.modalidad)
      const lista = porModalidad.get(modalidad) ?? []
      lista.push(grupo)
      porModalidad.set(modalidad, lista)
    }

    return [...porModalidad.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [gruposFiltrados])

  const hayFiltros = Boolean(
    (anioOrigen === null && filtroAnioId !== null) ||
    filtroGradoId !== null ||
    filtroOrganizacion,
  )

  const cambiarAnio = (valor: string) => {
    setFiltroAnioId(valor ? Number(valor) : null)
    setFiltroGradoId(null)
    setFiltroOrganizacion(null)
  }

  const cambiarGrado = (valor: string) => {
    setFiltroGradoId(valor ? Number(valor) : null)
    setFiltroOrganizacion(null)
  }

  const limpiarFiltros = () => {
    setFiltroAnioId(null)
    setFiltroGradoId(null)
    setFiltroOrganizacion(null)
  }

  // Si la opción elegida deja de existir con los datos actuales (por ejemplo al
  // terminar de promover ese grado), se limpia junto con los filtros que dependen
  // de ella para no dejar una selección que ya no tiene grupos.
  useEffect(() => {
    if (
      filtroAnioId !== null &&
      !aniosFiltro.some((anio) => anio.id === filtroAnioId)
    ) {
      setFiltroAnioId(null)
      setFiltroGradoId(null)
      setFiltroOrganizacion(null)
      return
    }

    if (
      filtroGradoId !== null &&
      !gradosFiltro.some((grado) => grado.id === filtroGradoId)
    ) {
      setFiltroGradoId(null)
      setFiltroOrganizacion(null)
      return
    }

    if (
      filtroOrganizacion !== null &&
      !organizacionesFiltro.includes(filtroOrganizacion)
    ) {
      setFiltroOrganizacion(null)
    }
  }, [
    aniosFiltro,
    gradosFiltro,
    organizacionesFiltro,
    filtroAnioId,
    filtroGradoId,
    filtroOrganizacion,
  ])

  const destinos = useMemo(
    () =>
      sugerencias
        ? [...sugerencias.gruposDisponibles, ...sugerencias.gruposRepeticion]
        : [],
    [sugerencias],
  )

  /** Grupo de origen elegido: su modalidad se resalta en los destinos. */
  const grupoOrigen = useMemo(
    () => grupos.find((grupo) => grupo.id === grupoOrigenId) ?? null,
    [grupos, grupoOrigenId],
  )

  const destinoPorId = useMemo(
    () => new Map(destinos.map((grupo) => [String(grupo.id), grupo])),
    [destinos],
  )

  /** Modalidades presentes en los destinos, con la del origen resaltada. */
  const modalidadesDestino = useMemo(() => {
    const vistas = new Map<string, string | null>()
    for (const grupo of destinos) {
      const etiqueta = etiquetaModalidad(grupo.modalidad)
      if (!vistas.has(etiqueta)) vistas.set(etiqueta, grupo.modalidad)
    }

    return [...vistas.entries()]
      .map(([etiqueta, modalidad]) => ({ etiqueta, modalidad }))
      .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta))
  }, [destinos])

  /** Indica si el destino elegido cambia la modalidad del grupo de origen. */
  const esOtraModalidad = useCallback(
    (valor: string) => {
      if (!grupoOrigen || valor === "") return false

      const destino = destinoPorId.get(valor)
      return (
        destino !== undefined &&
        etiquetaModalidad(destino.modalidad) !==
          etiquetaModalidad(grupoOrigen.modalidad)
      )
    },
    [grupoOrigen, destinoPorId],
  )

  /** Pone primero los destinos de la misma modalidad que el grupo de origen. */
  const ordenarPorModalidad = useCallback(
    (lista: GrupoResumen[]) => {
      if (!grupoOrigen) return lista

      const objetivo = etiquetaModalidad(grupoOrigen.modalidad)
      return [...lista].sort(
        (a, b) =>
          Number(etiquetaModalidad(a.modalidad) !== objetivo) -
          Number(etiquetaModalidad(b.modalidad) !== objetivo),
      )
    },
    [grupoOrigen],
  )

  const etiquetaDestino = useCallback(
    (valor: string) =>
      valor === ""
        ? "Sin destino"
        : (destinos.find((grupo) => String(grupo.id) === valor)?.label ??
          `Grupo ${valor}`),
    [destinos],
  )

  const cargarSugerencias = useCallback(async () => {
    if (!grupoOrigenId || !anioDestinoEfectivo) return

    setCargando(true)
    setError(null)
    setResultado(null)

    try {
      const respuesta = await getSugerenciasPromocion(
        grupoOrigenId,
        anioDestinoEfectivo,
      )
      setSugerencias(respuesta)
      setDecisiones(
        Object.fromEntries(
          respuesta.estudiantes.map((estudiante) => [
            estudiante.id,
            estudiante.destinoSugeridoId
              ? String(estudiante.destinoSugeridoId)
              : "",
          ]),
        ),
      )
    } catch (e) {
      setSugerencias(null)
      setDecisiones({})
      setError(
        e instanceof Error ? e.message : "No se pudieron calcular los destinos",
      )
    } finally {
      setCargando(false)
    }
  }, [grupoOrigenId, anioDestinoEfectivo])

  useEffect(() => {
    if (!grupoOrigenId || !anioDestinoEfectivo) {
      setSugerencias(null)
      setDecisiones({})
      return
    }
    void cargarSugerencias()
  }, [grupoOrigenId, anioDestinoEfectivo, cargarSugerencias])

  // Si el grupo elegido deja de estar disponible (por un filtro o tras promoverlo),
  // se limpia la selección para no mostrar un grupo que ya no está en la lista.
  useEffect(() => {
    if (grupoOrigenId === null) return
    const grupoSeleccionado = gruposFiltrados.find(
      (grupo) => grupo.id === grupoOrigenId,
    )
    if (grupoSeleccionado?.pendientes) return
    setGrupoOrigenId(null)
  }, [grupoOrigenId, gruposFiltrados])

  const resumen = useMemo(() => {
    if (!sugerencias) return []

    const conteo = new Map<string, number>()
    for (const estudiante of sugerencias.estudiantes) {
      const etiqueta = etiquetaDestino(decisiones[estudiante.id] ?? "")
      conteo.set(etiqueta, (conteo.get(etiqueta) ?? 0) + 1)
    }

    return [...conteo.entries()]
  }, [sugerencias, decisiones, etiquetaDestino])

  const excepciones = useMemo(() => {
    if (!sugerencias) return 0

    return sugerencias.estudiantes.filter(
      (estudiante) =>
        (decisiones[estudiante.id] ?? "") !==
        String(estudiante.destinoSugeridoId ?? ""),
    ).length
  }, [sugerencias, decisiones])

  const cambiarTodos = (valor: string) => {
    if (!sugerencias) return
    setDecisiones(
      Object.fromEntries(
        sugerencias.estudiantes.map((estudiante) => [estudiante.id, valor]),
      ),
    )
  }

  const aplicar = async () => {
    if (!sugerencias || !grupoOrigenId || !anioDestinoEfectivo) return

    const payload: DecisionPromocion[] = sugerencias.estudiantes.map(
      (estudiante) => {
        const valor = decisiones[estudiante.id] ?? ""
        return {
          estudianteId: estudiante.id,
          destinoGrupoId: valor === "" ? null : Number(valor),
        }
      },
    )

    setAplicando(true)
    setError(null)

    try {
      const respuesta = await aplicarPromocion(
        grupoOrigenId,
        anioDestinoEfectivo,
        payload,
      )
      setResultado(respuesta)
      onAplicado()
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No se pudo aplicar la promoción",
      )
    } finally {
      setAplicando(false)
    }
  }

  return (
    <Card className="border-0 shadow-lg">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-3 text-xl font-semibold text-slate-800">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-green-50 text-green-600">
            <Users className="h-5 w-5" />
          </span>
          Promover estudiantes
        </CardTitle>
        <p className="text-sm text-slate-500">
          El destino viene sugerido por la sección del grupo. Cada modalidad
          tiene su color: si el destino elegido cambia la modalidad del grupo de
          origen, aparece el aviso «Otra modalidad». Solo cambia las
          excepciones: los que repiten, los que pasan a otra sección o los que
          no continúan.
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-700">
                Filtrar grupos de origen
              </p>
              <p className="text-xs text-slate-500">
                Usa los filtros que necesites: las opciones se ajustan a lo que
                ya elegiste.
              </p>
            </div>
            <button
              type="button"
              onClick={limpiarFiltros}
              disabled={!hayFiltros}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Limpiar filtros
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="filtro-anio"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Año lectivo
              </label>
              <select
                id="filtro-anio"
                className={
                  anioOrigen
                    ? `${claseSelect} cursor-not-allowed bg-slate-100 text-slate-600`
                    : claseSelect
                }
                value={anioOrigen ? anioOrigen.id : (filtroAnioId ?? "")}
                onChange={(e) => cambiarAnio(e.target.value)}
                disabled={anioOrigen !== null}
              >
                {anioOrigen ? (
                  <option value={anioOrigen.id}>
                    {anioOrigen.anioLectivo}
                  </option>
                ) : (
                  <>
                    <option value="">Todos los años</option>
                    {aniosFiltro.map((anio) => (
                      <option key={anio.id} value={anio.id}>
                        {anio.anio}
                      </option>
                    ))}
                  </>
                )}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                {anioOrigen
                  ? "Año anterior al año lectivo activo: es el que se está cerrando."
                  : "Elige el año de origen que quieres promover."}
              </p>
            </div>

            <div>
              <label
                htmlFor="filtro-grado"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Grado
              </label>
              <select
                id="filtro-grado"
                className={claseSelect}
                value={filtroGradoId ?? ""}
                onChange={(e) => cambiarGrado(e.target.value)}
              >
                <option value="">Todos los grados</option>
                {gradosFiltro.map((grado) => (
                  <option key={grado.id} value={grado.id}>
                    {grado.grado}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filtro-organizacion"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Organización escolar
              </label>
              <select
                id="filtro-organizacion"
                className={claseSelect}
                value={filtroOrganizacion ?? ""}
                onChange={(e) => setFiltroOrganizacion(e.target.value || null)}
              >
                <option value="">Todas las organizaciones</option>
                {organizacionesFiltro.map((organizacion) => (
                  <option key={organizacion} value={organizacion}>
                    {organizacion}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="grupo-origen"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Grupo de origen
            </label>
            <Select
              value={grupoOrigenId !== null ? String(grupoOrigenId) : SIN_GRUPO}
              onValueChange={(valor) =>
                setGrupoOrigenId(valor === SIN_GRUPO ? null : Number(valor))
              }
            >
              <SelectTrigger
                id="grupo-origen"
                aria-label="Grupo de origen"
                className="h-9 w-full bg-white text-sm"
                style={
                  grupoOrigen
                    ? {
                        borderColor: colorModalidad(grupoOrigen.modalidad).base,
                      }
                    : undefined
                }
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-96">
                <SelectItem value={SIN_GRUPO}>
                  {gruposFiltrados.length > 0
                    ? "Selecciona un grupo"
                    : "No hay grupos para este año y filtros"}
                </SelectItem>
                {gruposPorModalidad.map(([modalidad, lista]) => (
                  <SelectGroup key={modalidad}>
                    <SelectLabel className="flex items-center gap-1.5">
                      <PuntoModalidad modalidad={lista[0]?.modalidad} />
                      {modalidad}
                    </SelectLabel>
                    {lista.map((grupo) => (
                      <SelectItem
                        key={grupo.id}
                        value={String(grupo.id)}
                        disabled={grupo.pendientes === 0}
                      >
                        <OpcionGrupoOrigen
                          grupo={grupo}
                          mostrarAnio={anioFiltroEfectivo === null}
                        />
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-xs text-slate-500">
              {gruposFiltrados.length} grupo(s); {gruposPendientes} con
              estudiantes pendientes
              {hayFiltros ? " con los filtros aplicados" : ""}.
            </p>
          </div>

          <div>
            <label
              htmlFor="anio-destino"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Año destino
            </label>
            <select
              id="anio-destino"
              className={
                anioDestinoFijo
                  ? `${claseSelect} cursor-not-allowed bg-slate-100 text-slate-600`
                  : claseSelect
              }
              value={
                anioDestinoFijo ? anioDestinoFijo.id : (anioDestinoId ?? "")
              }
              onChange={(e) =>
                setAnioDestinoId(e.target.value ? Number(e.target.value) : null)
              }
              disabled={anioDestinoFijo !== null}
            >
              {anioDestinoFijo ? (
                <option value={anioDestinoFijo.id}>
                  {anioDestinoFijo.anioLectivo} · {anioDestinoFijo.grupos}{" "}
                  grupo(s)
                </option>
              ) : (
                <>
                  <option value="">Selecciona un año</option>
                  {aniosDestinoDisponibles.map((anio) => (
                    <option key={anio.id} value={anio.id}>
                      {anio.anioLectivo} · {anio.grupos} grupo(s)
                    </option>
                  ))}
                </>
              )}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              {anioDestinoFijo
                ? "Año lectivo activo: es donde quedan inscritos los estudiantes promovidos."
                : "Elige el año donde quieres inscribir a los estudiantes."}
            </p>
          </div>
        </div>

        {cargando && (
          <p className="flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Calculando destinos…
          </p>
        )}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}

        {sugerencias && !cargando && (
          <>
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm text-slate-600">Aplicar a todos:</span>
                <Select
                  value={destinoMasivo}
                  onValueChange={(valor) => {
                    setDestinoMasivo("")
                    cambiarTodos(valor === SIN_DESTINO ? "" : valor)
                  }}
                >
                  <SelectTrigger
                    aria-label="Aplicar un destino a todos los estudiantes"
                    className="h-8 w-[230px] bg-white text-sm"
                  >
                    <SelectValue placeholder="Elegir destino…" />
                  </SelectTrigger>
                  <SelectContent className="max-h-96">
                    <SelectItem value={SIN_DESTINO}>
                      Sin destino (no continúa)
                    </SelectItem>
                    {sugerencias.gruposDisponibles.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>Promover</SelectLabel>
                        {ordenarPorModalidad(sugerencias.gruposDisponibles).map(
                          (grupo) => (
                            <SelectItem key={grupo.id} value={String(grupo.id)}>
                              <OpcionDestino grupo={grupo} />
                            </SelectItem>
                          ),
                        )}
                      </SelectGroup>
                    )}
                    {sugerencias.gruposRepeticion.length > 0 && (
                      <SelectGroup>
                        <SelectLabel>Repetir grado</SelectLabel>
                        {ordenarPorModalidad(sugerencias.gruposRepeticion).map(
                          (grupo) => (
                            <SelectItem key={grupo.id} value={String(grupo.id)}>
                              <OpcionDestino grupo={grupo} />
                            </SelectItem>
                          ),
                        )}
                      </SelectGroup>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {modalidadesDestino.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-xs text-slate-500">
                  <span className="font-medium">Color por modalidad:</span>
                  {modalidadesDestino.map(({ etiqueta, modalidad }) => (
                    <ChipModalidad
                      key={etiqueta}
                      modalidad={modalidad}
                      activa={
                        grupoOrigen !== null &&
                        etiqueta === etiquetaModalidad(grupoOrigen.modalidad)
                      }
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Estudiante
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Código
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Destino
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sugerencias.estudiantes.map((estudiante) => {
                    const valor = decisiones[estudiante.id] ?? ""
                    const esExcepcion =
                      valor !== String(estudiante.destinoSugeridoId ?? "")
                    const destinoElegido =
                      valor === "" ? null : (destinoPorId.get(valor) ?? null)
                    const colorElegido = destinoElegido
                      ? colorModalidad(destinoElegido.modalidad)
                      : null

                    return (
                      <tr
                        key={estudiante.id}
                        className="border-b border-slate-100 last:border-0 hover:bg-green-50/40"
                      >
                        <td className="px-3 py-3 font-medium text-slate-800">
                          <span className="flex items-center gap-2">
                            {estudiante.nombre}
                            {esExcepcion && (
                              <PencilLine className="h-3.5 w-3.5 text-amber-500" />
                            )}
                          </span>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-slate-500">
                          {estudiante.codigo}
                        </td>
                        <td className="px-3 py-3">
                          <Select
                            value={valor === "" ? SIN_DESTINO : valor}
                            onValueChange={(nuevo) =>
                              setDecisiones((previo) => ({
                                ...previo,
                                [estudiante.id]:
                                  nuevo === SIN_DESTINO ? "" : nuevo,
                              }))
                            }
                          >
                            <SelectTrigger
                              aria-label={`Destino de ${estudiante.nombre}`}
                              className="h-9 w-full max-w-[260px] bg-white text-sm"
                              style={
                                colorElegido
                                  ? { borderColor: colorElegido.base }
                                  : undefined
                              }
                            >
                              <SelectValue placeholder="Sin destino" />
                            </SelectTrigger>
                            <SelectContent className="max-h-96">
                              <SelectItem value={SIN_DESTINO}>
                                Sin destino (no continúa)
                              </SelectItem>
                              {sugerencias.gruposDisponibles.length > 0 && (
                                <SelectGroup>
                                  <SelectLabel>Promover</SelectLabel>
                                  {ordenarPorModalidad(
                                    sugerencias.gruposDisponibles,
                                  ).map((grupo) => (
                                    <SelectItem
                                      key={grupo.id}
                                      value={String(grupo.id)}
                                    >
                                      <OpcionDestino grupo={grupo} />
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              )}
                              {sugerencias.gruposRepeticion.length > 0 && (
                                <SelectGroup>
                                  <SelectLabel>Repetir grado</SelectLabel>
                                  {ordenarPorModalidad(
                                    sugerencias.gruposRepeticion,
                                  ).map((grupo) => (
                                    <SelectItem
                                      key={grupo.id}
                                      value={String(grupo.id)}
                                    >
                                      <OpcionDestino grupo={grupo} />
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              )}
                            </SelectContent>
                          </Select>
                          {esOtraModalidad(valor) && (
                            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-600">
                              <TriangleAlert className="h-3 w-3" />
                              Otra modalidad
                            </p>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm text-slate-500">
              <span>
                {sugerencias.estudiantes.length} estudiante(s) ·{" "}
                <span
                  className={
                    excepciones > 0 ? "font-medium text-amber-700" : ""
                  }
                >
                  {excepciones} excepción(es)
                </span>
              </span>
              <span className="flex flex-wrap gap-2">
                {resumen.map(([etiqueta, total]) => (
                  <span
                    key={etiqueta}
                    className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                  >
                    {etiqueta}: {total}
                  </span>
                ))}
              </span>
            </div>

            <Button
              type="button"
              onClick={aplicar}
              disabled={aplicando || sugerencias.estudiantes.length === 0}
              className="gap-2 bg-green-600 hover:bg-green-700"
            >
              {aplicando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Users className="h-4 w-4" />
              )}
              {aplicando ? "Promoviendo…" : "Promover estudiantes"}
            </Button>
          </>
        )}

        {resultado && (
          <div className="space-y-1 rounded-xl border border-green-200 bg-green-50/70 p-4 text-sm text-green-800">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4" />
              {resultado.estudiantesPromovidos} estudiante(s) promovido(s)
            </p>
            {resultado.estudiantesSinDestino > 0 && (
              <p className="text-green-700">
                {resultado.estudiantesSinDestino} estudiante(s) sin destino (no
                continúan).
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
