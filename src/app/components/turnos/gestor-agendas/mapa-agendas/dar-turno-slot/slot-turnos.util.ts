import moment from 'moment';
import { IAgenda } from '../../../../../interfaces/turnos/IAgenda';
import { IBloque } from '../../../../../interfaces/turnos/IBloque';
import { ITurno } from '../../../../../interfaces/turnos/ITurno';
import { AgendaEnSlot, SlotSeleccionado, TurnoEnSlot } from './dar-turno-slot.interface';

export type MotivoSlotNoAsignable =
    | 'pasado'
    | 'sin_turno_disponible'
    | 'sin_agendas_permitidas'
    | 'dinamica_sin_cupo';

export interface ResultadoValidacionSlot {
    valido: boolean;
    motivo?: MotivoSlotNoAsignable;
}

function mismoIdTurno(a: string | undefined, b: string | undefined): boolean {
    if (a === null || a === undefined || b === null || b === undefined) {
        return false;
    }
    return String(a) === String(b);
}

/** Bloque de la agenda que contiene el turno (referencia o id). Sobreturnos sin bloque devuelven undefined. */
export function bloqueDelTurno(turno: ITurno, agenda: IAgenda): IBloque | undefined {
    const id = turno?.id || turno?._id;
    return agenda?.bloques?.find((bloque) =>
        bloque.turnos?.some((item) =>
            item === turno || mismoIdTurno(item?.id || item?._id, id),
        ),
    );
}

export function duracionMinutosTurno(bloque: IBloque): number {
    if (!bloque?.duracionTurno) {
        return 0;
    }
    if (bloque.citarPorBloque) {
        return bloque.duracionTurno * (bloque.cantidadBloque || 1);
    }
    return bloque.duracionTurno;
}

export interface RangoTurno {
    inicio: Date;
    fin: Date;
}

export function rangoTurno(turno: ITurno, bloque: IBloque): RangoTurno | null {
    if (!turno?.horaInicio) {
        return null;
    }
    const inicio = moment(turno.horaInicio).toDate();
    const fin = moment(turno.horaInicio).add(duracionMinutosTurno(bloque), 'minutes').toDate();
    return { inicio, fin };
}

export function turnoIntersecaSlot(turno: ITurno, bloque: IBloque, slot: SlotSeleccionado): boolean {
    const rango = rangoTurno(turno, bloque);
    if (!rango) {
        return false;
    }
    const turnoInicio = moment(rango.inicio);
    const turnoFin = moment(rango.fin);
    const slotInicio = moment(slot.horaInicio);
    const slotFin = moment(slot.horaFin);
    return turnoInicio.isBefore(slotFin) && turnoFin.isAfter(slotInicio);
}

/** Al menos un turno nominalizado libre en la agenda (cualquier horario). */
export function tieneTurnosDisponibles(agenda: IAgenda): boolean {
    return agenda?.bloques?.some((bloque) =>
        bloque.turnos?.some((turno) => turno.estado === 'disponible'),
    ) ?? false;
}

function idTipoPrestacion(p: { id?: string; _id?: string }): string | undefined {
    return p?.id ?? p?._id;
}

export function turnosEnSlot(agenda: IAgenda, slot: SlotSeleccionado): TurnoEnSlot[] {
    const resultado: TurnoEnSlot[] = [];
    if (!agenda?.bloques) {
        return resultado;
    }
    agenda.bloques.forEach((bloque, indiceBloque) => {
        if (!bloque?.turnos) {
            return;
        }
        bloque.turnos.forEach((turno, indiceTurno) => {
            if (turno.estado !== 'disponible') {
                return;
            }
            if (!turnoIntersecaSlot(turno, bloque, slot)) {
                return;
            }
            const rango = rangoTurno(turno, bloque);
            if (!rango) {
                return;
            }
            resultado.push({
                bloque,
                indiceBloque,
                turno,
                indiceTurno,
                horaInicio: rango.inicio,
                horaFin: rango.fin,
            });
        });
    });
    return resultado;
}

