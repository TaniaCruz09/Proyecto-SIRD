import { IsNotEmpty, IsNumber, IsObject, IsOptional, Max, Min } from "class-validator";
import { Asignatura } from "src/module/catalogos/entities/asignatura.entity";
import { Cortes } from "src/module/catalogos/entities/corte.entity";
import { NotaCualitativa } from "src/module/catalogos/entities/notaCualitativa.entity";
import { StudentEntity } from "src/module/createEstudents/students.entity";
import { EsquelaHeadEntity } from "../esquela_head/entities/squela_head.entity";

/**
 * Alta de una nota. No expone `id` a proposito: la PK la asigna la base.
 * Si el cliente pudiera elegirla, `save()` sobre un `id` existente haria un
 * UPDATE silencioso y reescribiria la nota de otro estudiante u otra acta.
 */
export class CreateEsquelaRowDto {
    @IsNotEmpty()
    @IsObject()
    estudiante: StudentEntity;

    @IsNotEmpty()
    @IsObject()
    asignatura: Asignatura;

    /**
     * Opcional: el backend deriva la nota cualitativa desde `notaCuantitativa`.
     * Si se envía, solo se acepta cuando coincide con el rango del catálogo.
     */
    @IsOptional()
    @IsObject()
    notaCualitativa?: NotaCualitativa;

    @IsNumber()
    @Min(0)
    @Max(100)
    notaCuantitativa: number

    @IsNotEmpty()
    corte: Cortes;

    @IsNotEmpty()
    @IsObject()
    esquelaHead: EsquelaHeadEntity;
}
