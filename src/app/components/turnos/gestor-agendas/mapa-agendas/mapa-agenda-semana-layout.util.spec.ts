import moment from 'moment';
import {
    MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX,
    MAPA_AGENDAS_GRILLA_HORA_FIN,
    MAPA_AGENDAS_GRILLA_HORA_INICIO,
} from './mapa-agendas.constants';
import {
    alturaCuerpoDiaPx,
    asignarSubcolumnasTurnos,
    cantidadFilasGrilla,
    intervalosSeSolapan,
    posicionVerticalEvento,
    pxPorMinuto,
    turnoIntersectaNota,
} from './mapa-agenda-semana-layout.util';

const dia = moment('2026-06-10').startOf('day').toDate();

function config(intervaloMin: number) {
    return {
        horaInicio: MAPA_AGENDAS_GRILLA_HORA_INICIO,
        horaFin: MAPA_AGENDAS_GRILLA_HORA_FIN,
        intervaloMin,
        filaAlturaPx: MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX,
    };
}

describe('mapa-agenda-semana-layout.util', () => {
    it('totalSlots 48 y altura cuerpo 1920 px con intervalo 30', () => {
        const intervalo = 30;
        expect(
            cantidadFilasGrilla(
                MAPA_AGENDAS_GRILLA_HORA_INICIO,
                MAPA_AGENDAS_GRILLA_HORA_FIN,
                intervalo,
            ),
        ).toBe(48);
        expect(alturaCuerpoDiaPx(config(intervalo))).toBe(1920);
        expect(pxPorMinuto(config(intervalo))).toBe(40 / 30);
    });

    it('totalSlots 96 con intervalo 15', () => {
        expect(cantidadFilasGrilla(0, 24, 15)).toBe(96);
        expect(alturaCuerpoDiaPx(config(15))).toBe(96 * 40);
    });

    it('posicionVerticalEvento alinea turno 10:00–10:30 con intervalo 30', () => {
        const c = config(30);
        const inicio = moment(dia).hours(10).minutes(0);
        const fin = moment(dia).hours(10).minutes(30);
        const pos = posicionVerticalEvento(inicio, fin, dia, c, 12);
        expect(pos).toEqual({ topPx: 20 * 40, heightPx: 40 });
    });

    it('recorta evento fuera de ventana grilla', () => {
        const c = config(30);
        const inicio = moment(dia).hours(23).minutes(30);
        const fin = moment(dia).add(1, 'day').hours(1).minutes(0);
        const pos = posicionVerticalEvento(inicio, fin, dia, c, 12);
        expect(pos).toEqual({ topPx: 47 * 40, heightPx: 40 });
    });

    it('turno 15 min tiene altura mínima 12 px', () => {
        const c = config(30);
        const inicio = moment(dia).hours(9).minutes(0);
        const fin = moment(dia).hours(9).minutes(15);
        const pos = posicionVerticalEvento(inicio, fin, dia, c, 12);
        expect(pos?.heightPx).toBe(20);
    });

    it('asignarSubcolumnasTurnos reparte dos turnos simultáneos al 50 %', () => {
        const c = config(30);
        const base = 10 * 40;
        const turnos = asignarSubcolumnasTurnos(
            [
                { topPx: base, heightPx: 40 },
                { topPx: base, heightPx: 40 },
            ],
            c.filaAlturaPx,
        );
        expect(turnos[0].widthPct).toBe(50);
        expect(turnos[1].widthPct).toBe(50);
        expect(turnos[0].leftPct).toBe(0);
        expect(turnos[1].leftPct).toBe(50);
    });

    it('turnoIntersectaNota detecta solape temporal', () => {
        const turno = { topPx: 100, heightPx: 40 };
        const nota = { topPx: 120, heightPx: 40 };
        expect(intervalosSeSolapan(100, 140, 120, 160)).toBe(true);
        expect(turnoIntersectaNota(turno, nota)).toBe(true);
        expect(turnoIntersectaNota(turno, { topPx: 200, heightPx: 40 })).toBe(false);
    });
});
