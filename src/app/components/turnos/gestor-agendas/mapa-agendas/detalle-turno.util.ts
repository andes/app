import moment from 'moment';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { AmbitoOrigen } from 'src/app/modules/rup/interfaces/prestacion.interface';
import {
    etiquetaAmbitoOrigen,
    iconoAmbitoOrigen,
} from './ambito-origen-icon.util';
import {
    bloqueDelTurno,
    duracionMinutosTurno,
    rangoTurno,
} from './dar-turno-slot/slot-turnos.util';

export type TipoBadgePlex = 'success' | 'warning' | 'danger' | 'info';

const ETIQUETAS_ESTADO_PRESTACION: Record<string, string> = {
    pendiente: 'Pendiente',
    ejecucion: 'En ejecución',
    validada: 'Validada',
    rechazada: 'Rechazada',
    vencida: 'Vencida',
    auditoria: 'En auditoría',
    aceptada: 'Aceptada',
    anulada: 'Anulada',
    modificada: 'Modificada',
    desvinculada: 'Desvinculada',
    asignada: 'Asignada',
    resuelta: 'Resuelta',
};

/** Tipo crudo de `estadoActual` o null (D4; no usar estadoPrestacionParaMapa). */
export function estadoPrestacionTurno(turno: ITurno): string | null {
    const tipo = turno?.prestacion?.estadoActual?.tipo;
    return tipo ?? null;
}

export function etiquetaEstadoPrestacion(tipo: string | null): string | null {
    if (!tipo) {
        return null;
    }
    return ETIQUETAS_ESTADO_PRESTACION[tipo] ?? tipo;
}

/** D5: validada success, ejecucion warning, rechazada/vencida danger, resto info. */
export function tipoBadgeEstadoPrestacion(tipo: string | null): TipoBadgePlex | null {
    if (!tipo) {
        return null;
    }
    if (tipo === 'validada') {
        return 'success';
    }
    if (tipo === 'ejecucion') {
        return 'warning';
    }
    if (tipo === 'rechazada' || tipo === 'vencida') {
        return 'danger';
    }
    return 'info';
}

export interface AsistenciaDetalleTurno {
    etiqueta: string;
    tipo: TipoBadgePlex;
    horaAsistencia?: Date;
    icono?: string;
}

/** Badge de asistencia cuando no hay estado de prestación (D4). */
export function asistenciaTurno(turno: ITurno): AsistenciaDetalleTurno {
    if (turno?.asistencia === 'asistio') {
        let etiqueta = 'Asistió';
        if (turno.horaAsistencia) {
            etiqueta += ` ${moment(turno.horaAsistencia).format('HH:mm')}`;
        }
        return {
            etiqueta,
            tipo: 'success',
            horaAsistencia: turno.horaAsistencia,
            icono: 'account-check',
        };
    }
    if (turno?.asistencia === 'noAsistio') {
        return { etiqueta: 'No asistió', tipo: 'danger', icono: 'account-remove' };
    }
    return { etiqueta: 'Sin datos', tipo: 'info' };
}

export interface RangoHorarioDetalleTurno {
    inicio: Date;
    fin?: Date;
    horaFin?: Date;
    duracionMinutos?: number;
    fecha: string;
    textoHorario: string;
}

function textoHorarioDesdeRango(inicio: Date, fin?: Date, duracionMinutos?: number): string {
    const inicioTexto = moment(inicio).format('HH:mm');
    if (!fin || !duracionMinutos) {
        return inicioTexto;
    }
    return `${inicioTexto} – ${moment(fin).format('HH:mm')} (${duracionMinutos} min)`;
}

/** Inicio, fin y duración desde el bloque; sobreturno sin bloque: solo inicio (D7). */
export function rangoHorarioTurno(turno: ITurno, agenda: IAgenda): RangoHorarioDetalleTurno | null {
    if (!turno?.horaInicio) {
        return null;
    }
    const inicio = moment(turno.horaInicio).toDate();
    const fecha = moment(inicio).format('DD/MM/YYYY');
    const bloque = bloqueDelTurno(turno, agenda);
    if (!bloque) {
        return {
            inicio,
            fecha,
            textoHorario: textoHorarioDesdeRango(inicio),
        };
    }
    const duracionMinutos = duracionMinutosTurno(bloque);
    const rango = rangoTurno(turno, bloque);
    if (!rango || duracionMinutos <= 0) {
        return {
            inicio,
            fecha,
            textoHorario: textoHorarioDesdeRango(inicio),
        };
    }
    return {
        inicio,
        fin: rango.fin,
        horaFin: rango.fin,
        duracionMinutos,
        fecha,
        textoHorario: textoHorarioDesdeRango(inicio, rango.fin, duracionMinutos),
    };
}

