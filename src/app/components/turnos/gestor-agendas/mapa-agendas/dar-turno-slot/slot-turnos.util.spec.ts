import moment from 'moment';
import { IAgenda } from '../../../../../interfaces/turnos/IAgenda';
import { IBloque } from '../../../../../interfaces/turnos/IBloque';
import { ITurno } from '../../../../../interfaces/turnos/ITurno';
import { SlotSeleccionado } from './dar-turno-slot.interface';
import {
    ContadoresBloque,
    filtrarBloquesPorSlot,
    permitirTurnoDoble,
    slotEsAsignable,
    slotTieneTurnoDisponible,
    validarSlotParaDarTurno,
} from './slot-turnos.util';

const DIA = '2026-03-02';

function dia(yyyyMmDd: string): Date {
    return moment(yyyyMmDd, 'YYYY-MM-DD').toDate();
}

function slotEnDia(yyyyMmDd: string, hora: number, minuto: number, intervaloMin = 30): SlotSeleccionado {
    const base = moment(yyyyMmDd, 'YYYY-MM-DD');
    const horaInicio = base.clone().hour(hora).minute(minuto).toDate();
    const horaFin = moment(horaInicio).add(intervaloMin, 'minutes').toDate();
    return {
        fecha: dia(yyyyMmDd),
        horaInicio,
        horaFin,
    };
}

function turno(yyyyMmDd: string, hora: number, minuto: number, estado: string): ITurno {
    const horaInicio = moment(yyyyMmDd, 'YYYY-MM-DD').hour(hora).minute(minuto).toDate();
    return {
        _id: `t-${hora}-${minuto}-${estado}`,
        id: `t-${hora}-${minuto}-${estado}`,
        horaInicio,
        estado,
        asistencia: '',
        paciente: { id: '', nombre: '', apellido: '' },
    } as ITurno;
}

function bloque(
    yyyyMmDd: string,
    desdeH: number,
    desdeM: number,
    opts: {
        duracionTurno?: number;
        turnos?: ITurno[];
        tipoPrestaciones?: { _id: string }[];
    } = {},
): IBloque {
    const horaInicio = moment(yyyyMmDd, 'YYYY-MM-DD').hour(desdeH).minute(desdeM).toDate();
    return {
        id: `b-${desdeH}-${desdeM}`,
        horaInicio,
        horaFin: moment(horaInicio).add(4, 'hours').toDate(),
        duracionTurno: opts.duracionTurno ?? 30,
        citarPorBloque: false,
        cantidadBloque: 1,
        turnos: opts.turnos ?? [],
        tipoPrestaciones: (opts.tipoPrestaciones ?? [{ _id: 'tipo-default' }]) as IBloque['tipoPrestaciones'],
    } as IBloque;
}

function agendaEnDia(yyyyMmDd: string, bloques: IBloque[]): IAgenda {
    const base = moment(yyyyMmDd, 'YYYY-MM-DD');
    return {
        horaInicio: base.clone().hour(8).minute(0).toDate(),
        horaFin: base.clone().hour(18).minute(0).toDate(),
        bloques,
    } as IAgenda;
}

describe('slotEsAsignable', () => {
    it('rechaza slot con horaInicio 1 h antes de ahora (R1)', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(10).minute(0).toDate();
        const slot = slotEnDia(DIA, 9, 0);
        expect(slotEsAsignable(slot, ahora)).toBe(false);
    });

    it('acepta slot futuro', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(9).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        expect(slotEsAsignable(slot, ahora)).toBe(true);
    });
});

describe('slotTieneTurnoDisponible', () => {
    it('sin agendas en día futuro → false', () => {
        const slot = slotEnDia(DIA, 10, 0);
        expect(slotTieneTurnoDisponible([], slot)).toBe(false);
    });
});

