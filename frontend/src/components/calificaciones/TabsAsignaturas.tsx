"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import ListaEstudiantes from "./ListaEstudiantes"
import { Badge } from "@/components/ui/badge"
import { BookOpen, Check } from "lucide-react"

export default function TabsAsignaturas({
    asignaturas,
    estudiantes,
    corteActivo,
    cortes,
    getInitials,
    anioLectivo,
    handleGuardarIndividual,
    handleEliminarNota,
    asignaturaActiva,
    setAsignaturaActiva,
    guardando,
    isAnioActivo,
    isCorteEditable,
    corteBloqueadoMensaje,
}: any) {
    return (
        <Tabs
            value={asignaturaActiva?.toString()}
            onValueChange={(v) => setAsignaturaActiva(Number(v))}
        >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className="text-sm font-semibold text-slate-900">Materias del grupo</p>
                    <p className="text-sm text-muted-foreground">Selecciona la materia a la que asignarás las notas.</p>
                </div>
                <Badge variant="outline">{asignaturas.length} {asignaturas.length === 1 ? "materia" : "materias"}</Badge>
            </div>
            <TabsList
                aria-label="Selecciona una materia"
                className="grid h-auto w-full grid-cols-1 gap-2 rounded-xl bg-slate-100 p-2 sm:grid-cols-2 lg:grid-cols-3"
            >
                {asignaturas.map((as: any) => (
                    <TabsTrigger
                        key={as.id}
                        value={String(as.id)}
                        className="group h-auto min-h-16 justify-start gap-3 whitespace-normal rounded-lg border border-slate-200 bg-white px-3 py-3 text-left shadow-sm hover:border-blue-300 hover:bg-blue-50 data-[state=active]:border-blue-700 data-[state=active]:bg-blue-700 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:ring-2 data-[state=active]:ring-blue-200"
                    >
                        <BookOpen className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 flex-1">
                            <span className="block break-words leading-snug">{as.nombre}</span>
                            <span className="mt-1 block text-xs font-normal opacity-70">Código: {as.codigo}</span>
                        </span>
                        <Check className="h-4 w-4 shrink-0 opacity-0 group-data-[state=active]:opacity-100" />
                    </TabsTrigger>
                ))}
            </TabsList>

            {asignaturas.map((asignatura: any) => (
                <TabsContent key={asignatura.id} value={String(asignatura.id)} className="mt-6">
                    <Card>
                        <CardHeader className="border-b border-blue-100 bg-gradient-to-r from-blue-50 to-white">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <Badge className="mb-2 bg-blue-700 text-white">
                                        <Check className="mr-1 h-3 w-3" />
                                        Materia seleccionada
                                    </Badge>
                                    <CardTitle className="text-xl sm:text-2xl">{asignatura.nombre}</CardTitle>
                                    <CardDescription className="mt-1">
                                        Captura de calificaciones
                                        {cortes.find((c: any) => c.id === corteActivo)?.corte
                                            ? ` · ${cortes.find((c: any) => c.id === corteActivo)?.corte}`
                                            : ""}
                                    </CardDescription>
                                </div>
                                <Badge variant="outline" className="w-fit">{asignatura.codigo}</Badge>
                            </div>
                        </CardHeader>

                        <CardContent>
                            <ListaEstudiantes
                                estudiantes={estudiantes}
                                asignatura={asignatura}
                                corteActivo={corteActivo}
                                guardando={guardando}
                                getInitials={getInitials}
                                anioLectivo={anioLectivo}
                                handleGuardarIndividual={handleGuardarIndividual}
                                handleEliminarNota={handleEliminarNota}
                                isAnioActivo={isAnioActivo}
                                isCorteEditable={isCorteEditable}
                                corteBloqueadoMensaje={corteBloqueadoMensaje}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>
            ))}
        </Tabs>
    )
}
