import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { estadoPrestacionParaMapa } from './mapa-prestacion-estado.util';

function turnoConPrestacion(tipo?: string): ITurno {
    return {
        prestacion: tipo === undefined
            ? { _id: 'p-1' }
            : { _id: 'p-1', estadoActual: { tipo } },
    } as ITurno;
}

describe('mapa-prestacion-estado.util', () => {
    describe('estadoPrestacionParaMapa', () => {
        it('devuelve null si el turno no tiene prestación', () => {
            expect(estadoPrestacionParaMapa({} as ITurno)).toBeNull();
        });

        it('devuelve null si la prestación no tiene estadoActual.tipo', () => {
            expect(estadoPrestacionParaMapa(turnoConPrestacion())).toBeNull();
        });

        it('mapea tipo ejecucion a ejecucion', () => {
            expect(estadoPrestacionParaMapa(turnoConPrestacion('ejecucion'))).toBe('ejecucion');
        });

        it('mapea tipo validada a validada', () => {
            expect(estadoPrestacionParaMapa(turnoConPrestacion('validada'))).toBe('validada');
        });

        it('devuelve null para pendiente, anulada, modificada y auditoria', () => {
            for (const tipo of ['pendiente', 'anulada', 'modificada', 'auditoria'] as const) {
                expect(estadoPrestacionParaMapa(turnoConPrestacion(tipo))).toBeNull();
            }
        });
    });
});