describe('validarSlotParaDarTurno', () => {
    const ahoraBase = moment(DIA, 'YYYY-MM-DD').hour(10).minute(0).toDate();

    it('caso 1: slot 1 h antes de ahora → pasado', () => {
        const slot = slotEnDia(DIA, 9, 0);
        const r = validarSlotParaDarTurno([], slot, ['*'], ahoraBase);
        expect(r).toEqual({ valido: false, motivo: 'pasado' });
    });

    it('caso 2: slot futuro sin agendas → sin_turno_disponible', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const r = validarSlotParaDarTurno([], slot, ['*'], ahora);
        expect(r).toEqual({ valido: false, motivo: 'sin_turno_disponible' });
    });

    it('caso 3: turno asignado en slot → sin_turno_disponible', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const agendas = [
            agendaEnDia(DIA, [
                bloque(DIA, 9, 0, {
                    turnos: [turno(DIA, 10, 0, 'asignado')],
                }),
            ]),
        ];
        const r = validarSlotParaDarTurno(agendas, slot, ['*'], ahora);
        expect(r).toEqual({ valido: false, motivo: 'sin_turno_disponible' });
    });

    it('caso 4: turno disponible 60 min desde hora anterior intersecta slot → válido', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const agendas = [
            agendaEnDia(DIA, [
                bloque(DIA, 9, 0, {
                    duracionTurno: 60,
                    turnos: [turno(DIA, 9, 30, 'disponible')],
                }),
            ]),
        ];
        const r = validarSlotParaDarTurno(agendas, slot, ['*'], ahora);
        expect(r).toEqual({ valido: true });
    });

    it('caso 5: turno disponible solo fuera del slot → sin_turno_disponible', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const agendas = [
            agendaEnDia(DIA, [
                bloque(DIA, 9, 0, {
                    turnos: [turno(DIA, 11, 0, 'disponible')],
                }),
            ]),
        ];
        const r = validarSlotParaDarTurno(agendas, slot, ['*'], ahora);
        expect(r).toEqual({ valido: false, motivo: 'sin_turno_disponible' });
    });

    it('caso 6: permisos excluyen agenda A; agenda B tiene disponible en slot → válido', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const agendaA = agendaEnDia(DIA, [
            bloque(DIA, 9, 0, {
                tipoPrestaciones: [{ _id: 'tipo-a' }],
                turnos: [turno(DIA, 10, 0, 'disponible')],
            }),
        ]);
        const agendaB = agendaEnDia(DIA, [
            bloque(DIA, 9, 0, {
                tipoPrestaciones: [{ _id: 'tipo-b' }],
                turnos: [turno(DIA, 10, 0, 'disponible')],
            }),
        ]);
        agendaB.horaInicio = moment(DIA, 'YYYY-MM-DD').hour(14).minute(0).toDate();
        const r = validarSlotParaDarTurno([agendaA, agendaB], slot, ['tipo-b'], ahora);
        expect(r).toEqual({ valido: true });
    });

    it('caso 7: solo agendas excluidas por permiso con turnos en slot → sin_agendas_permitidas', () => {
        const ahora = moment(DIA, 'YYYY-MM-DD').hour(8).minute(0).toDate();
        const slot = slotEnDia(DIA, 10, 0);
        const agendas = [
            agendaEnDia(DIA, [
                bloque(DIA, 9, 0, {
                    tipoPrestaciones: [{ _id: 'tipo-a' }],
                    turnos: [turno(DIA, 10, 0, 'disponible')],
                }),
            ]),
        ];
        const r = validarSlotParaDarTurno(agendas, slot, ['tipo-b'], ahora);
        expect(r).toEqual({ valido: false, motivo: 'sin_agendas_permitidas' });
    });
});

