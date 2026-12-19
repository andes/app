import moment from 'moment';
import {
    DiaInicioSemana,
    MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX,
    MAPA_AGENDAS_GRILLA_HORA_INICIO,
    MAPA_AGENDAS_GRILLA_INTERVALO_MIN,
    MAPA_AGENDAS_SCROLL_ANCLA_SIN_HOY_HORAS,
    MAPA_AGENDAS_SCROLL_MARGEN_HORAS,
} from './mapa-agendas.constants';
import { diasSemana } from './semana-calendario.util';

export interface OpcionesScrollGrillaSemana {
    horaInicio?: number;
    intervaloMin?: number;
    alturaFilaPx?: number;
    margenHoras?: number;
    anclaSinHoyHoras?: number;
    semanaIncluyeHoy: boolean;
    /** Referencia temporal; por defecto `new Date()`. */
    ahora?: Date;
}

/** ¿Algún día de la semana que contiene `fecha` es el día calendario actual? */
export function semanaVisibleIncluyeHoy(
    fecha: Date,
    primerDia: DiaInicioSemana,
    ahora: Date = new Date(),
): boolean {
    const hoy = moment(ahora).startOf('day');
    return diasSemana(fecha, primerDia).some(dia => moment(dia).isSame(hoy, 'day'));
}

/**
 * `scrollTop` vertical para `.semana-scroll`: hora actual con margen (semana con hoy) o ancla 08:00 (D2/D3).
 */
export function calcularScrollTopGrillaSemana(opciones: OpcionesScrollGrillaSemana): number {
    const horaInicio = opciones.horaInicio ?? MAPA_AGENDAS_GRILLA_HORA_INICIO;
    const intervaloMin = opciones.intervaloMin ?? MAPA_AGENDAS_GRILLA_INTERVALO_MIN;
    const alturaFilaPx = opciones.alturaFilaPx ?? MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX;
    const margenHoras = opciones.margenHoras ?? MAPA_AGENDAS_SCROLL_MARGEN_HORAS;
    const anclaSinHoyHoras = opciones.anclaSinHoyHoras ?? MAPA_AGENDAS_SCROLL_ANCLA_SIN_HOY_HORAS;

    const ref = moment(opciones.ahora ?? new Date());
    const minutosAncla = opciones.semanaIncluyeHoy
        ? ref.hour() * 60 + ref.minute()
        : anclaSinHoyHoras * 60;

    const minutosDesdeInicioGrilla =
        minutosAncla - margenHoras * 60 - horaInicio * 60;

    const filas = minutosDesdeInicioGrilla / intervaloMin;
    return Math.max(0, Math.round(filas * alturaFilaPx));
}
