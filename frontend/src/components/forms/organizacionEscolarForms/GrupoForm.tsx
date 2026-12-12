"use client"
import { getGrados } from '@/actions/catalogos/gradoMethods';
import { getSecciones } from '@/actions/catalogos/seccionMethods';
import { getDocentes } from '@/actions/docentesMethods/docentesMethods';
import { saveGrupo, updateGrupo } from '@/actions/organizacionEscolarMethods/GrupoEscolarMethods/GrupoEscolarMethods';
import { getOrganizacionEscolar } from '@/actions/organizacionEscolarMethods/organizacionMethods';
import { Docente, Grado, GrupoEscolar, GrupoEscolarPayload, OrganizacionEscolar, Seccion } from '@/interfaces';
import { useToast } from '@/hooks/use-toast';
import React, { useEffect, useMemo, useState } from 'react'
import {
    combinacionesOcupadas,
    gradosSinOcupar,
    seccionesSinOcupar,
} from '@/utils/grupos';
import { nombreCompleto } from '@/utils/nombres';

interface GrupoFormProp {
    defaultValues?: GrupoEscolar | null;
    onSuccess: () => void | Promise<void>;
    organizacionEscolarFija?: OrganizacionEscolar | null;
}


export default function GrupoForm({ defaultValues, onSuccess, organizacionEscolarFija }: GrupoFormProp) {
    const { toast } = useToast();
    const [grado, setGrado] = useState<string>("")
    const [grados, setGrados] = useState<Grado[]>([])

    const [seccion, setSeccion] = useState<string>("")
    const [secciones, setSecciones] = useState<Seccion[]>([])



    const [docenteGuia, setDocenteGuia] = useState<string>("")
    const [docentes, setDocentes] = useState<Docente[]>([])

    const [organizacionEscolar, setOrganizacionEscolar] = useState<string>("")
    const [organizacionesEscolares, setOrgnizacionesEscolares] = useState<OrganizacionEscolar[]>([])
    const [isLoading, setIsLoading] = useState(false)


    const isEdit = Boolean(defaultValues?.id);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [
                    organizacionEscolarData,
                    gradoData,
                    seccionData,
                    docenteGuiaData,
                ] = await Promise.all([
                    getOrganizacionEscolar(),
                    getGrados(),
                    getSecciones(),
                    getDocentes(),
                ]);
                setOrgnizacionesEscolares(organizacionEscolarData)
                setGrados(gradoData);
                setSecciones(seccionData);
                setDocentes(docenteGuiaData);
            } catch (error) {
                /* error ignorado: no se registra en consola */
            }
        }
        fetchData();
    }, []);

    const organizacionSeleccionada = useMemo(
        () => organizacionesEscolares.find((org) => org.id === parseInt(organizacionEscolar)),
        [organizacionesEscolares, organizacionEscolar],
    );

    // Grado + sección ya registrados en la organización. El docente guía queda
    // fuera a propósito: se puede repetir en varios grupos.
    const ocupadas = useMemo(
        () => combinacionesOcupadas(organizacionSeleccionada?.grupos, defaultValues?.id),
        [organizacionSeleccionada, defaultValues?.id],
    );

    const gradosSeleccionables = useMemo(
        () => gradosSinOcupar(grados, secciones, ocupadas),
        [grados, secciones, ocupadas],
    );

    const seccionesSeleccionables = useMemo(
        () => seccionesSinOcupar(secciones, grado ? Number(grado) : null, ocupadas),
        [secciones, grado, ocupadas],
    );

    const handleGradoChange = (value: string) => {
        setGrado(value);
        setSeccion((actual) =>
            seccionesSinOcupar(secciones, Number(value), ocupadas).some(
                (seccion) => seccion.id.toString() === actual,
            )
                ? actual
                : "",
        );
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            const selectedOrganizacionEScolar = organizacionesEscolares.find((g) => g.id === parseInt(organizacionEscolar));
            const selectedGrado = grados.find((g) => g.id === parseInt(grado));
            const selectedSeccion = secciones.find((s) => s.id === parseInt(seccion));
            const selectedDocente = docentes.find((m) => m.id === parseInt(docenteGuia));

            // En creación todos los campos son obligatorios; en edición se puede modificar cualquier campo
            if (!isEdit && (!selectedOrganizacionEScolar || !selectedGrado || !selectedSeccion || !selectedDocente)) {
                toast({
                    title: "Campos requeridos",
                    description: "Completa todos los campos para guardar el grupo.",
                    variant: "destructive",
                });
                setIsLoading(false);
                return;
            }

            const grupoData: GrupoEscolarPayload = {};
            if (!isEdit && selectedOrganizacionEScolar) {
                grupoData.organizacionEscolar = selectedOrganizacionEScolar;
            }
            if (selectedGrado) grupoData.grado = selectedGrado;
            if (selectedSeccion) grupoData.seccion = selectedSeccion;
            if (selectedDocente) grupoData.docenteGuia = selectedDocente;
            // En edición, dejar el selector de docente vacío quita el docente guía.
            if (isEdit && !selectedDocente && defaultValues?.docenteGuia) {
                grupoData.docenteGuia = null;
            }

            if (isEdit && Object.keys(grupoData).length === 0) {
                toast({
                    title: "Sin cambios",
                    description: "Selecciona al menos un campo para actualizar el grupo.",
                    variant: "destructive",
                });
                return;
            }

            if (isEdit && defaultValues?.id) {
                await updateGrupo(defaultValues.id, grupoData);
                toast({
                    title: "Grupo actualizado",
                    description: "Se actualizo correctamente.",
                    variant: "success",
                });
            } else {
                await saveGrupo(grupoData)
                toast({
                    title: "Grupo creado",
                    description: "Se creo correctamente.",
                    variant: "success",
                });
            }
            await onSuccess();
        } catch (error) {
            toast({
                title: "Error al guardar",
                description: "Ocurrio un error al guardar el grupo.",
                variant: "destructive",
            });
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        if (defaultValues) {
            setOrganizacionEscolar(
                defaultValues.organizacionEscolar?.id?.toString() ||
                organizacionEscolarFija?.id?.toString() ||
                ""
            );
            setGrado(defaultValues.grado?.id?.toString() || "");
            setSeccion(defaultValues.seccion?.id?.toString() || "");
            setDocenteGuia(defaultValues.docenteGuia?.id?.toString() || "");

        }
    }, [defaultValues, organizacionEscolarFija])
    return (
        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto px-2">
            <h2 className="text-xl font-semibold text-gray-700">
                {isEdit ? "Editar Grupo" : "Agregar Nuevo Grupo"}
            </h2>
            <select
                name="organizacionEscolar"
                id="organizacionEscolar"
                className="w-full p-3 border rounded-xl border-gray-300 text-black focus:outline-none focus:ring-1 focus:ring-indigo-300 focus:border-indigo-300 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed"
                value={organizacionEscolar}
                onChange={(e) => setOrganizacionEscolar(e.target.value)}
                disabled={isEdit}
            >
                <option value="">Organizacion Escolar</option>
                {organizacionesEscolares?.map((r) => (
                    <option key={r.id} value={r.id}>
                        {r.anio_lectivo?.anio_lectivo} - {r.turno.turno} -
                        {r.turno.modalidad?.modalidad}
                    </option>
                ))}
            </select>
            <select
                name="grado"
                id="grado"
                className="w-full p-3 border rounded-xl border-gray-300 text-black focus:outline-none focus:ring-1 focus:ring-indigo-300 focus:border-indigo-300"
                value={grado}
                onChange={(e) => handleGradoChange(e.target.value)}
            >
                <option value="">Grado</option>
                {gradosSeleccionables?.map((r) => (
                    <option key={r.id} value={r.id}>
                        {r.grades}
                    </option>
                ))}
            </select>
            <select
                name="seccion"
                id="seccion"
                className="w-full p-3 border rounded-xl border-gray-300 text-black focus:outline-none focus:ring-1 focus:ring-indigo-300 focus:border-indigo-300"
                value={seccion}
                onChange={(e) => setSeccion(e.target.value)}
                disabled={!grado}
            >
                <option value="">
                    {grado ? "Sección" : "Selecciona un grado primero"}
                </option>
                {seccionesSeleccionables?.map((r) => (
                    <option key={r.id} value={r.id}>
                        {r.seccion}
                    </option>
                ))}
            </select>
            <select
                name="docente"
                id="docente"
                className="w-full p-3 border rounded-xl border-gray-300 text-black focus:outline-none focus:ring-1 focus:ring-indigo-300 focus:border-indigo-300"
                value={docenteGuia}
                onChange={(e) => setDocenteGuia(e.target.value)}
            >
                <option value="">Docente Guia</option>
                {docentes?.map((r) => (
                    <option key={r.id} value={r.id}>
                        {nombreCompleto(r)}
                    </option>
                ))}
            </select>
            <div className="flex justify-center">
                <button
                    type="submit"
                    className="px-20 py-2 bg-indigo-500 text-white rounded-md hover:bg-indigo-600 mb-6"
                    disabled={isLoading}
                >
                    {isLoading ? "Guardando..." : isEdit ? "Actualizar" : "Guardar"}
                </button>
            </div>
        </form>
    )
}
