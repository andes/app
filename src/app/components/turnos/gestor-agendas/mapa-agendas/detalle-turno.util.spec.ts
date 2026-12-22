import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { IBloque } from 'src/app/interfaces/turnos/IBloque';
import { estadoPrestacionParaMapa } from './mapa-prestacion-estado.util';
import { bloqueDelTurno } from './dar-turno-slot/slot-turnos.util';
import {
    asistenciaTurno,
    badgeEstadoPrestacion,
    estadoPrestacionTurno,
    etiquetaAmbitoDetalle,
    etiquetaEstadoPrestacion,
    etiquetaEstadoTurnoExcepcional,
    horarioEjecucionPrestacion,
    procedimientoDetalleTurno,
    profesionalEjecucionPrestacion,
    rangoHorarioTurno,
    tipoBadgeEstadoPrestacion,
} from './detalle-turno.util';

function turnoBase(extra: Partial<ITurno> = {}): ITurno {
    return {
        horaInicio: new Date('2026-12-07T09:00:00'),
        asistencia: 'sinDatos',
        procedimiento: { conceptId: '1', term: 'Consulta' },
        ...extra,
    } as ITurno;
}

describe('detalle-turno.util', () => {
    describe('estadoPrestacionTurno y badges', () => {
        it('devuelve el tipo de prestación cuando existe', () => {
            const turno = turnoBase({
                prestacion: { _id: 'p1', estadoActual: { tipo: 'pendiente' } },
            });
            expect(estadoPrestacionTurno(turno)).toBe('pendiente');
            expect(estadoPrestacionParaMapa(turno)).toBeNull();
            expect(etiquetaEstadoPrestacion('pendiente')).toBe('Pendiente');
            expect(tipoBadgeEstadoPrestacion('pendiente')).toBe('info');
        });

        it('lee estadoActual.tipo con la forma del populate=prestaciones (PRESTACION_BASICA_PROJECTION)', () => {
            const turno = turnoBase({
                asistencia: 'asistio',
                prestacion: {
                    _id: '507f1f77bcf86cd799439012',
                    inicio: '2026-12-07T09:00:00',
                    solicitud: { turno: '507f1f77bcf86cd799439011', fecha: new Date('2026-12-07T09:00:00') },
                    estadoActual: { tipo: 'validada', createdAt: new Date('2026-12-07T10:00:00') },
                    createdAt: new Date('2026-12-07T09:00:00'),
                },
            });
            expect(estadoPrestacionTurno(turno)).toBe('validada');
            expect(estadoPrestacionParaMapa(turno)).toBe('validada');
            expect(badgeEstadoPrestacion(turno)).toEqual({ etiqueta: 'Validada', tipo: 'success' });
            expect(badgeEstadoPrestacion(turno)?.etiqueta).toBe('Validada');
        });

        it('mapea validada y ejecución a success y warning', () => {
            expect(tipoBadgeEstadoPrestacion('validada')).toBe('success');
            expect(tipoBadgeEstadoPrestacion('ejecucion')).toBe('warning');
            expect(tipoBadgeEstadoPrestacion('rechazada')).toBe('danger');
            expect(tipoBadgeEstadoPrestacion('vencida')).toBe('danger');
            expect(tipoBadgeEstadoPrestacion('auditoria')).toBe('info');
        });

        it('sin prestación o sin estadoActual.tipo devuelve null', () => {
            expect(estadoPrestacionTurno(turnoBase())).toBeNull();
            expect(estadoPrestacionTurno(turnoBase({ prestacion: { _id: 'p1' } }))).toBeNull();
        });

        it('sinDatos de asistencia usa badge info', () => {
            expect(asistenciaTurno(turnoBase({ asistencia: 'sinDatos' }))).toEqual({
                etiqueta: 'Sin datos',
                tipo: 'info',
            });
        });

        it('badge de prestación y asistencia coexisten con prestación en ejecución', () => {
            const turno = turnoBase({
                asistencia: 'asistio',
                horaAsistencia: new Date('2026-12-07T09:05:00'),
                prestacion: { _id: 'p1', estadoActual: { tipo: 'ejecucion' } },
            });
            expect(badgeEstadoPrestacion(turno)?.etiqueta).toBe('En ejecución');
            expect(asistenciaTurno(turno).etiqueta).toBe('Asistió 09:05');
        });

        it('cae a asistencia si no hay estado de prestación', () => {
            const turno = turnoBase({ asistencia: 'noAsistio' });
            expect(badgeEstadoPrestacion(turno)).toBeNull();
            expect(asistenciaTurno(turno).etiqueta).toBe('No asistió');
        });

        it('en ejecución expone profesional y horario de ejecución', () => {
            const turno = turnoBase({
                prestacion: {
                    _id: 'p1',
                    estadoActual: { tipo: 'ejecucion', createdAt: new Date('2026-12-07T10:15:00') },
                    solicitud: { profesional: { apellido: 'Pérez', nombre: 'Ana' } },
                    ejecucion: { fecha: new Date('2026-12-07T10:00:00') },
                },
            });
            expect(profesionalEjecucionPrestacion(turno)).toBe('Pérez, Ana');
            expect(horarioEjecucionPrestacion(turno)).toBe('07/12/2026 10:00');
        });

        it('no expone datos de ejecución fuera del estado ejecución', () => {
            const turno = turnoBase({
                prestacion: {
                    _id: 'p1',
                    estadoActual: { tipo: 'validada' },
                    ejecucion: { fecha: new Date('2026-12-07T10:00:00') },
                },
            });
            expect(profesionalEjecucionPrestacion(turno)).toBeNull();
            expect(horarioEjecucionPrestacion(turno)).toBeNull();
        });

        it('muestra hora de asistencia cuando corresponde', () => {
            const turno = turnoBase({
                asistencia: 'asistio',
                horaAsistencia: new Date('2026-12-07T09:05:00'),
            });
            expect(asistenciaTurno(turno).etiqueta).toBe('Asistió 09:05');
        });
    });

    describe('ámbito y procedimiento', () => {
        it('usa Ambulatorio por defecto (D6)', () => {
            expect(etiquetaAmbitoDetalle(turnoBase())).toBe('Ambulatorio');
        });

        it('usa procedimiento del turno y no agenda', () => {
            expect(procedimientoDetalleTurno(turnoBase())).toBe('Consulta');
            const sinConcepto = turnoBase({ procedimiento: undefined, tipoPrestacion: { conceptId: '2', term: 'Control' } as any });
            expect(procedimientoDetalleTurno(sinConcepto)).toBe('Control');
            const soloTermTipo = turnoBase({
                procedimiento: undefined,
                tipoPrestacion: { term: 'Solo término' } as any,
            });
            expect(procedimientoDetalleTurno(soloTermTipo)).toBe('Solo término');
        });
    });

    describe('rangoHorarioTurno', () => {
        const bloque: IBloque = {
            duracionTurno: 30,
            turnos: [],
        } as IBloque;
        const turno = turnoBase({ id: 't1' });
        bloque.turnos = [turno];
        const agenda = { bloques: [bloque] } as IAgenda;

        it('incluye fin y duración con bloque', () => {
            const rango = rangoHorarioTurno(turno, agenda);
            expect(rango.textoHorario).toContain('09:00');
            expect(rango.textoHorario).toContain('09:30');
            expect(rango.textoHorario).toContain('30 min');
        });

        it('solo hora de inicio sin bloque (D7)', () => {
            const rango = rangoHorarioTurno(turno, { bloques: [] } as IAgenda);
            expect(rango.textoHorario).toBe('09:00');
            expect(rango.horaFin).toBeUndefined();
        });

        it('resuelve bloqueDelTurno por id del turno', () => {
            expect(bloqueDelTurno(turno, agenda)).toBe(bloque);
        });
    });

    describe('etiquetaEstadoTurnoExcepcional', () => {
        it('suspendido y turno doble', () => {
            expect(etiquetaEstadoTurnoExcepcional(turnoBase({ estado: 'suspendido' }))).toBe('Suspendido');
            expect(etiquetaEstadoTurnoExcepcional(turnoBase({ estado: 'turnoDoble' }))).toBe('Turno doble');
            expect(etiquetaEstadoTurnoExcepcional(turnoBase({ estado: 'asignado' }))).toBeNull();
        });
    });

    describe('procedimiento sin dato', () => {
        it('devuelve Sin dato', () => {
            expect(procedimientoDetalleTurno(turnoBase({ procedimiento: undefined, tipoPrestacion: undefined })))
                .toBe('Sin dato');
        });
    });
});
