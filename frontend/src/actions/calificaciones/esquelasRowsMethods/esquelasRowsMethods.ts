import { HistorialCalificacion, EsquelaRowPayload } from "@/interfaces/calificaciones/EsquelaRow";
import { feching } from "@/utils/cliente-http"

export async function getEsquelaRow() {
    const endPoint = `/esquela_row`
    const response = await feching(endPoint, "no-cache", "GET");

    if (!response.data || response.error) {
        throw new Error(response?.error || "Error al obtener una esquela row");
    }

    return response.data
}

export async function getEsquelaRowById(id: number) {
    const endPoint = `/esquela_row/${id}`;
    const response = await feching(endPoint, "no-cache", "GET");

    if (!response.data || response.error) {
        throw new Error(response?.error || "error desconocido desde el front de obtener una esquela row")
    }

    return response.data;
}

/**
 * Expediente completo del estudiante (todos los años). El backend devuelve cada nota con
 * su año, el grupo donde quedó registrada y `enGrupoActual`, que es false cuando la nota
 * quedó archivada en el acta de otro grupo del mismo año (traslado de sección).
 */
export async function getHistorialCalificaciones(estudianteId: number): Promise<HistorialCalificacion[]> {
    const endPoint = `/esquela_row/estudiante/${estudianteId}/historial`;
    const response = await feching(endPoint, "no-cache", "GET");

    if (!response.data || response.error) {
        throw new Error(response?.error || "Error desde el frontend al obtener el historial de calificaciones");
    }

    return response.data;
}

export async function getEsquelaRowByEstudianteAndAnio(estudianteId: number, anioLectivo: number) {
    const endPoint = `/esquela_row/estudiante/${estudianteId}/anio/${anioLectivo}`;
    const response = await feching(endPoint, "no-cache", "GET");

    if (!response.data || response.error) {
        throw new Error(response?.error || "Error desde el frontend al obtener calificaciones por estudiante y año lectivo");
    }

    return response.data;
}


export async function saveEsquelaRow(esquelaRow: EsquelaRowPayload) {
    const endPoint = `/esquela_row`;
    const response = await feching(endPoint, "no-cache", "POST", esquelaRow)

    if (!response.data || response.error) {
        throw new Error(response?.error || "error desconocido desde el front de agregar una esquela row")
    }

    return response.data;
}

export async function updateEsquelaRow(id: number, esquelaRow: EsquelaRowPayload) {
    const endPoint = `/esquela_row/${id}`;
    const response = await feching(endPoint, "no-cache", "PUT", esquelaRow);
    if (!response || response.error) {
        throw new Error(response?.error || "error desconocido desde el front de actualizar una esquela row")
    }

    return response.data;
}

export async function deleteEsquelaRow(id: number) {
    const endPoint = `/esquela_row/${id}`;
    const response = await feching(endPoint, "no-cache", "DELETE")

    if (response.error) {
        throw new Error(response.error)
    }

    return response
}
