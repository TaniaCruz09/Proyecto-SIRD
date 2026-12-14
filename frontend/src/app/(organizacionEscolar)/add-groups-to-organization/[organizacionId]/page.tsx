"use client"
import { useEffect, useState } from "react"
import { AvisoSoloLectura } from "@/components/common/AvisoSoloLectura"
import { anioEstaActivo } from "@/utils/anio-lectivo"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, BookOpen, CalendarDays, ChevronRight, Clock, GraduationCap, Lock, Trash2, UserCheck, Users } from "lucide-react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import type {
    OrganizacionEscolar,
} from "@/interfaces"
import GrupoTableForm from "@/components/forms/organizacionEscolarForms/GrupoTableForm"
import { getOrganizacionEscolarById } from "@/actions/organizacionEscolarMethods/organizacionMethods"
import { deleteGrupo } from "@/actions/organizacionEscolarMethods/GrupoEscolarMethods/GrupoEscolarMethods"
import { useToast } from "@/hooks/use-toast"
import ConfirmDialog from "@/components/modals/organizacionEscolar/grupoConAsignatura/ConfirmAccion"
import EditGrupoModal from "@/components/modals/organizacionEscolar/gruposEscolares/EditGrupoModal"

export default function OrganizationGroups() {
    const { organizacionId } = useParams();
    const router = useRouter()
    const { toast } = useToast()
    const [organizacionEscolar, setOrganizacionEscolar] = useState<OrganizacionEscolar>()
    const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null)
    const [groupToDelete, setGroupToDelete] = useState<{ id: number; label: string } | null>(null)

    const fetchOrganizacionEscolarById = async () => {
        try {
            const response = await getOrganizacionEscolarById(Number(organizacionId))
            setOrganizacionEscolar(response)
        } catch (error: unknown) {
            /* error ignorado: no se registra en consola */
        }
    }

    useEffect(() => {
        fetchOrganizacionEscolarById()
    }, [])

    const confirmDeleteGroup = (groupId: number, label: string) => {
        setGroupToDelete({ id: groupId, label })
    }

    const handleDeleteGroup = async () => {
        if (!groupToDelete) return
        try {
            setDeletingGroupId(groupToDelete.id)
            await deleteGrupo(groupToDelete.id)
            toast({
                title: "Grupo eliminado",
                description: "Se elimino el grupo con sus materias y estudiantes asignados.",
                variant: "success",
            })
            await fetchOrganizacionEscolarById()
        } catch (error: any) {
            toast({
                title: "No se pudo eliminar",
                description: error?.message || "Ocurrio un error al eliminar el grupo.",
                variant: "destructive",
            })
        } finally {
            setGroupToDelete(null)
            setDeletingGroupId(null)
        }
    }

    const anio = organizacionEscolar?.anio_lectivo
    const editable = anioEstaActivo(anio?.isActive)

    const capitalizar = (valor?: string | null) => {
        if (!valor) return "N/A"
        return valor.charAt(0).toUpperCase() + valor.slice(1).toLowerCase()
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6 mt-8">
            {/* Header */}
            <div className="space-y-4 text-left">
                <Link href={`/admin/home`} className="inline-flex">
                    <Button variant="outline" size="sm" className="bg-white">
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Volver
                    </Button>
                </Link>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                                <Users className="h-5 w-5" />
                            </span>
                            <div className="min-w-0">
                                <h1 className="text-xl font-bold leading-tight text-slate-900 sm:text-2xl">
                                    Grupos
                                </h1>
                                <p className="mt-1 text-sm text-slate-500">
                                    Modalidad {capitalizar(organizacionEscolar?.turno?.modalidad?.modalidad)}
                                </p>
                            </div>
                        </div>

                        <dl className="grid shrink-0 grid-cols-2 gap-x-8 gap-y-3 border-t border-slate-100 pt-4 sm:border-t-0 sm:border-l sm:pl-8 sm:pt-0">
                            <div>
                                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    <Clock className="h-3.5 w-3.5" />
                                    Turno
                                </dt>
                                <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                                    {capitalizar(organizacionEscolar?.turno?.turno)}
                                </dd>
                            </div>
                            <div>
                                <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                    <CalendarDays className="h-3.5 w-3.5" />
                                    Año lectivo
                                </dt>
                                <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                                    {anio?.anio_lectivo ?? "N/A"}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>
            </div>

            {anio && !editable && <AvisoSoloLectura anio={anio?.anio_lectivo} className="text-left" />}

            {/* Formulario para agregar grupos */}
            {editable && (
                <GrupoTableForm
                    idOrganizacion={Number(organizacionId)}
                    gruposExistentes={organizacionEscolar?.grupos ?? []}
                    onSuccess={fetchOrganizacionEscolarById}
                />
            )}


            {/* Lista de grupos */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-slate-800">
                        <Users className="h-5 w-5" />
                        Grupos Configurados ({organizacionEscolar?.grupos?.length})
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {organizacionEscolar?.grupos?.length === 0 ? (
                        <div className="text-center py-12">
                            <GraduationCap className="h-12 w-12 text-slate-400 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-slate-600 mb-2">No hay grupos configurados</h3>
                            <p className="text-slate-500">Agrega el primer grupo para esta organización escolar.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {organizacionEscolar?.grupos?.map((g) => (
                                (() => {
                                    const relacionesEstudiantes = (g.grupoAsignaturaDocente || [])
                                        .flatMap((rel) => rel?.gruposConEstudiantes || [])

                                    const totalEstudiantes = new Set(
                                        relacionesEstudiantes
                                            .map((relacion) => relacion?.estudiante?.id)
                                            .filter((id) => Number.isFinite(Number(id)))
                                    ).size

                                    const totalEstudiantesInactivos = new Set(
                                        relacionesEstudiantes
                                            .filter((relacion) => relacion?.activo === false)
                                            .map((relacion) => relacion?.estudiante?.id)
                                            .filter((id) => Number.isFinite(Number(id)))
                                    ).size

                                    const totalMaterias = new Set(
                                        (g.grupoAsignaturaDocente || [])
                                            .map((rel) => rel?.asignatura?.id)
                                            .filter((id) => Number.isFinite(Number(id)))
                                    ).size

                                    return (
                                <Card key={g.id} className="bg-slate-50 border-slate-200 hover:shadow-md transition-shadow">
                                    <CardContent className="p-4">
                                        <div className="flex items-center justify-between mb-3">
                                            <h4 className="font-semibold text-slate-800">
                                                {(g.grado?.grades)} - {g.seccion?.seccion ?? "N/A"} - {(organizacionEscolar?.turno?.turno ?? "N/A")}
                                            </h4>
                                            <div className="flex items-center gap-2">
                                                {editable ? (
                                                    <>
                                                        <EditGrupoModal grupo={g} fetchGrupos={fetchOrganizacionEscolarById} organizacionEscolarFija={organizacionEscolar} />
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => confirmDeleteGroup(g.id, `${g.grado?.grades ?? "N/A"} - ${g.seccion?.seccion ?? "N/A"} - ${organizacionEscolar?.turno?.turno ?? "N/A"}`)}
                                                            disabled={deletingGroupId === g.id}
                                                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </>
                                                ) : (
                                                    <span title="Año lectivo inactivo: solo lectura" className="inline-flex">
                                                        <Lock className="h-4 w-4 text-slate-300" />
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="space-y-2 mb-4">
                                            <div className="flex items-center gap-2 text-sm">
                                                <UserCheck className="h-4 w-4 text-blue-600" />
                                                <span className="text-slate-600">Docente Guía:</span>
                                                {g.docenteGuia ? (
                                                    <span className="font-medium text-slate-800">
                                                        {`${g.docenteGuia.nombres} ${g.docenteGuia.apellido_paterno}`}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400 italic">No asignado</span>
                                                )}
                                            </div>

                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-600">Estudiantes: {totalEstudiantes}</span>
                                            </div>
                                            <div className="flex justify-between text-sm">
                                                <span className="text-slate-600">Materias: {totalMaterias}</span>
                                            </div>
                                            <div className="flex justify-between text-sm">
                                                <span className="text-red-600">Inactivos: {totalEstudiantesInactivos}</span>
                                            </div>
                                        </div>


                                        <div className="space-y-2">
                                            <Button
                                                variant="outline" size="sm"
                                                className="w-full justify-between bg-transparent"
                                                onClick={() => router.push(`/add-clases-organizacion-escolar/${g.id}`)}
                                            >

                                                <span className="flex items-center gap-2">
                                                    <BookOpen className="h-4 w-4" />
                                                    Materias
                                                </span>
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>

                                            <Button
                                                variant="outline" size="sm"
                                                className="w-full justify-between bg-transparent"
                                                onClick={() => router.push(`/add-students-to-group/${g.id}`)}
                                                disabled={totalMaterias === 0}
                                                title={
                                                    totalMaterias === 0
                                                        ? "Debes agregar al menos una materia antes de asignar estudiantes"
                                                        : undefined
                                                }
                                            >

                                                <span className="flex items-center gap-2">
                                                    <Users className="h-4 w-4" />
                                                    Estudiantes
                                                </span>
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>
                                            {totalMaterias === 0 && (
                                                <p className="text-xs text-slate-400 text-center -mt-1">
                                                    Agrega al menos una materia para habilitar estudiantes
                                                </p>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>
                                    )
                                })()
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            <ConfirmDialog
                isOpen={!!groupToDelete}
                title="Eliminar grupo de forma permanente"
                message={
                    <span>
                        Estas a punto de eliminar el grupo <strong>{groupToDelete?.label}</strong>. Esta accion borrara tambien sus materias y estudiantes asignados, y no se puede deshacer.
                    </span>
                }
                onCancel={() => setGroupToDelete(null)}
                onConfirm={handleDeleteGroup}
            />
        </div>
    )
}

