"use client"

import { useState, useEffect } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { User, UserCircle, Save, Edit, Trash2 } from "lucide-react"
import ConfirmDeletModal from "@/components/modals/modalConfirmDeletion"

type BandaNota = "reprobado" | "medio" | "alto" | "sinNota"

/**
 * Rango de la nota -> color de la fila.
 * Reprobado: menor a 60 · En rango: 60 a 89 · Destacado: 90 a 100.
 */
const calcularBanda = (valor: string): BandaNota => {
    const texto = valor.trim()
    if (texto === "") return "sinNota"

    const numero = Number(texto)
    if (!Number.isFinite(numero)) return "sinNota"
    if (numero < 60) return "reprobado"
    if (numero < 90) return "medio"

    return "alto"
}

const ESTILO_BANDA: Record<BandaNota, { card: string; chip: string; texto: string }> = {
    reprobado: {
        card: "bg-red-50 border-red-200 border-l-4 border-l-red-400 hover:bg-red-100/70",
        chip: "bg-red-100 text-red-700 border-red-200",
        texto: "Reprobado · menos de 60",
    },
    medio: {
        card: "bg-blue-50 border-blue-200 border-l-4 border-l-blue-400 hover:bg-blue-100/70",
        chip: "bg-blue-100 text-blue-700 border-blue-200",
        texto: "En rango · 60 a 89",
    },
    alto: {
        card: "bg-emerald-50 border-emerald-200 border-l-4 border-l-emerald-400 hover:bg-emerald-100/70",
        chip: "bg-emerald-100 text-emerald-700 border-emerald-200",
        texto: "Destacado · 90 a 100",
    },
    sinNota: {
        card: "bg-card border-border hover:shadow-md",
        chip: "bg-muted text-muted-foreground border-border",
        texto: "Sin nota asignada",
    },
}

interface Props {
    estudiante: any
    asignaturaId: number
    corteActivo: number
    guardando: boolean
    getInitials: (name: string) => string
    onGuardar: (estudiante: any, asignaturaId: number, nota: string, setNotaBD: (nota: string) => void, isUpdate: boolean) => Promise<void> | void
    onEliminar?: (estudianteId: number, asignaturaId: number) => Promise<void>
    notaBD?: { id?: number; notaCuantitativa?: number; notaCualitativa?: { id: number; nombre?: string; abreviatura?: string } }
    isAnioActivo: boolean
    isCorteEditable: boolean
    corteBloqueadoMensaje?: string
}

