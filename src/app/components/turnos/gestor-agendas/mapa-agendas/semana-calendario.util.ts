import moment from 'moment';
import { DiaInicioSemana } from './mapa-agendas.constants';

const INDICE: Record<DiaInicioSemana, number> = { domingo: 0, lunes: 1 };

const ENCABEZADOS_BASE = [
    'Domingo',
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
];

function inicioDelDia(fecha: Date): moment.Moment {
    return moment(fecha).startOf('day');
}

/** 0 = domingo … 6 = sábado (igual que moment().day(), independiente del locale). */
export function indiceDiaSemana(primerDia: DiaInicioSemana): number {
    return INDICE[primerDia];
}

/** Fecha (00:00 local) del primer día de la semana que contiene `fecha`. */
export function inicioSemana(fecha: Date, primerDia: DiaInicioSemana): Date {
    const dia = inicioDelDia(fecha);
    const corrimiento = (dia.day() - INDICE[primerDia] + 7) % 7;
    return dia.subtract(corrimiento, 'days').toDate();
}

/** Fecha (23:59:59.999 local) del último día de la semana que contiene `fecha`. */
export function finSemana(fecha: Date, primerDia: DiaInicioSemana): Date {
    return moment(inicioSemana(fecha, primerDia)).add(6, 'days').endOf('day').toDate();
}

/** Los 7 días de la semana que contiene `fecha`, en orden, empezando por `primerDia`. */
export function diasSemana(fecha: Date, primerDia: DiaInicioSemana): Date[] {
    const inicio = moment(inicioSemana(fecha, primerDia));
    return Array.from({ length: 7 }, (_, i) => inicio.clone().add(i, 'days').toDate());
}

/** Nombres de los 7 días en orden, empezando por `primerDia`. */
export function encabezadosSemana(primerDia: DiaInicioSemana): string[] {
    const offset = INDICE[primerDia];
    return ENCABEZADOS_BASE.slice(offset).concat(ENCABEZADOS_BASE.slice(0, offset));
}

/** ¿Las dos fechas caen en la misma semana según `primerDia`? */
export function esMismaSemana(a: Date, b: Date, primerDia: DiaInicioSemana): boolean {
    return claveSemana(a, primerDia) === claveSemana(b, primerDia);
}

/** Clave estable de semana para deduplicar cargas (p. ej. `2026-12-06`). */
export function claveSemana(fecha: Date, primerDia: DiaInicioSemana): string {
    return moment(inicioSemana(fecha, primerDia)).format('YYYY-MM-DD');
}

/** Rango de días completos de la semana (para HTTP). */
export function rangoSemana(
    fecha: Date,
    primerDia: DiaInicioSemana,
): { desde: Date; hasta: Date } {
    return {
        desde: moment(inicioSemana(fecha, primerDia)).startOf('day').toDate(),
        hasta: finSemana(fecha, primerDia),
    };
}

/** Filas de 7 fechas que cubren el mes de `fecha`, alineadas a `primerDia`. */
export function grillaMes(fecha: Date, primerDia: DiaInicioSemana): Date[][] {
    const primerDiaMes = moment(fecha).startOf('month');
    const ultimoDiaMes = moment(fecha).endOf('month');
    const filas: Date[][] = [];
    const cursor = moment(inicioSemana(primerDiaMes.toDate(), primerDia));

    while (cursor.isSameOrBefore(ultimoDiaMes, 'day')) {
        const fila: Date[] = [];
        for (let i = 0; i < 7; i++) {
            fila.push(cursor.clone().toDate());
            cursor.add(1, 'day');
        }
        filas.push(fila);
    }

    return filas;
}