/** R1: el slot es asignable si su hora de inicio no es anterior a ahora. */
export function slotEsAsignable(slot: SlotSeleccionado, ahora?: Date): boolean {
    const ref = ahora ? moment(ahora) : moment();
    return !moment(slot.horaInicio).isBefore(ref);
}

function agendasDelMismoDiaQueSlot(agendas: IAgenda[], slot: SlotSeleccionado): IAgenda[] {
    if (!agendas?.length) {
        return [];
    }
    const diaSlot = moment(slot.fecha ?? slot.horaInicio);
    return agendas.filter(
        (agenda) => agenda?.horaInicio && diaSlot.isSame(agenda.horaInicio, 'day'),
    );
}

export function bloquePermitidoPorPrestacion(bloque: IBloque, permisosPrestacion?: string[]): boolean {
    if (!permisosPrestacion?.length || permisosPrestacion[0] === '*') {
        return true;
    }
    return bloque.tipoPrestaciones?.some((p) => {
        const id = idTipoPrestacion(p);
        return id && permisosPrestacion.includes(id);
    }) ?? false;
}

export function agendaCumplePermisoPrestacion(agenda: IAgenda, permisosPrestacion?: string[]): boolean {
    if (!permisosPrestacion?.length || permisosPrestacion[0] === '*') {
        return true;
    }
    const cumpleEnBloques = agenda?.bloques?.some((bloque) => {
        if (bloque.tipoPrestaciones?.length) {
            return bloquePermitidoPorPrestacion(bloque, permisosPrestacion);
        }
        return agenda.tipoPrestaciones?.some((p) => {
            const id = idTipoPrestacion(p);
            return id && permisosPrestacion.includes(id);
        }) ?? false;
    });
    if (cumpleEnBloques) {
        return true;
    }
    if (!agenda?.bloques?.length) {
        return agenda?.tipoPrestaciones?.some((p) => {
            const id = idTipoPrestacion(p);
            return id && permisosPrestacion.includes(id);
        }) ?? false;
    }
    return false;
}

/** true si la agenda es dinámica, está publicada/disponible y tiene cupo (-1 = ilimitado). */
export function agendaDinamicaAsignable(agenda: IAgenda): boolean {
    const estadoOk = agenda?.estado === 'publicada' || agenda?.estado === 'disponible';
    const cupoOk = agenda?.cupo === -1 || (typeof agenda?.cupo === 'number' && agenda.cupo > 0);
    return !!agenda?.dinamica && estadoOk && cupoOk;
}

/** La ventana [horaInicio, horaFin) de la dinámica intersecta el slot y es del mismo día. */
export function agendaDinamicaIntersecaSlot(agenda: IAgenda, slot: SlotSeleccionado): boolean {
    if (!agenda?.horaInicio || !agenda?.horaFin) {
        return false;
    }
    const diaSlot = moment(slot.fecha ?? slot.horaInicio);
    if (!diaSlot.isSame(agenda.horaInicio, 'day')) {
        return false;
    }
    return moment(agenda.horaInicio).isBefore(slot.horaFin)
        && moment(agenda.horaFin).isAfter(slot.horaInicio);
}

export function slotTieneAgendaDinamicaAsignable(
    agendas: IAgenda[],
    slot: SlotSeleccionado,
    permisosPrestacion?: string[],
): boolean {
    return agendasDelMismoDiaQueSlot(agendas, slot).some(
        (agenda) =>
            agendaDinamicaAsignable(agenda) &&
            agendaDinamicaIntersecaSlot(agenda, slot) &&
            agendaCumplePermisoPrestacion(agenda, permisosPrestacion),
    );
}

/** Turnos disponibles en el slot restringidos a bloques que pasan turnos:darTurnos:prestacion:?. */
function turnosDisponiblesEnSlotConPermiso(
    agenda: IAgenda,
    slot: SlotSeleccionado,
    permisosPrestacion?: string[],
): TurnoEnSlot[] {
    return turnosEnSlot(agenda, slot).filter((item) =>
        bloquePermitidoPorPrestacion(item.bloque, permisosPrestacion),
    );
}

