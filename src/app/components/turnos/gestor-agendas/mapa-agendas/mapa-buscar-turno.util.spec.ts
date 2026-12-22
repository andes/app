import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { buscarTurnoEnAgendasMapa } from './mapa-buscar-turno.util';

describe('mapa-buscar-turno.util', () => {
    it('encuentra turno por id en bloques', () => {
        const agendas = [{
            id: 'a1',
            bloques: [{
                turnos: [{ id: 't1', paciente: { id: 'p1' } }],
            }],
        }] as IAgenda[];
        const res = buscarTurnoEnAgendasMapa(agendas, 't1');
        expect(res?.turno.id).toBe('t1');
        expect(res?.agenda.id).toBe('a1');
    });
});
