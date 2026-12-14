import moment from 'moment';
import { MAPA_AGENDAS_EVENTO_ALTURA_MIN_PX } from './mapa-agendas.constants';
import { finGrillaSemana } from './mapa-agenda-semana-slot.util';

export interface ConfigGrillaLayout {
    horaInicio: number;
    horaFin: number;
    intervaloMin: number;
    filaAlturaPx: number;
}

export interface PosicionVerticalPx {
    topPx: number;
    heightPx: number;
}

export interface EventoSubcolumnas extends PosicionVerticalPx {
    carril: number;
    widthPct: number;
    leftPct: number;
    angosto: boolean;
}

/** Cantidad de filas-slot entre `horaInicio` y `horaFin` (fin exclusivo). */
export function cantidadFilasGrilla(
    horaInicio: number,
    horaFin: number,
    intervaloMin: number,
): number {
    return (horaFin - horaInicio) * (60 / intervaloMin);
}

export function pxPorMinuto(config: ConfigGrillaLayout): number {
    return config.filaAlturaPx / config.intervaloMin;
}

export function alturaCuerpoDiaPx(config: ConfigGrillaLayout): number {
    const total = cantidadFilasGrilla(config.horaInicio, config.horaFin, config.intervaloMin);
    return total * config.filaAlturaPx;
}

/**
 * `top`/`height` en px para un intervalo [inicioEvento, finEvento), recortado a la ventana grilla del día.
 */
export function posicionVerticalEvento(
    inicioEvento: moment.MomentInput,
    finEvento: moment.MomentInput,
    dia: Date,
    config: ConfigGrillaLayout,
    alturaMinPx: number = MAPA_AGENDAS_EVENTO_ALTURA_MIN_PX,
): PosicionVerticalPx | null {
    const inicio = moment(inicioEvento);
    const fin = moment(finEvento);
    if (!inicio.isValid() || !fin.isValid() || !inicio.isBefore(fin)) {
        return null;
    }
    const inicioGrilla = moment(dia).startOf('day').add(config.horaInicio, 'hours');
    const finGrilla = finGrillaSemana(dia, config.horaFin);
    const visibleInicio = inicio.isAfter(inicioGrilla) ? inicio : inicioGrilla;
    const visibleFin = fin.isBefore(finGrilla) ? fin : finGrilla;
    if (!visibleInicio.isBefore(visibleFin)) {
        return null;
    }
    const escala = pxPorMinuto(config);
    const topPx = visibleInicio.diff(inicioGrilla, 'minutes', true) * escala;
    let heightPx = visibleFin.diff(visibleInicio, 'minutes', true) * escala;
    heightPx = Math.max(heightPx, alturaMinPx);
    const maxAlto = alturaCuerpoDiaPx(config) - topPx;
    if (maxAlto <= 0) {
        return null;
    }
    heightPx = Math.min(heightPx, maxAlto);
    return { topPx, heightPx };
}

export function intervalosSeSolapan(
    aInicio: number,
    aFin: number,
    bInicio: number,
    bFin: number,
): boolean {
    return aInicio < bFin && bInicio < aFin;
}

export function intervalosPosicionSeSolapan(
    a: PosicionVerticalPx,
    b: PosicionVerticalPx,
): boolean {
    return intervalosSeSolapan(a.topPx, a.topPx + a.heightPx, b.topPx, b.topPx + b.heightPx);
}

/** Packing horizontal por carriles (solo entre eventos de la misma capa). */
export function asignarSubcolumnas<T extends PosicionVerticalPx>(
    eventos: T[],
    filaAlturaPx: number,
): Array<T & Pick<EventoSubcolumnas, 'carril' | 'widthPct' | 'leftPct' | 'angosto'>> {
    const lista = [...eventos].sort(
        (a, b) => a.topPx - b.topPx || b.heightPx - a.heightPx,
    );
    const libres: number[] = [];
    const conCarril: Array<T & { carril: number }> = lista.map(evento => {
        let carril = libres.findIndex(libre => libre <= evento.topPx);
        if (carril === -1) {
            carril = libres.length;
            libres.push(0);
        }
        libres[carril] = evento.topPx + evento.heightPx;
        return { ...evento, carril };
    });

    return conCarril.map(evento => {
        let simultaneos = 1;
        const slotDesde = Math.floor(evento.topPx / filaAlturaPx);
        const slotHasta = Math.ceil((evento.topPx + evento.heightPx) / filaAlturaPx);
        for (let slot = slotDesde; slot < slotHasta; slot++) {
            const slotTop = slot * filaAlturaPx;
            const slotFin = slotTop + filaAlturaPx;
            const enSlot = conCarril.filter(otro =>
                intervalosSeSolapan(slotTop, slotFin, otro.topPx, otro.topPx + otro.heightPx),
            ).length;
            if (enSlot > simultaneos) {
                simultaneos = enSlot;
            }
        }
        const widthPct = 100 / simultaneos;
        const leftPct = evento.carril * widthPct;
        return {
            ...evento,
            widthPct,
            leftPct,
            angosto: simultaneos >= 3,
        };
    });
}

export function asignarSubcolumnasTurnos<T extends PosicionVerticalPx>(
    eventos: T[],
    filaAlturaPx: number,
): ReturnType<typeof asignarSubcolumnas<T>> {
    return asignarSubcolumnas(eventos, filaAlturaPx);
}

export function asignarSubcolumnasNotas<T extends PosicionVerticalPx>(
    eventos: T[],
    filaAlturaPx: number,
): ReturnType<typeof asignarSubcolumnas<T>> {
    return asignarSubcolumnas(eventos, filaAlturaPx);
}

export function turnoIntersectaNota(
    turno: PosicionVerticalPx,
    nota: PosicionVerticalPx,
): boolean {
    return intervalosPosicionSeSolapan(turno, nota);
}

/** Índice de slot que intersecta el rango vertical [topPx, topPx + heightPx). */
export function slotIndiceEnTopPx(topPx: number, filaAlturaPx: number): number {
    return Math.floor(topPx / filaAlturaPx);
}

export function slotIntersectaTurnoAsignado(
    indiceSlot: number,
    filaAlturaPx: number,
    turnos: PosicionVerticalPx[],
): boolean {
    const slotTop = indiceSlot * filaAlturaPx;
    const slotFin = slotTop + filaAlturaPx;
    return turnos.some(t =>
        intervalosSeSolapan(slotTop, slotFin, t.topPx, t.topPx + t.heightPx),
    );
}