/**
 * R3: existe al menos un turno `disponible` que intersecta el slot en una agenda del mismo día,
 * considerando solo bloques permitidos por prestación (misma regla que filtrarBloques).
 */
export function slotTieneTurnoDisponible(
    agendas: IAgenda[],
    slot: SlotSeleccionado,
    permisosPrestacion?: string[],
): boolean {
    return agendasDelMismoDiaQueSlot(agendas, slot).some(
        (agenda) => turnosDisponiblesEnSlotConPermiso(agenda, slot, permisosPrestacion).length > 0,
    );
}

export function validarSlotParaDarTurno(
    agendas: IAgenda[],
    slot: SlotSeleccionado,
    permisosPrestacion?: string[],
    ahora?: Date,
): ResultadoValidacionSlot {
    if (!slotEsAsignable(slot, ahora)) {
        return { valido: false, motivo: 'pasado' };
    }
    if (slotTieneTurnoDisponible(agendas, slot, permisosPrestacion)) {
        return { valido: true };
    }
    if (slotTieneAgendaDinamicaAsignable(agendas, slot, permisosPrestacion)) {
        return { valido: true };
    }
    const delDia = agendasDelMismoDiaQueSlot(agendas, slot);
    const hayTurnoEnSlotSinFiltroPrestacion = delDia.some(
        (agenda) => turnosEnSlot(agenda, slot).length > 0,
    );
    if (hayTurnoEnSlotSinFiltroPrestacion) {
        return { valido: false, motivo: 'sin_agendas_permitidas' };
    }
    const dinamicasEnSlot = delDia.filter(
        (agenda) => !!agenda?.dinamica && agendaDinamicaIntersecaSlot(agenda, slot),
    );
    if (dinamicasEnSlot.length > 0) {
        const dinamicasPermitidas = dinamicasEnSlot.filter((agenda) =>
            agendaCumplePermisoPrestacion(agenda, permisosPrestacion),
        );
        if (dinamicasPermitidas.length === 0) {
            return { valido: false, motivo: 'sin_agendas_permitidas' };
        }
        const sinCupo = dinamicasPermitidas.some(
            (agenda) =>
                (agenda.estado === 'publicada' || agenda.estado === 'disponible') &&
                agenda.cupo === 0,
        );
        if (sinCupo) {
            return { valido: false, motivo: 'dinamica_sin_cupo' };
        }
        return { valido: false, motivo: 'sin_turno_disponible' };
    }
    return { valido: false, motivo: 'sin_turno_disponible' };
}

export interface ContadoresBloque {
    delDia: number;
    programado: number;
    gestion: number;
    profesional: number;
}

export function contadoresBloque(bloque: IBloque, esHoy: boolean): ContadoresBloque {
    const contieneAccesoDirecto =
        bloque.accesoDirectoDelDia > 0 || bloque.accesoDirectoProgramado > 0;
    const accesoDirectoHoy = esHoy && contieneAccesoDirecto;
    return {
        delDia: accesoDirectoHoy
            ? (bloque.restantesDelDia as number) + (bloque.restantesProgramados as number)
            : bloque.restantesDelDia,
        programado: accesoDirectoHoy ? 0 : bloque.restantesProgramados,
        gestion: accesoDirectoHoy ? 0 : bloque.restantesGestion,
        profesional: accesoDirectoHoy ? 0 : bloque.restantesProfesional,
    };
}

export function contieneExclusivoGestion(agenda: IAgenda): boolean {
    return agenda.bloques.some(
        (bloque) =>
            bloque.reservadoGestion > 0 &&
            bloque.accesoDirectoDelDia === 0 &&
            bloque.accesoDirectoProgramado === 0
    );
}

/** Filtra agendas del paso 2 según turnos:darTurnos:prestacion:? (misma regla que dar-turnos en bloques). */
export function filtrarAgendasPorPermiso(
    agendas: AgendaEnSlot[],
    permisosPrestacion?: string[],
): AgendaEnSlot[] {
    if (!permisosPrestacion?.length || permisosPrestacion[0] === '*') {
        return agendas;
    }
    return agendas.filter((item) =>
        agendaCumplePermisoPrestacion(item.agenda, permisosPrestacion),
    );
}

