import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { indicadorAsistenciaGrillaMapa } from './mapa-asistencia-indicador.util';

describe('mapa-asistencia-indicador.util', () => {
    it('muestra asistio sin prestación', () => {
        const turno = { asistencia: 'asistio' } as ITurno;
        expect(indicadorAsistenciaGrillaMapa(turno)).toBe('asistio');
    });

    it('muestra asistio con prestación en ejecución', () => {
        const turno = {
            asistencia: 'asistio',
            prestacion: { estadoActual: { tipo: 'ejecucion' } },
        } as ITurno;
        expect(indicadorAsistenciaGrillaMapa(turno)).toBe('asistio');
    });

    it('muestra noAsistio', () => {
        const turno = { asistencia: 'noAsistio' } as ITurno;
        expect(indicadorAsistenciaGrillaMapa(turno)).toBe('noAsistio');
    });
});
