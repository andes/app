import moment from 'moment';
import { MAPA_AGENDAS_PRIMER_DIA_SEMANA } from './mapa-agendas.constants';
import {
    calcularScrollTopGrillaSemana,
    semanaVisibleIncluyeHoy,
} from './mapa-agenda-semana-scroll.util';

const ALTURA_FILA = 40;
const INTERVALO = 30;

describe('semanaVisibleIncluyeHoy', () => {
    it('devuelve true cuando la semana contiene el día de referencia', () => {
        const ahora = moment('2026-03-04T14:00:00').toDate();
        const fechaSemana = moment('2026-03-02').toDate();
        expect(semanaVisibleIncluyeHoy(fechaSemana, MAPA_AGENDAS_PRIMER_DIA_SEMANA, ahora)).toBe(true);
    });

    it('devuelve false para una semana que no incluye hoy', () => {
        const ahora = moment('2026-03-04T14:00:00').toDate();
        const fechaSemana = moment('2026-03-16').toDate();
        expect(semanaVisibleIncluyeHoy(fechaSemana, MAPA_AGENDAS_PRIMER_DIA_SEMANA, ahora)).toBe(false);
    });
});

describe('calcularScrollTopGrillaSemana', () => {
    it('centra con margen de 1 h cuando la semana incluye hoy', () => {
        const ahora = moment('2026-03-04T10:30:00').toDate();
        const scrollTop = calcularScrollTopGrillaSemana({
            semanaIncluyeHoy: true,
            ahora,
            alturaFilaPx: ALTURA_FILA,
            intervaloMin: INTERVALO,
            horaInicio: 0,
            margenHoras: 1,
        });
        // 10:30 - 1h = 09:30 → 19 slots × 40px
        expect(scrollTop).toBe(19 * ALTURA_FILA);
    });

    it('ancla en 08:00 con margen cuando la semana no incluye hoy', () => {
        const scrollTop = calcularScrollTopGrillaSemana({
            semanaIncluyeHoy: false,
            alturaFilaPx: ALTURA_FILA,
            intervaloMin: INTERVALO,
            horaInicio: 0,
            margenHoras: 1,
            anclaSinHoyHoras: 8,
        });
        // 08:00 - 1h = 07:00 → 14 slots × 40px
        expect(scrollTop).toBe(14 * ALTURA_FILA);
    });

    it('no devuelve scroll negativo al inicio del día', () => {
        const ahora = moment('2026-03-04T00:15:00').toDate();
        const scrollTop = calcularScrollTopGrillaSemana({
            semanaIncluyeHoy: true,
            ahora,
            alturaFilaPx: ALTURA_FILA,
            intervaloMin: INTERVALO,
            horaInicio: 0,
            margenHoras: 1,
        });
        expect(scrollTop).toBe(0);
    });

    it('posiciona correctamente cerca de medianoche', () => {
        const ahora = moment('2026-03-04T23:45:00').toDate();
        const scrollTop = calcularScrollTopGrillaSemana({
            semanaIncluyeHoy: true,
            ahora,
            alturaFilaPx: ALTURA_FILA,
            intervaloMin: INTERVALO,
            horaInicio: 0,
            margenHoras: 1,
        });
        // 23:45 - 1h = 22:45 → 45.5 slots → redondea filas
        expect(scrollTop).toBe(Math.round((22 * 60 + 45) / INTERVALO) * ALTURA_FILA);
    });
});
