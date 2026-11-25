import { RendimientoGrupoReporte } from "@/interfaces/calificaciones/RendimientoGrupo"
import { feching } from "@/utils/cliente-http"

export async function getRendimientoGrupo(
    grupoId: number,
    vista = "FINAL",
): Promise<RendimientoGrupoReporte> {
    const endPoint = `/rendimiento/grupo/${grupoId}?vista=${encodeURIComponent(vista)}`;
    const response = await feching(endPoint, "no-cache", "GET");

    if (!response?.data || response.error) {
        throw new Error(response?.error || "Error al obtener el rendimiento del grupo");
    }

    return response.data as RendimientoGrupoReporte;
}
