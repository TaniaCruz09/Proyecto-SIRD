import type { NivelAcademico } from "./NivelAcademicoInterface";

export interface Profesion {
    id: number,
    profession: string
    academic_level_id?: number | null
    academic_level?: NivelAcademico | null
}

export interface ProfesionPayload {
    profession: string
    academic_level_id?: number | null
}