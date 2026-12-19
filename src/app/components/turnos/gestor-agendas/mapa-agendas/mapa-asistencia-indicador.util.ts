import { ITurno } from 'src/app/interfaces/turnos/ITurno';

/** Ícono de asistencia en la grilla; independiente del borde de estado de prestación. */
export function indicadorAsistenciaGrillaMapa(
    turno: ITurno | null | undefined
): 'asistio' | 'noAsistio' | null {
    if (!turno) {
        return null;
    }
    if (turno.asistencia === 'asistio') {
        return 'asistio';
    }
    if (turno.asistencia === 'noAsistio') {
        return 'noAsistio';
    }
    return null;
}

export function clasesIndicadorAsistenciaGrillaMapa(turno: ITurno | null | undefined): Record<string, boolean> {
    const indicador = indicadorAsistenciaGrillaMapa(turno);
    return {
        'paciente--asistio-sin-prestacion': indicador === 'asistio',
        'paciente--no-asistio': indicador === 'noAsistio',
    };
}