/**
 * Copia de {@link dar-turnos.component.ts} filtrarBloques (sin solicitud, autocitado ni tipoPrestacion de opciones).
 */
export function filtrarBloques(
    agenda: IAgenda,
    esAgendaDeHoy: boolean,
    tipoTurno: 'delDia' | 'programado' | 'gestion',
    condicionLlave: boolean,
    permisosPrestacion?: string[],
): IBloque[] {
    if (!agenda?.bloques) {
        return [];
    }
    let bloques = [...agenda.bloques];

    // T11: filtrar por turnos:darTurnos:prestacion:?
    if (permisosPrestacion?.length && permisosPrestacion[0] !== '*') {
        bloques = bloques.filter((bloque) =>
            bloque.tipoPrestaciones?.some((p) => {
                const id = idTipoPrestacion(p);
                return id && permisosPrestacion.includes(id);
            }),
        );
    }

    if (tipoTurno === 'gestion' || condicionLlave) {
        if (!contieneExclusivoGestion(agenda)) {
            bloques = bloques.filter((value) => {
                if (esAgendaDeHoy) {
                    return (value.restantesDelDia as number) + (value.restantesProgramados as number) > 0;
                }
                return (
                    (value.restantesProgramados as number)
                    + (value.restantesGestion as number)
                    + (value.restantesProfesional as number)
                ) > 0;
            });
        }
    } else {
        bloques = bloques.filter((value) => {
            if (esAgendaDeHoy) {
                return (value.restantesDelDia as number) + (value.restantesProgramados as number) > 0;
            }
            return (value.restantesProgramados as number) > 0;
        });
    }
    return bloques;
}

/** Solo bloques con al menos un turno disponible que intersecta el slot del mapa. */
export function filtrarBloquesPorSlot(bloques: IBloque[], slot: SlotSeleccionado | null | undefined): IBloque[] {
    if (!slot || !bloques?.length) {
        return bloques ?? [];
    }
    return bloques.filter((bloque) =>
        (bloque.turnos ?? []).some(
            (turno) =>
                turno.estado === 'disponible' && turnoIntersecaSlot(turno, bloque, slot),
        ),
    );
}

/**
 * Misma regla que {@link dar-turnos.component.ts} habilitarTurnoDoble (checkbox «Turno doble»).
 */
export function permitirTurnoDoble(
    bloque: IBloque,
    indiceTurno: number,
    tipoTurno: keyof ContadoresBloque,
    contadorBloque: ContadoresBloque | undefined,
): boolean {
    if (!bloque?.turnos?.length || bloque.pacienteSimultaneos || !contadorBloque) {
        return false;
    }
    const ultimoIndice = bloque.turnos.length - 1;
    if (indiceTurno >= ultimoIndice) {
        return false;
    }
    const cuposTipo = contadorBloque[tipoTurno];
    if (typeof cuposTipo !== 'number' || cuposTipo < 2) {
        return false;
    }
    const turnoActual = bloque.turnos[indiceTurno];
    const turnoSiguiente = bloque.turnos[indiceTurno + 1];
    if (turnoSiguiente.estado !== 'disponible') {
        return false;
    }
    if (bloque.citarPorBloque) {
        if (String(turnoActual.horaInicio) !== String(turnoSiguiente.horaInicio)) {
            return false;
        }
    }
    return true;
}

export function tipoTurnoParaAgenda(
    agenda: IAgenda,
    condicionLlave: boolean
): 'delDia' | 'programado' | 'gestion' {
    const esHoy = moment(agenda.horaInicio).isSame(moment(), 'day');
    const exclusivaGestion = contieneExclusivoGestion(agenda);
    if (esHoy && exclusivaGestion) {
        return 'gestion';
    }
    if (esHoy) {
        return 'delDia';
    }
    if (condicionLlave) {
        return 'gestion';
    }
    return 'programado';
}