describe('filtrarBloquesPorSlot', () => {
    it('conserva solo el bloque con turno disponible en el slot', () => {
        const slot = slotEnDia(DIA, 10, 0);
        const bloqueManana = bloque(DIA, 8, 0, {
            turnos: [turno(DIA, 10, 0, 'disponible')],
        });
        const bloqueTarde = bloque(DIA, 14, 0, {
            turnos: [turno(DIA, 15, 0, 'disponible')],
        });
        const resultado = filtrarBloquesPorSlot([bloqueManana, bloqueTarde], slot);
        expect(resultado).toEqual([bloqueManana]);
    });

    it('excluye bloques sin turnos disponibles que intersecten el slot', () => {
        const slot = slotEnDia(DIA, 10, 0);
        const bloqueOcupado = bloque(DIA, 9, 0, {
            turnos: [turno(DIA, 10, 0, 'asignado')],
        });
        const bloqueOtroHorario = bloque(DIA, 11, 0, {
            turnos: [turno(DIA, 11, 0, 'disponible')],
        });
        expect(filtrarBloquesPorSlot([bloqueOcupado, bloqueOtroHorario], slot)).toEqual([]);
    });

    it('sin slot devuelve la lista sin cambios', () => {
        const bloques = [bloque(DIA, 9, 0, { turnos: [turno(DIA, 10, 0, 'disponible')] })];
        expect(filtrarBloquesPorSlot(bloques, null)).toBe(bloques);
    });
});

describe('permitirTurnoDoble', () => {
    const contadorOk: ContadoresBloque = {
        delDia: 2,
        programado: 2,
        gestion: 2,
        profesional: 2,
    };

    it('habilita cuando el siguiente turno está disponible y hay al menos 2 cupos del tipo', () => {
        const bloqueTurnos = bloque(DIA, 9, 0, {
            turnos: [
                turno(DIA, 10, 0, 'disponible'),
                turno(DIA, 10, 30, 'disponible'),
            ],
        });
        expect(permitirTurnoDoble(bloqueTurnos, 0, 'programado', contadorOk)).toBe(true);
    });

    it('rechaza el último turno del bloque', () => {
        const bloqueTurnos = bloque(DIA, 9, 0, {
            turnos: [
                turno(DIA, 10, 0, 'disponible'),
                turno(DIA, 10, 30, 'disponible'),
            ],
        });
        expect(permitirTurnoDoble(bloqueTurnos, 1, 'programado', contadorOk)).toBe(false);
    });

    it('rechaza si el siguiente turno no está disponible', () => {
        const bloqueTurnos = bloque(DIA, 9, 0, {
            turnos: [
                turno(DIA, 10, 0, 'disponible'),
                turno(DIA, 10, 30, 'asignado'),
            ],
        });
        expect(permitirTurnoDoble(bloqueTurnos, 0, 'programado', contadorOk)).toBe(false);
    });

    it('rechaza bloques con pacienteSimultaneos', () => {
        const bloqueTurnos = {
            ...bloque(DIA, 9, 0, {
                turnos: [
                    turno(DIA, 10, 0, 'disponible'),
                    turno(DIA, 10, 30, 'disponible'),
                ],
            }),
            pacienteSimultaneos: true,
        } as IBloque;
        expect(permitirTurnoDoble(bloqueTurnos, 0, 'programado', contadorOk)).toBe(false);
    });

    it('con citarPorBloque exige la misma horaInicio en ambos turnos', () => {
        const bloqueTurnos = {
            ...bloque(DIA, 9, 0, {
                turnos: [
                    turno(DIA, 10, 0, 'disponible'),
                    turno(DIA, 10, 30, 'disponible'),
                ],
            }),
            citarPorBloque: true,
        } as IBloque;
        expect(permitirTurnoDoble(bloqueTurnos, 0, 'programado', contadorOk)).toBe(false);

        const mismaHora = bloque(DIA, 9, 0, {
            turnos: [
                turno(DIA, 10, 0, 'disponible'),
                turno(DIA, 10, 0, 'disponible'),
            ],
        });
        (mismaHora as IBloque).citarPorBloque = true;
        expect(permitirTurnoDoble(mismaHora, 0, 'programado', contadorOk)).toBe(true);
    });

    it('rechaza si el contador del tipo tiene menos de 2 cupos', () => {
        const bloqueTurnos = bloque(DIA, 9, 0, {
            turnos: [
                turno(DIA, 10, 0, 'disponible'),
                turno(DIA, 10, 30, 'disponible'),
            ],
        });
        const contadorBajo: ContadoresBloque = { ...contadorOk, programado: 1 };
        expect(permitirTurnoDoble(bloqueTurnos, 0, 'programado', contadorBajo)).toBe(false);
    });
});
