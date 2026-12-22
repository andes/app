import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import {
    haystackPacienteTurnoMapa,
    normalizarTextoBusquedaMapa,
    tokensBusquedaPacienteMapa,
    turnoCoincideBusquedaPacienteMapa,
} from './mapa-buscar-paciente.util';

function pacienteBase(overrides: Partial<ITurno['paciente']> = {}): ITurno['paciente'] {
    return {
        id: '1',
        nombre: 'Juan',
        apellido: 'García',
        alias: '',
        documento: '23680640',
        fechaNacimiento: new Date(),
        telefono: '',
        sexo: '',
        carpetaEfectores: [{ organizacion: '', nroCarpeta: '' }],
        obraSocial: {} as ITurno['paciente']['obraSocial'],
        ...overrides,
    };
}

function turnoConPaciente(
    overrides: Partial<ITurno['paciente']> = {},
    estado: string = 'asignado',
): ITurno {
    return {
        estado,
        paciente: pacienteBase(overrides),
    } as ITurno;
}

describe('mapa-buscar-paciente.util', () => {
    it('tokens vacíos con término en blanco', () => {
        expect(tokensBusquedaPacienteMapa('')).toEqual([]);
        expect(tokensBusquedaPacienteMapa('   ')).toEqual([]);
        expect(turnoCoincideBusquedaPacienteMapa({} as ITurno, [])).toBe(true);
    });

    it('coincide un token en apellido', () => {
        const turno = turnoConPaciente({});
        const tokens = tokensBusquedaPacienteMapa('garcia');
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokens)).toBe(true);
    });

    it('exige AND entre tokens apellido y nombre', () => {
        const turno = turnoConPaciente({});
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('GARCIA JUAN'))).toBe(true);
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('GARCIA PEDRO'))).toBe(false);
    });

    it('ignora tildes al comparar', () => {
        const turno = turnoConPaciente({ apellido: 'García' });
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('garcia'))).toBe(true);
    });

    it('DNI sin puntos coincide con documento formateado en haystack', () => {
        const turno = turnoConPaciente({ documento: '23.680.640' });
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('23680640'))).toBe(true);
    });

    it('coincide por alias', () => {
        const turno = turnoConPaciente({ alias: 'Juanchi', nombre: 'Juan' });
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('juanchi'))).toBe(true);
    });

    it('turnoDoble con paciente puede coincidir', () => {
        const turno = { ...turnoConPaciente({}), estado: 'turnoDoble' } as ITurno;
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('juan'))).toBe(true);
    });

    it('sin paciente no coincide con búsqueda activa', () => {
        const turno = { estado: 'asignado', paciente: null } as unknown as ITurno;
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('juan'))).toBe(false);
    });

    it('numeroIdentificacion en haystack', () => {
        const turno = turnoConPaciente({
            documento: '',
            numeroIdentificacion: 'ABC-991122',
        } as Partial<ITurno['paciente']>);
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('991122'))).toBe(true);
    });

    it('metacaracteres se tratan como texto literal', () => {
        const turno = turnoConPaciente({ nombre: 'Ana (test)', apellido: 'Lopez' });
        expect(turnoCoincideBusquedaPacienteMapa(turno, tokensBusquedaPacienteMapa('(test)'))).toBe(true);
    });

    it('normalizarTextoBusquedaMapa colapsa espacios', () => {
        expect(normalizarTextoBusquedaMapa('  Ñoño   Perez  ')).toBe('nono perez');
    });

    it('haystack incluye variantes de nombre', () => {
        const turno = turnoConPaciente({});
        const haystack = haystackPacienteTurnoMapa(turno);
        expect(haystack.some((c) => c.includes('garcia') && c.includes('juan'))).toBe(true);
    });
});
