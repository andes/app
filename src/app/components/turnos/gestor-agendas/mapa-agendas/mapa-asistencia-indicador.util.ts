import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { estadoPrestacionParaMapa } from './mapa-prestacion-estado.util';

/** Indicador grilla tarea 14/15: solo si no hay borde 03 activo (tarea 14). */
export function indicadorAsistenciaGrillaMapa(
    turno: ITurno | null | undefined
): 'asistio' | 'noAsistio' | null {
    if (!turno) {
        return null;
    }
    if (estadoPrestacionParaMapa(turno)) {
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
