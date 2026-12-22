import moment from 'moment';
import { IAgenda } from '../../../../interfaces/turnos/IAgenda';
import { indicesSlotsConAgenda, ubicarAgendaEnGrilla } from './mapa-agenda-semana-slot.util';

const config = { horaInicio: 0, horaFin: 24, intervalo: 30 };
const totalSlots = 48;

function dia(yyyyMmDd: string): Date {
    return moment(yyyyMmDd, 'YYYY-MM-DD').toDate();
}

function agendaEnDia(yyyyMmDd: string, desdeH: number, desdeM: number, hastaH: number, hastaM: number): IAgenda {
    const base = moment(yyyyMmDd, 'YYYY-MM-DD');
    return {
        horaInicio: base.clone().hour(desdeH).minute(desdeM).toDate(),
        horaFin: base.clone().hour(hastaH).minute(hastaM).toDate()
    } as IAgenda;
}

describe('ubicarAgendaEnGrilla', () => {
    it('mapea 09:00–10:00 a dos slots desde las 09:00', () => {
        const ubicacion = ubicarAgendaEnGrilla(
            agendaEnDia('2026-03-02', 9, 0, 10, 0),
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(ubicacion).toEqual({ slot: 18, rowspan: 2 });
    });

    it('mapea agenda nocturna 05:00–07:00', () => {
        const ubicacion = ubicarAgendaEnGrilla(
            agendaEnDia('2026-03-02', 5, 0, 7, 0),
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(ubicacion).toEqual({ slot: 10, rowspan: 4 });
    });

    it('mapea agenda tardía 21:00–22:00', () => {
        const ubicacion = ubicarAgendaEnGrilla(
            agendaEnDia('2026-03-02', 21, 0, 22, 0),
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(ubicacion).toEqual({ slot: 42, rowspan: 2 });
    });

    it('recorta agenda que empieza antes de medianoche de la grilla', () => {
        const ubicacion = ubicarAgendaEnGrilla(
            agendaEnDia('2026-03-02', 0, 0, 1, 0),
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(ubicacion).toEqual({ slot: 0, rowspan: 2 });
    });

    it('recorta al último slot si termina después de las 24:00', () => {
        const base = moment('2026-03-02', 'YYYY-MM-DD');
        const agenda = {
            horaInicio: base.clone().hour(23).minute(0).toDate(),
            horaFin: base.clone().add(1, 'day').hour(1).minute(0).toDate()
        } as IAgenda;
        const ubicacion = ubicarAgendaEnGrilla(agenda, dia('2026-03-02'), totalSlots, config);
        expect(ubicacion).toEqual({ slot: 46, rowspan: 2 });
    });

    it('devuelve null si no hay intersección con la grilla del día', () => {
        const ubicacion = ubicarAgendaEnGrilla(
            agendaEnDia('2026-03-03', 9, 0, 10, 0),
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(ubicacion).toBeNull();
    });
});

describe('indicesSlotsConAgenda', () => {
    it('marca solo agendas del mismo día', () => {
        const flags = indicesSlotsConAgenda(
            [
                agendaEnDia('2026-03-02', 9, 0, 10, 0),
                agendaEnDia('2026-03-03', 9, 0, 10, 0)
            ],
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(flags[18]).toBe(true);
        expect(flags[19]).toBe(true);
        expect(flags.filter(Boolean).length).toBe(2);
    });

    it('une coberturas de varias agendas en el mismo horario', () => {
        const flags = indicesSlotsConAgenda(
            [
                agendaEnDia('2026-03-02', 9, 0, 10, 0),
                agendaEnDia('2026-03-02', 9, 30, 11, 0)
            ],
            dia('2026-03-02'),
            totalSlots,
            config
        );
        expect(flags.slice(18, 22)).toEqual([true, true, true, true]);
    });
});
