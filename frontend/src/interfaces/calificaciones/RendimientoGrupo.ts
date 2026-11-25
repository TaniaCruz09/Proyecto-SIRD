export interface ConteoPorSexo {
    as: number
    f: number
}

export interface RendimientoAsignatura {
    id: number
    nombre: string
    aprobados: ConteoPorSexo
    reprobados: ConteoPorSexo
    porcentajeAprob: number
    porcentajeReprob: number
}

export interface VistaRendimiento {
    id: string
    nombre: string
}

export interface VistasRendimiento {
    final: VistaRendimiento
    periodos: {
        id: string
        nombre: string
        cortes: VistaRendimiento[]
    }[]
}

export interface RendimientoGrupoReporte {
    grupo: {
        id: number
        gradoId: number | null
        grado: string | null
        seccion: string | null
        turno: string | null
        modalidad: string | null
        anioLectivo: number | null
        docenteGuia: string | null
    }
    centro: {
        nombreCentro: string | null
        codigoEstablecimiento: string | null
        codigoCentro: string | null
    }
    grados: { id: number; nombre: string }[]
    general: {
        matriculaInicial: ConteoPorSexo
        matriculaActual: ConteoPorSexo
        aprobadosLimpio: ConteoPorSexo
        aplazados1a2: ConteoPorSexo
        aplazados3mas: ConteoPorSexo
        retencion: ConteoPorSexo
        porcentajeAprob: ConteoPorSexo
    }
    asignaturas: RendimientoAsignatura[]
    vista: VistaRendimiento
    vistas: VistasRendimiento
    actualizadoEn: string | null
}
