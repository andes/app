import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import {
    botoneraDetalleTurnoMapa,
    ContextoBotoneraDetalleTurnoMapa,
} from './detalle-turno-acciones.util';

function agendaHoy(): IAgenda {
    const hoy = new Date();
    hoy.setHours(9, 0, 0, 0);
    return {
        id: 'ag1',
        horaInicio: hoy,
        estado: 'disponible',
        bloques: [],
    } as IAgenda;
}

function ctx(partial: Partial<ContextoBotoneraDetalleTurnoMapa>): ContextoBotoneraDetalleTurnoMapa {
    return {
        turno: partial.turno ?? ({ estado: 'asignado', paciente: { id: 'p1' } } as ITurno),
        agenda: partial.agenda ?? agendaHoy(),
        tiposPrestacionPermitidos: partial.tiposPrestacionPermitidos ?? ['*'],
        prestacionesValidacion: partial.prestacionesValidacion ?? [],
        puedeRegistrarAsistencia: partial.puedeRegistrarAsistencia ?? true,
        tieneAccesoHuds: partial.tieneAccesoHuds ?? false,
        usuarioUsername: partial.usuarioUsername,
    };
}

function idsVisibles(c: ContextoBotoneraDetalleTurnoMapa): string[] {
    return botoneraDetalleTurnoMapa(c).botones.map((b) => b.id);
}

describe('detalle-turno-acciones.util', () => {
    it('M1: sin prestación ni asistencia muestra iniciar, asistencia y ausencia', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            tipoPrestacion: { id: 't1', conceptId: 'c1' },
        } as ITurno;
        const visibles = idsVisibles(ctx({ turno }));
        expect(visibles).toContain('iniciar');
        expect(visibles).toContain('darAsistencia');
        expect(visibles).toContain('marcarAusencia');
    });

    it('M3: noAsistio permite dar asistencia y revertir, no iniciar', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            asistencia: 'noAsistio',
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        const botones = botoneraDetalleTurnoMapa(ctx({ turno })).botones;
        expect(botones.find((b) => b.id === 'iniciar')).toBeUndefined();
        expect(botones.find((b) => b.id === 'darAsistencia')?.habilitado).toBe(true);
        expect(botones.find((b) => b.id === 'revertirAusencia')?.habilitado).toBe(true);
    });

    it('M5: ejecución permite continuar y asistencia si no asistió', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            prestacion: { _id: 'pr1', estadoActual: { tipo: 'ejecucion' } },
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        const visibles = idsVisibles(ctx({ turno }));
        expect(visibles).toContain('continuar');
        expect(visibles).toContain('darAsistencia');
    });

    it('M6: validada muestra ver resumen', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            prestacion: { _id: 'pr1', estadoActual: { tipo: 'validada' } },
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        expect(idsVisibles(ctx({ turno }))).toContain('verResumen');
    });

    it('con permiso HUDS muestra verHuds', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            tipoPrestacion: { id: 't1', conceptId: 'c1' },
        } as ITurno;
        expect(idsVisibles(ctx({ turno, tieneAccesoHuds: true }))).toContain('verHuds');
        expect(idsVisibles(ctx({ turno, tieneAccesoHuds: false }))).not.toContain('verHuds');
    });

    it('prestación en ejecución muestra anularInicio', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            prestacion: { _id: 'pr1', estadoActual: { tipo: 'ejecucion' } },
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        expect(idsVisibles(ctx({ turno }))).toContain('anularInicio');
    });

    it('prestación validada no muestra anularInicio', () => {
        const turno = {
            estado: 'asignado',
            paciente: { id: 'p1' },
            prestacion: { _id: 'pr1', estadoActual: { tipo: 'validada' } },
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        expect(idsVisibles(ctx({ turno }))).not.toContain('anularInicio');
    });

    it('turno doble se trata como asignado (D22)', () => {
        const turno = {
            estado: 'turnoDoble',
            paciente: { id: 'p1' },
            tipoPrestacion: { id: 't1' },
        } as ITurno;
        expect(idsVisibles(ctx({ turno }))).toContain('iniciar');
    });
});
