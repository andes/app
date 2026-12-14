import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { IBloque } from 'src/app/interfaces/turnos/IBloque';
import { contenidoHoverTurno } from './contenido-hover.util';

function turnoBase(extra: Partial<ITurno> = {}): ITurno {
    return {
        horaInicio: new Date('2026-12-07T09:00:00'),
        asistencia: 'sinDatos',
        procedimiento: { conceptId: '1', term: 'Consulta clínica' },
        paciente: {
            apellido: 'Pérez',
            nombre: 'Ana',
            documento: '30111222',
        } as ITurno['paciente'],
        ...extra,
    } as ITurno;
}

function agendaConBloque(turno: ITurno): IAgenda {
    const bloque: IBloque = {
        duracionTurno: 30,
        turnos: [turno],
    } as IBloque;
    return { bloques: [bloque] } as IAgenda;
}

function fila(contenido: ReturnType<typeof contenidoHoverTurno>, etiqueta: string) {
    return contenido.filas.find((f) => f.etiqueta === etiqueta);
}

describe('contenidoHoverTurno', () => {
    it('arma un turno completo con paciente, documento, horario con bloque, ámbito e icono', () => {
        const turno = turnoBase({
            id: 't1',
            ambitoOrigen: 'internacion',
        });
        const agenda = agendaConBloque(turno);
        const contenido = contenidoHoverTurno(turno, agenda);

        expect(contenido.titulo).toBe('Pérez, Ana');
        expect(contenido.subtitulo).toBe('30.111.222');
        expect(fila(contenido, 'Horario')?.valor).toContain('09:00');
        expect(fila(contenido, 'Horario')?.valor).toContain('09:30');
        expect(fila(contenido, 'Horario')?.valor).toContain('30 min');
        expect(fila(contenido, 'Procedimiento')?.valor).toBe('Consulta clínica');
        expect(fila(contenido, 'Ámbito')).toEqual({
            etiqueta: 'Ámbito',
            valor: 'Internación',
            icono: 'cama',
        });
        expect(fila(contenido, 'Nota del turno')).toBeUndefined();
        expect(fila(contenido, 'Estado')).toBeUndefined();
    });

    it('sobreturno sin bloque: solo hora de inicio', () => {
        const turno = turnoBase({ id: 't1' });
        const contenido = contenidoHoverTurno(turno, { bloques: [] } as IAgenda);

        expect(fila(contenido, 'Horario')?.valor).toBe('09:00');
    });

    it('sin ambitoOrigen muestra Ambulatorio con icono por defecto', () => {
        const turno = turnoBase({ ambitoOrigen: undefined });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Ámbito')).toEqual({
            etiqueta: 'Ámbito',
            valor: 'Ambulatorio',
            icono: 'clipboard-check',
        });
    });

    it('incluye fila de nota del turno cuando turno.nota tiene valor', () => {
        const turno = turnoBase({ nota: 'Traer estudios previos' });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Nota del turno')).toEqual({
            etiqueta: 'Nota del turno',
            valor: 'Traer estudios previos',
        });
    });

    it('sin nota no agrega fila de nota', () => {
        const turno = turnoBase({ nota: '' });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Nota del turno')).toBeUndefined();
    });

    it('sin procedimiento del turno usa tipoPrestacion (misma regla que detalle-turno)', () => {
        const turno = turnoBase({
            procedimiento: undefined,
            tipoPrestacion: { conceptId: 'tp1', term: 'Control de salud' } as ITurno['tipoPrestacion'],
        });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Procedimiento')?.valor).toBe('Control de salud');
    });

    it('turno doble agrega fila de estado excepcional', () => {
        const turno = turnoBase({ estado: 'turnoDoble' });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Estado')).toEqual({
            etiqueta: 'Estado',
            valor: 'Turno doble',
        });
    });

    it('turno suspendido agrega fila de estado excepcional', () => {
        const turno = turnoBase({ estado: 'suspendido' });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(fila(contenido, 'Estado')).toEqual({
            etiqueta: 'Estado',
            valor: 'Suspendido',
        });
    });

    it('usa apellido y alias en el título cuando hay alias', () => {
        const turno = turnoBase({
            paciente: {
                apellido: 'Gómez',
                alias: 'María',
                nombre: 'Mariana',
                documento: '12345678',
            } as ITurno['paciente'],
        });
        const contenido = contenidoHoverTurno(turno, agendaConBloque(turno));

        expect(contenido.titulo).toBe('Gómez, María');
    });
});