export default function EstudianteRow({
    estudiante,
    asignaturaId,
    corteActivo,
    guardando,
    getInitials,
    onGuardar,
    onEliminar,
    notaBD,
    isAnioActivo,
    isCorteEditable,
    corteBloqueadoMensaje,
}: Props) {
    // usamos string para permitir borrar y editar libremente
    const inicial = typeof notaBD?.notaCuantitativa !== "undefined" ? String(notaBD.notaCuantitativa) : ""
    const [notaLocal, setNotaLocal] = useState<string>(inicial)
    const [editando, setEditando] = useState<boolean>(inicial === "")
    const [showConfirmDelete, setShowConfirmDelete] = useState(false)

    // si cambia la nota desde fuera (backend), actualizamos
    useEffect(() => {
        const nueva = typeof notaBD?.notaCuantitativa !== "undefined" ? String(notaBD.notaCuantitativa) : ""
        setNotaLocal(nueva)
        setEditando(nueva === "")
    }, [notaBD, asignaturaId, corteActivo])

    const banda = calcularBanda(notaLocal)
    const estilo = ESTILO_BANDA[banda]

    const handleGuardarClick = async () => {
        const valor = notaLocal.trim()
        if (valor === "") return alert("Debe ingresar una nota antes de guardar")

        const notaNumerica = Number(valor)
        // 👉 SI EXISTE NOTA EN BD → HACER UPDATE
        if (notaBD && typeof notaBD.notaCuantitativa !== "undefined") {
            await onGuardar(
                estudiante,
                asignaturaId,
                valor,
                (notaActualizada: string) => {
                    setNotaLocal(notaActualizada)
                    setEditando(false)   // se regresa a modo NO edición
                },
                true // <-- señalamos que es ACTUALIZACIÓN
            )
            return
        }

        // 👉 SI NO EXISTE NOTA → GUARDAR NUEVA
        await onGuardar(
            estudiante,
            asignaturaId,
            valor,
            (notaNueva: string) => {
                setNotaLocal(notaNueva)
                setEditando(false)
            },
            false // <-- señalamos que es NUEVO registro
        )
    }


    return (
        <Card className={`transition-colors ${estilo.card}`}>
            <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">

                    {/* Foto */}
                    <div className="col-span-1 flex justify-center">
                        <Avatar className="h-12 w-12 border-2 border-primary/20">
                            {estudiante.foto ? (
                                <AvatarImage src={estudiante.foto} />
                            ) : (
                                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                    {getInitials(`${estudiante.nombre} ${estudiante.apellido}`)}
                                </AvatarFallback>
                            )}
                        </Avatar>
                    </div>

                    {/* Nombre */}
                    <div className="col-span-3">
                        <Label className="text-xs text-muted-foreground md:hidden">Nombre</Label>
                        <p className="font-semibold">{estudiante.nombre} {estudiante.apellido}</p>
                    </div>

                    {/* Código */}
                    <div className="col-span-3">
                        <Label className="text-xs text-muted-foreground md:hidden">Código</Label>
                        <p className="font-mono font-semibold">{estudiante.codigo}</p>
                    </div>

                    {/* Sexo */}
                    <div className="col-span-1 flex justify-center">
                        <Badge variant="outline" className={estudiante.sexo === "M" ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-pink-50 text-pink-700 border-pink-200"}>
                            {estudiante.sexo === "M" ? <><User className="h-3 w-3 mr-1" /> M</> : <><UserCircle className="h-3 w-3 mr-1" /> F</>}
                        </Badge>
                    </div>

                    {/* Nota */}
                    <div className="col-span-4 flex flex-col items-center gap-1.5">
                        <div className="flex w-full items-center justify-center gap-2">
                            <Input
                                type="text" // text para controlar con string y permitir borrar
                                inputMode="numeric"
                                pattern="[0-9]*"
                                placeholder="0-100"
                                value={notaLocal}
                                readOnly={!isAnioActivo || !isCorteEditable}
                                title={corteBloqueadoMensaje}
                                onChange={(e) => {
                                    // permitimos borrar y solo números hasta 3 dígitos
                                    const v = e.target.value
                                    if (v === "" || (/^\d{1,3}$/.test(v) && Number(v) <= 100)) {
                                        setNotaLocal(v)
                                    }
                                }}
                                disabled={!editando || guardando || !isCorteEditable || !isAnioActivo}
                                className="text-center text-lg font-semibold h-12 border-2 bg-white focus:border-primary disabled:bg-white disabled:text-foreground disabled:opacity-100 disabled:cursor-not-allowed"
                            />

                            {editando ? (
                                <Button
                                    size="icon"
                                    variant="secondary"
                                    onClick={handleGuardarClick}
                                    disabled={!isAnioActivo || !isCorteEditable || guardando || notaLocal.trim() === ""}
                                    title={corteBloqueadoMensaje}
                                >
                                    <Save className="h-4 w-4" />
                                </Button>
                            ) : (
                                <>
                                <Button
                                    size="icon"
                                    onClick={() => setEditando(true)}
                                    disabled={!isAnioActivo || !isCorteEditable}
                                    className="bg-orange-500 text-white border border-orange-500 shadow-sm hover:bg-orange-600 hover:text-white disabled:border-orange-200 disabled:bg-orange-200 disabled:text-white/90"
                                    title={isAnioActivo && isCorteEditable ? "Editar calificación" : corteBloqueadoMensaje}
                                >
                                    <Edit className="h-4 w-4" />
                                </Button>
                                {notaBD?.id && onEliminar && (
                                    <>
                                    <Button
                                        size="icon"
                                        variant="ghost"
                                        onClick={() => setShowConfirmDelete(true)}
                                        disabled={!isAnioActivo || !isCorteEditable || guardando}
                                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                        title="Eliminar calificación"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                    <ConfirmDeletModal
                                        onshow={showConfirmDelete}
                                        title="¿Eliminar calificación?"
                                        description="Esta acción no se puede deshacer. La calificación será eliminada."
                                        onCancel={() => setShowConfirmDelete(false)}
                                        onConfirm={async () => {
                                            await onEliminar(estudiante.id, asignaturaId)
                                            setShowConfirmDelete(false)
                                            setNotaLocal("")
                                            setEditando(true)
                                        }}
                                    />
                                    </>
                                )}
                                </>
                            )}
                        </div>

                        {/* La banda se anuncia con texto además del color */}
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${estilo.chip}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                            {estilo.texto}
                        </span>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
