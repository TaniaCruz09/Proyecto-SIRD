import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from "class-validator";


export class GradesDto{
    @IsNumber()
    @IsOptional()
    readonly id: number;

    @IsString()
    @IsNotEmpty()
    readonly grades: string

    /**
     * Posición del grado dentro de la secuencia académica (1 = primero).
     * Es la que usa la promoción para calcular el grado siguiente, por eso
     * si se omite al crear el servicio la asigna al final de la secuencia.
     */
    @IsOptional()
    @IsInt({ message: 'La secuencia del grado debe ser un número entero' })
    @Min(1, { message: 'La secuencia del grado debe ser mayor o igual a 1' })
    readonly orden?: number

    /*created_at: Date
    update_at: Date
    user_id: number
    user_update_id: number*/

}
