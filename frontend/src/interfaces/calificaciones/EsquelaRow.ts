import { Asignatura } from "../catalogoInterface/AsignaturaInterface";
import { Corte } from "../catalogoInterface/corteEvaluativoInterface";
import { NotaCualitativa } from "../catalogoInterface/notaCualitativaInterface";
import RegisterEstudent from "../registerEstudentInterface";
import { EsquelaHeadInterface } from "./EsquelaHead";

export interface EsquelaRow {
    id: number,
    estudiante: RegisterEstudent,
    asignatura: Asignatura,
    notaCualitativa: NotaCualitativa,
    notaCuantitativa: number,
    corte: Corte,
    esquelaHead: EsquelaHeadInterface
}

/**
 * Nota del expediente con su contexto académico resuelto por el backend.
 * `enGrupoActual` es false cuando la nota quedó archivada en el acta de un grupo
 * distinto al que el estudiante cursa hoy en ese mismo año lectivo.
 */
export interface HistorialCalificacion extends EsquelaRow {
    anioLectivo: number | null
    grupoId: number | null
    grupoNombre: string
    enGrupoActual: boolean
}

export interface EsquelaRowPayload {
    estudiante: { id: number };
    asignatura: { id: number };
    /** La deriva el backend a partir de `notaCuantitativa`; solo se envía como verificación. */
    notaCualitativa?: { id: number };
    notaCuantitativa?: number;
    corte: { id: number };
    esquelaHead: { id: number };
}