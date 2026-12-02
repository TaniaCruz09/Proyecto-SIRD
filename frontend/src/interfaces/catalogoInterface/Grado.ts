import { GrupoEscolar } from "../organizacionEscolarInterface/grupoInterface"


export interface Grado {
    id: number,
    grades: string,
    /** Posición en la secuencia académica (1 = primero). */
    orden?: number | null,
    grupos?: GrupoEscolar
}

export interface GradoPayload {
    grades?: string
    orden?: number | null
    grupos?: GrupoEscolar
}