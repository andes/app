import moment from 'moment';
import {
    claveSemana,
    diasSemana,
    encabezadosSemana,
    esMismaSemana,
    finSemana,
    grillaMes,
    inicioSemana,
    rangoSemana,
} from './semana-calendario.util';

function dia(yyyyMmDd: string): Date {
    return moment(yyyyMmDd, 'YYYY-MM-DD').toDate();
}

function fmt(fecha: Date): string {
    return moment(fecha).format('YYYY-MM-DD');
}

describe('semana-calendario.util', () => {
    describe('inicioSemana / finSemana', () => {
        const ancla = dia('2026-12-09');

        it('domingo: semana 2026-12-06 a 2026-12-12', () => {
            expect(fmt(inicioSemana(ancla, 'domingo'))).toBe('2026-12-06');
            expect(fmt(finSemana(ancla, 'domingo'))).toBe('2026-12-12');
            expect(moment(finSemana(ancla, 'domingo')).format('HH:mm:ss.SSS')).toBe('23:59:59.999');
        });

        it('lunes: semana 2026-12-07 a 2026-12-13', () => {
            expect(fmt(inicioSemana(ancla, 'lunes'))).toBe('2026-12-07');
            expect(fmt(finSemana(ancla, 'lunes'))).toBe('2026-12-13');
        });

        it('cruce de año con domingo', () => {
            const finAnio = dia('2025-12-31');
            expect(fmt(inicioSemana(finAnio, 'domingo'))).toBe('2025-12-28');
            expect(fmt(finSemana(finAnio, 'domingo'))).toBe('2026-01-03');
        });

        it('cruce de año con lunes', () => {
            const finAnio = dia('2025-12-31');
            expect(fmt(inicioSemana(finAnio, 'lunes'))).toBe('2025-12-29');
            expect(fmt(finSemana(finAnio, 'lunes'))).toBe('2026-01-04');
        });
    });

    describe('diasSemana', () => {
        it('devuelve 7 días consecutivos sin duplicados (domingo)', () => {
            const dias = diasSemana(dia('2025-12-31'), 'domingo');
            expect(dias.length).toBe(7);
            const claves = dias.map(fmt);
            expect(new Set(claves).size).toBe(7);
            for (let i = 1; i < 7; i++) {
                expect(moment(dias[i]).diff(moment(dias[i - 1]), 'days')).toBe(1);
            }
            expect(claves[0]).toBe('2025-12-28');
            expect(claves[6]).toBe('2026-01-03');
        });
    });

    describe('esMismaSemana', () => {
        it('domingo: 2025-12-28 y 2026-01-03 misma semana', () => {
            expect(esMismaSemana(dia('2025-12-28'), dia('2026-01-03'), 'domingo')).toBe(true);
            expect(esMismaSemana(dia('2025-12-28'), dia('2026-01-03'), 'lunes')).toBe(false);
        });

        it('lunes: 2025-12-29 y 2026-01-04 misma semana', () => {
            expect(esMismaSemana(dia('2025-12-29'), dia('2026-01-04'), 'lunes')).toBe(true);
            expect(esMismaSemana(dia('2025-12-29'), dia('2026-01-04'), 'domingo')).toBe(false);
        });
    });

    describe('claveSemana', () => {
        it('igual dentro de la semana, distinta entre semanas consecutivas', () => {
            const miercoles = dia('2026-12-09');
            const sabado = dia('2026-12-12');
            const domingoSig = dia('2026-12-13');
            expect(claveSemana(miercoles, 'domingo')).toBe(claveSemana(sabado, 'domingo'));
            expect(claveSemana(miercoles, 'domingo')).not.toBe(claveSemana(domingoSig, 'domingo'));
        });
    });

    describe('encabezadosSemana', () => {
        it('domingo primero con acentos', () => {
            expect(encabezadosSemana('domingo')).toEqual([
                'Domingo',
                'Lunes',
                'Martes',
                'Miércoles',
                'Jueves',
                'Viernes',
                'Sábado',
            ]);
        });

        it('lunes primero rotado', () => {
            expect(encabezadosSemana('lunes')).toEqual([
                'Lunes',
                'Martes',
                'Miércoles',
                'Jueves',
                'Viernes',
                'Sábado',
                'Domingo',
            ]);
        });
    });

    describe('rangoSemana', () => {
        it('usa inicio y fin de día completos', () => {
            const { desde, hasta } = rangoSemana(dia('2026-12-09'), 'domingo');
            expect(moment(desde).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-12-06 00:00:00.000');
            expect(moment(hasta).format('YYYY-MM-DD HH:mm:ss.SSS')).toBe('2026-12-12 23:59:59.999');
        });
    });

    describe('grillaMes', () => {
        function primeraYUltimaCelda(fecha: Date, primerDia: 'domingo' | 'lunes') {
            const filas = grillaMes(fecha, primerDia);
            return {
                filas: filas.length,
                primera: fmt(filas[0][0]),
                ultima: fmt(filas[filas.length - 1][6]),
            };
        }

        it('febrero 2026 domingo: 4 filas', () => {
            const r = primeraYUltimaCelda(dia('2026-02-15'), 'domingo');
            expect(r.filas).toBe(4);
            expect(r.primera).toBe('2026-02-01');
            expect(r.ultima).toBe('2026-02-28');
        });

        it('febrero 2026 lunes: 5 filas', () => {
            const r = primeraYUltimaCelda(dia('2026-02-15'), 'lunes');
            expect(r.filas).toBe(5);
            expect(r.primera).toBe('2026-01-26');
            expect(r.ultima).toBe('2026-03-01');
        });

        it('marzo 2026 domingo: 5 filas', () => {
            const r = primeraYUltimaCelda(dia('2026-03-15'), 'domingo');
            expect(r.filas).toBe(5);
            expect(r.primera).toBe('2026-03-01');
            expect(r.ultima).toBe('2026-04-04');
        });

        it('marzo 2026 lunes: 6 filas', () => {
            const r = primeraYUltimaCelda(dia('2026-03-15'), 'lunes');
            expect(r.filas).toBe(6);
            expect(r.primera).toBe('2026-02-23');
            expect(r.ultima).toBe('2026-04-05');
        });

        it('agosto 2026: 6 filas en ambos valores', () => {
            expect(primeraYUltimaCelda(dia('2026-08-15'), 'domingo').filas).toBe(6);
            expect(primeraYUltimaCelda(dia('2026-08-15'), 'lunes').filas).toBe(6);
        });

        it('diciembre 2026 domingo: 5 filas', () => {
            const r = primeraYUltimaCelda(dia('2026-12-15'), 'domingo');
            expect(r.filas).toBe(5);
            expect(r.primera).toBe('2026-11-29');
            expect(r.ultima).toBe('2027-01-02');
        });

        it('cada fila tiene 7 fechas consecutivas', () => {
            const filas = grillaMes(dia('2026-12-15'), 'domingo');
            filas.forEach((fila, idx) => {
                expect(fila.length).toBe(7);
                if (idx > 0) {
                    expect(moment(fila[0]).diff(moment(filas[idx - 1][6]), 'days')).toBe(1);
                }
            });
        });
    });
});