/** D6: «Ambulatorio» si no hay `ambitoOrigen`. */
export function etiquetaAmbitoDetalleTurno(ambito?: AmbitoOrigen | null): string {
    return etiquetaAmbitoOrigen(ambito) ?? 'Ambulatorio';
}

export function iconoAmbitoDetalleTurno(ambito?: AmbitoOrigen | null): string {
    return iconoAmbitoOrigen(ambito);
}

export function etiquetaAmbitoDetalle(turno: ITurno): string {
    return etiquetaAmbitoDetalleTurno(turno?.ambitoOrigen);
}

export interface BadgeDetalleTurno {
    etiqueta: string;
    tipo: TipoBadgePlex;
    icono?: string;
}

export function badgeEstadoPrestacion(turno: ITurno): BadgeDetalleTurno | null {
    const tipo = estadoPrestacionTurno(turno);
    if (!tipo) {
        return null;
    }
    const badgeTipo = tipoBadgeEstadoPrestacion(tipo);
    const etiqueta = etiquetaEstadoPrestacion(tipo);
    if (!badgeTipo || !etiqueta) {
        return null;
    }
    return { etiqueta, tipo: badgeTipo };
}

/** Estado principal del turno: prestación si existe (D4); si no, asistencia. */
export function badgeEstadoPrincipalTurno(turno: ITurno): BadgeDetalleTurno {
    const tipoPrestacion = estadoPrestacionTurno(turno);
    if (tipoPrestacion) {
        return {
            etiqueta: etiquetaEstadoPrestacion(tipoPrestacion)!,
            tipo: tipoBadgeEstadoPrestacion(tipoPrestacion)!,
        };
    }
    const { etiqueta, tipo, icono } = asistenciaTurno(turno);
    return { etiqueta, tipo, icono };
}

/** Procedimiento del turno, no el de la agenda. */
export function procedimientoDetalleTurno(turno: ITurno): string {
    const proc = turno?.procedimiento;
    if (proc?.conceptId) {
        return proc.term || proc.fsn || proc.conceptId;
    }
    if (proc?.term) {
        return proc.term;
    }
    if (proc?.fsn) {
        return proc.fsn;
    }
    const tipo = turno?.tipoPrestacion;
    if (tipo?.conceptId) {
        return tipo.term || tipo.fsn || tipo.conceptId;
    }
    if (tipo?.term) {
        return tipo.term;
    }
    return 'Sin dato';
}

function nombreProfesionalSolicitud(
    profesional?: { nombre?: string; apellido?: string } | null
): string | null {
    if (!profesional) {
        return null;
    }
    if (profesional.apellido && profesional.nombre) {
        return `${profesional.apellido}, ${profesional.nombre}`;
    }
    return profesional.apellido || profesional.nombre || null;
}

/** Profesional destino de la solicitud (`solicitud.profesional`). */
export function profesionalEjecucionPrestacion(turno: ITurno): string | null {
    if (estadoPrestacionTurno(turno) !== 'ejecucion') {
        return null;
    }
    return nombreProfesionalSolicitud(turno.prestacion?.solicitud?.profesional);
}

/** Fecha/hora de ejecución (`ejecucion.fecha`; si falta, `estadoActual.createdAt`). */
export function horarioEjecucionPrestacion(turno: ITurno): string | null {
    if (estadoPrestacionTurno(turno) !== 'ejecucion') {
        return null;
    }
    const fecha = turno.prestacion?.ejecucion?.fecha ?? turno.prestacion?.estadoActual?.createdAt;
    if (!fecha) {
        return null;
    }
    return moment(fecha).format('DD/MM/YYYY HH:mm');
}

export function etiquetaEstadoTurnoExcepcional(turno: ITurno): string | null {
    if (turno?.estado === 'suspendido') {
        return 'Suspendido';
    }
    if (turno?.estado === 'turnoDoble') {
        return 'Turno doble';
    }
    return null;
}
