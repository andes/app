import moment from 'moment';
import { IAgenda } from '../../../../interfaces/turnos/IAgenda';

export interface ConfigGrillaSemana {
    horaInicio: number;
    horaFin: number;
    intervalo: number;
}

/** Fin exclusivo de la grilla (`horaFin` puede ser 24 sin usar `moment().hour(24)`). */
export function finGrillaSemana(dia: Date, horaFin: number): moment.Moment {
    return moment(dia).startOf('day').add(horaFin, 'hours');
}

/**
 * Recorta [agenda.horaInicio, agenda.horaFin) a la grilla visible del día y devuelve índices de slot.
 */
export function ubicarAgendaEnGrilla(
    agenda: IAgenda,
    dia: Date,
    totalSlots: number,
    config: ConfigGrillaSemana
): { slot: number; rowspan: number } | null {
    if (!agenda?.horaInicio || !agenda?.horaFin) {
        return null;
    }
    const inicioGrilla = moment(dia).startOf('day').add(config.horaInicio, 'hours');
    const finGrilla = finGrillaSemana(dia, config.horaFin);
    const inicio = moment(agenda.horaInicio);
    const fin = moment(agenda.horaFin);
    if (!inicio.isValid() || !fin.isValid() || !inicio.isBefore(fin)) {
        return null;
    }
    const visibleInicio = inicio.isAfter(inicioGrilla) ? inicio : inicioGrilla;
    const visibleFin = fin.isBefore(finGrilla) ? fin : finGrilla;
    if (!visibleInicio.isBefore(visibleFin)) {
        return null;
    }
    const msIntervalo = config.intervalo * 60 * 1000;
    const slot = Math.floor(visibleInicio.diff(inicioGrilla) / msIntervalo);
    const slotFin = Math.ceil(visibleFin.diff(inicioGrilla) / msIntervalo);
    const desde = Math.max(0, Math.min(slot, totalSlots));
    const hasta = Math.max(0, Math.min(slotFin, totalSlots));
    const rowspan = hasta - desde;
    if (rowspan <= 0) {
        return null;
    }
    return { slot: desde, rowspan };
}

/** Marca slots de 30 min que intersectan al menos una agenda del día (mismo criterio que el mes). */
export function indicesSlotsConAgenda(
    agendas: IAgenda[] | null | undefined,
    dia: Date,
    totalSlots: number,
    config: ConfigGrillaSemana
): boolean[] {
    const flags = new Array<boolean>(totalSlots).fill(false);
    if (!agendas?.length) {
        return flags;
    }
    const diaMoment = moment(dia);
    agendas.forEach(agenda => {
        if (!diaMoment.isSame(agenda.horaInicio, 'day')) {
            return;
        }
        const ubicacion = ubicarAgendaEnGrilla(agenda, dia, totalSlots, config);
        if (!ubicacion) {
            return;
        }
        const fin = Math.min(ubicacion.slot + ubicacion.rowspan, totalSlots);
        for (let i = ubicacion.slot; i < fin; i++) {
            flags[i] = true;
        }
    });
    return flags;
}
