"use client"
import { getGrados } from '@/actions/catalogos/gradoMethods';
import { getSecciones } from '@/actions/catalogos/seccionMethods';
import { getDocentes } from '@/actions/docentesMethods/docentesMethods';
import { getOrganizacionEscolarById } from '@/actions/organizacionEscolarMethods/organizacionMethods';
import { useToast } from '@/hooks/use-toast';
import { Docente, Grado, GrupoEscolar, GrupoEscolarPayload, Seccion, } from '@/interfaces';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
    combinacionesOcupadas,
    gradosSinOcupar,
    seccionesSinOcupar,
} from '@/utils/grupos';
import { saveGrupo } from '@/actions/organizacionEscolarMethods/GrupoEscolarMethods/GrupoEscolarMethods';
import { Button } from "@/components/ui/button"

interface GrupoTableForm {
    idOrganizacion: number;
    /** Grupos actuales de la organización; el padre los refresca al crear o borrar. */
    gruposExistentes: GrupoEscolar[];
    onSuccess: () => void | Promise<void>
}

export default function GrupoTableForm({ idOrganizacion, gruposExistentes, onSuccess }: GrupoTableForm) {
    const { toast } = useToast()


    const [grados, setGrados] = useState<Grado[]>([])
    const [secciones, setSecciones] = useState<Seccion[]>([])
    const [docentes, setDocentes] = useState<Docente[]>([])
    // Copia local de los grupos: el padre la refresca al borrar/editar y aquí se
    // vuelve a pedir al servidor para no depender de un estado desactualizado.
    const [gruposActuales, setGruposActuales] = useState<GrupoEscolar[]>(gruposExistentes ?? [])

    const [formData, setFormData] = useState({
        grado: "",
        seccion: "",
        docenteGuia: "",
    });

    const [loading, setLoading] = useState(false)

    const fetchData = useCallback(async () => {
        try {
            const [gradoData, seccionData, docenteGuiaData] = await Promise.all([
                getGrados(),
                getSecciones(),
                getDocentes(),
            ])
            setGrados(gradoData)
            setSecciones(seccionData)
            setDocentes(docenteGuiaData)
        } catch (error) {
            toast({
                title: "Error",
                description: "No se pudieron cargar los datos del formulario",
                variant: "destructive",
            })
        }
    }, [toast])

    const refreshGrupos = useCallback(async () => {
        try {
            const organizacion = await getOrganizacionEscolarById(idOrganizacion)
            setGruposActuales(organizacion?.grupos ?? [])
        } catch (error) {
            /* si falla se conserva la lista que ya estaba en pantalla */
        }
    }, [idOrganizacion])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    useEffect(() => {
        refreshGrupos()
    }, [refreshGrupos])

    // Cada vez que el padre recarga la organización (crear, editar o borrar
    // grupos) se toma esa lista como la más reciente.
    useEffect(() => {
        setGruposActuales(gruposExistentes ?? [])
    }, [gruposExistentes])

    // Grado + sección ya creados en esta organización: no se vuelven a ofrecer.
    const ocupadas = useMemo(
        () => combinacionesOcupadas(gruposActuales),
        [gruposActuales],
    )
    const gradosSeleccionables = useMemo(
        () => gradosSinOcupar(grados, secciones, ocupadas),
        [grados, secciones, ocupadas],
    )
    const seccionesSeleccionables = useMemo(
        () => seccionesSinOcupar(secciones, formData.grado ? Number(formData.grado) : null, ocupadas),
        [secciones, formData.grado, ocupadas],
    )

    // Maneja cambios de los inputs
    const handleSlectChange = (name: string, value: string) => {
        if (name === "grado") {
            setFormData((prev) => {
                const seccionSigueDisponible = seccionesSinOcupar(
                    secciones,
                    Number(value),
                    ocupadas,
                ).some((seccion) => seccion.id.toString() === prev.seccion);

                return {
                    ...prev,
                    grado: value,
                    seccion: seccionSigueDisponible ? prev.seccion : "",
                };
            });
            return;
        }

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true)
        try {
            if (!formData.grado || !formData.seccion || !formData.docenteGuia) {
                toast({
                    title: "Error",
                    description: "Todos los campos son obligatorios",
                    variant: "destructive",
                })
                return
            }

            const payload: GrupoEscolarPayload = {
                organizacionEscolar: { id: idOrganizacion },
                grado: { id: parseInt(formData.grado) },
                seccion: { id: parseInt(formData.seccion) },
                docenteGuia: { id: parseInt(formData.docenteGuia) }
            }

            await saveGrupo(payload)
            await refreshGrupos()
            await onSuccess()
            setFormData({
                grado: "",
                seccion: "",
                docenteGuia: "",
            });

            toast({
                title: "Éxito",
                description: "Grupo agregado correctamente",
            })
        } catch (error) {
            toast({
                title: "Error",
                description: "No se pudo guardar el grupo",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <div>
            {/* Formulario para agregar grupos */}
            <Card className="bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-emerald-800">
                        <Plus className="h-5 w-5" />
                        Agregar Nuevo Grupo
                    </CardTitle>
                    <CardDescription className="text-emerald-700">
                        Configura un nuevo grupo con su docente guía para esta organización escolar
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        {/* Grado */}
                        <div className="space-y-2">
                            <Label htmlFor="grado" className="text-slate-700">
                                Grado *
                            </Label>
                            <Select value={formData.grado} onValueChange={(value) => handleSlectChange("grado", value)}>
                                <SelectTrigger className="bg-white border-slate-300">
                                    <SelectValue placeholder="Selecciona grado" />
                                </SelectTrigger>
                                <SelectContent>
                                    {gradosSeleccionables.length > 0 ? (
                                        gradosSeleccionables.map((grado) => (
                                            <SelectItem key={grado.id} value={grado.id.toString()}>
                                                {grado.grades || grado.grades}
                                            </SelectItem>
                                        ))
                                    ) : (
                                        <p className="px-3 py-2 text-sm text-slate-500">
                                            Todos los grados ya tienen sus secciones registradas.
                                        </p>
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="seccion" className="text-slate-700">
                                Sección *
                            </Label>
                            <Select
                                value={formData.seccion}
                                onValueChange={(value) => handleSlectChange("seccion", value)}
                                disabled={!formData.grado}
                            >
                                <SelectTrigger className="bg-white border-slate-300">
                                    <SelectValue placeholder="Selecciona sección" />
                                </SelectTrigger>
                                <SelectContent>
                                    {seccionesSeleccionables.length > 0 ? (
                                        seccionesSeleccionables.map((seccion) => (
                                            <SelectItem key={seccion.id} value={seccion.id.toString()}>
                                                {seccion.seccion || seccion.seccion}
                                            </SelectItem>
                                        ))
                                    ) : (
                                        <p className="px-3 py-2 text-sm text-slate-500">
                                            {formData.grado
                                                ? "Este grado ya tiene todas sus secciones registradas."
                                                : "Selecciona un grado para ver las secciones libres."}
                                        </p>
                                    )}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="docente" className="text-slate-700">
                                Docente Guía *
                            </Label>
                            <Select
                                value={formData.docenteGuia}
                                onValueChange={(value) => handleSlectChange("docenteGuia", value)}
                            >
                                <SelectTrigger className="bg-white border-slate-300">
                                    <SelectValue placeholder="Selecciona docente" />
                                </SelectTrigger>
                                <SelectContent>
                                    {docentes.map((docente) => (
                                        <SelectItem key={docente.id} value={docente.id.toString()}>
                                            {`${docente.nombres} ${docente.apellido_paterno} ${docente.apellido_materno}`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="flex items-end">
                            <Button onClick={handleSubmit} className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading}>
                                <Plus className="h-4 w-4 mr-2" />
                                {loading ? "Agregando..." : "Agregar"}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
