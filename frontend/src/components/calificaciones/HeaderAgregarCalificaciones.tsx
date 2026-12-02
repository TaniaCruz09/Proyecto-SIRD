"use client"

import { Button } from "@/components/ui/button"
import { ArrowLeft, BookOpen } from "lucide-react"

interface Props {
    grupoNombre?: string
    anioId?: string | number
    modalidad?: string
    onVolver?: () => void
}

const capitalizar = (valor?: string | number | null) => {
    const texto = String(valor ?? "").trim()
    if (!texto) return ""

    return texto.charAt(0).toUpperCase() + texto.slice(1)
}

export default function HeaderAgregarCalificaciones({ grupoNombre, anioId, modalidad, onVolver }: Props) {
    const datos = [
        { etiqueta: "Grupo", valor: capitalizar(grupoNombre) },
        { etiqueta: "Año lectivo", valor: capitalizar(anioId) },
        { etiqueta: "Modalidad", valor: capitalizar(modalidad) },
    ].filter((item) => item.valor)

    return (
        <header className="mb-8 space-y-4">
            <div className="flex w-full justify-start">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={onVolver}
                    className="gap-1.5 border-border bg-white text-sm font-medium text-foreground shadow-sm hover:bg-slate-50 hover:text-foreground"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Volver
                </Button>
            </div>

            <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <BookOpen className="h-6 w-6 text-primary" />
                </div>

                <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                        Agregar calificaciones
                    </h1>

                    {datos.length > 0 && (
                        <dl className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border/60 bg-muted/40 px-3 py-2">
                            {datos.map((item) => (
                                <div key={item.etiqueta} className="flex items-baseline gap-1.5">
                                    <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                        {item.etiqueta}
                                    </dt>
                                    <dd className="text-sm font-semibold leading-none text-foreground tabular-nums">
                                        {item.valor}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    )}
                </div>
            </div>
        </header>
    )
}
