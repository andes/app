import { calcularCamasDisponibles, calcularTotalCapacidad, crearSnapshotIndicadores, filtrarCamasIndicadores } from './capacidad-ocupacion';
import { ISnapshot } from '../../interfaces/ISnapshot';
import { BehaviorSubject, Subscription } from 'rxjs';

describe('Capacidad de internación', () => {
    const camas = ['123', '123', '456'].map(conceptId => ({ unidadOrganizativa: { conceptId } } as ISnapshot));

    it('conserva el conteo habitual sin configuración', () => {
        expect(calcularTotalCapacidad(camas)).toBe(3);
        expect(calcularTotalCapacidad(camas, [], '123')).toBe(2);
    });

    it('reemplaza el conteo de la unidad configurada sin duplicarlo', () => {
        expect(calcularTotalCapacidad(camas, [{ conceptId: '123', capacidad: 10 }])).toBe(11);
    });

    it('mantiene la capacidad manual aunque otros filtros no devuelvan camas', () => {
        expect(calcularTotalCapacidad([], [{ conceptId: '123', capacidad: 10 }], '123')).toBe(10);
    });

    it('suma todas las capacidades, incluso de unidades sin camas', () => {
        expect(calcularTotalCapacidad(camas, [
            { conceptId: '123', capacidad: 10 },
            { conceptId: '789', capacidad: 5 }
        ])).toBe(16);
    });

    it('usa el conteo habitual de una unidad sin configuración', () => {
        expect(calcularTotalCapacidad(camas, [{ conceptId: '123', capacidad: 10 }], '456')).toBe(1);
    });

    it('vuelve al conteo habitual cuando se elimina la capacidad', () => {
        expect(calcularTotalCapacidad(camas, [], '123')).toBe(2);
    });

    it('ignora capacidades inválidas sin ocultar el conteo habitual', () => {
        [0, -1, 1.5, NaN, Infinity, null].forEach(capacidad => {
            expect(calcularTotalCapacidad(camas, [{ conceptId: '123', capacidad }])).toBe(3);
        });
    });
});

describe('Camas incluidas en los indicadores', () => {
    const camas = ['disponible', 'ocupada', 'bloqueada', 'inactiva'].map(estado => ({
        estado, esCensable: true, unidadOrganizativa: { conceptId: '123' }
    } as ISnapshot));

    it('excluye las bloqueadas del total médico y conserva disponibles y ocupadas', () => {
        const resultado = filtrarCamasIndicadores(camas, true);
        expect(resultado.map(cama => cama.estado)).toEqual(['disponible', 'ocupada']);
        expect(calcularTotalCapacidad(resultado)).toBe(2);
    });

    it('conserva el conteo de bloqueadas en las otras capas', () => {
        const resultado = filtrarCamasIndicadores(camas, false);
        expect(resultado.map(cama => cama.estado)).toEqual(['disponible', 'ocupada', 'bloqueada']);
        expect(resultado.length).toBe(3);
    });

    it('mantiene la capacidad manual aunque existan camas bloqueadas', () => {
        const resultado = filtrarCamasIndicadores(camas, true);
        expect(calcularTotalCapacidad(resultado, [{ conceptId: '123', capacidad: 20 }], '123')).toBe(20);
    });

    it('excluye bloqueadas del conteo de unidades sin capacidad al sumar con unidades configuradas', () => {
        const resultado = filtrarCamasIndicadores([
            ...camas,
            { estado: 'ocupada', esCensable: true, unidadOrganizativa: { conceptId: '456' } } as ISnapshot
        ], true);
        expect(calcularTotalCapacidad(resultado, [{ conceptId: '456', capacidad: 10 }])).toBe(12);
    });

    it('devuelve cero si todas las camas están bloqueadas y no hay capacidad manual', () => {
        const resultado = filtrarCamasIndicadores([camas[2]], true);
        expect(calcularTotalCapacidad(resultado)).toBe(0);
    });

    it('sigue excluyendo las salas y las camas inactivas en todas las capas', () => {
        [true, false].forEach(esMedica => {
            expect(filtrarCamasIndicadores([
                camas[3], { estado: 'ocupada', sala: true } as ISnapshot
            ], esMedica)).toEqual([]);
        });
    });

    it('cuenta solo camas censables de unidades sin capacidad activa en la capa médica', () => {
        const snapshot = [
            { estado: 'ocupada', esCensable: true, unidadOrganizativa: { conceptId: '123' } },
            { estado: 'disponible', esCensable: false, unidadOrganizativa: { conceptId: '123' } },
            { estado: 'ocupada', esCensable: false, unidadOrganizativa: { conceptId: '456' } },
            { estado: 'disponible', esCensable: true, unidadOrganizativa: { conceptId: '456' } }
        ] as ISnapshot[];
        const capacidades = [{ conceptId: '123', capacidad: 10 }, { conceptId: '456', capacidad: null }];
        const resultado = filtrarCamasIndicadores(snapshot, true, capacidades);

        expect(resultado).toEqual([snapshot[0], snapshot[1], snapshot[3]]);
        expect(calcularTotalCapacidad(resultado, capacidades)).toBe(11);
        expect(calcularCamasDisponibles(resultado, capacidades)).toBe(10);
        expect(filtrarCamasIndicadores(snapshot, false, capacidades)).toEqual(snapshot);
    });
});

describe('Disponibilidad por unidad organizativa', () => {
    const camas = [
        { estado: 'ocupada', esCensable: true, unidadOrganizativa: { conceptId: '123' } },
        { estado: 'ocupada', esCensable: true, unidadOrganizativa: { conceptId: '123' } },
        { estado: 'disponible', esCensable: true, unidadOrganizativa: { conceptId: '123' } },
        { estado: 'ocupada', esCensable: true, unidadOrganizativa: { conceptId: '456' } },
        { estado: 'disponible', esCensable: true, unidadOrganizativa: { conceptId: '456' } }
    ] as ISnapshot[];

    it('resta ocupadas de la capacidad configurada y no del conteo físico', () => {
        expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad: 20 }], '123')).toBe(18);
    });

    it('usa el conteo habitual cuando la unidad no tiene capacidad configurada', () => {
        expect(calcularCamasDisponibles(camas, [], '123')).toBe(1);
    });

    it('suma unidades configuradas y unidades con conteo habitual', () => {
        expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad: 20 }])).toBe(19);
    });

    it('mantiene cero cuando las ocupadas superan la capacidad', () => {
        expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad: 1 }], '123')).toBe(0);
    });

    it('no descuenta la sobreocupación de una unidad a otra', () => {
        expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad: 1 }])).toBe(1);
    });

    it('incluye unidades configuradas sin camas físicas', () => {
        expect(calcularCamasDisponibles([], [{ conceptId: '789', capacidad: 5 }])).toBe(5);
    });

    it('no suma bloqueadas ni inactivas al total usado para calcular disponibilidad', () => {
        const snapshot = filtrarCamasIndicadores([
            ...camas,
            { estado: 'bloqueada', unidadOrganizativa: { conceptId: '123' } } as ISnapshot,
            { estado: 'inactiva', unidadOrganizativa: { conceptId: '123' } } as ISnapshot
        ], true);
        expect(calcularCamasDisponibles(snapshot, [], '123')).toBe(1);
        expect(calcularCamasDisponibles(snapshot, [{ conceptId: '123', capacidad: 20 }], '123')).toBe(18);
    });

    it('vuelve al conteo habitual al eliminar una capacidad', () => {
        expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad: 20 }], '123')).toBe(18);
        expect(calcularCamasDisponibles(camas, [], '123')).toBe(1);
    });

    it('conserva el conteo habitual ante capacidades inválidas', () => {
        [0, -1, 1.5, null].forEach(capacidad => {
            expect(calcularCamasDisponibles(camas, [{ conceptId: '123', capacidad }], '123')).toBe(1);
        });
    });
});

describe('Fuente de los indicadores de estado-servicio', () => {
    const camas = [
        { estado: 'ocupada', unidadOrganizativa: { conceptId: '123' } },
        { estado: 'disponible', unidadOrganizativa: { conceptId: '123' } },
        { estado: 'ocupada', sala: true, unidadOrganizativa: { conceptId: '123' }, paciente: { id: 'simulado' } },
        { estado: 'ocupada', unidadOrganizativa: { conceptId: '456' } }
    ] as ISnapshot[];
    let capa$: BehaviorSubject<string>;
    let originales$: BehaviorSubject<ISnapshot[]>;
    let filtradas$: BehaviorSubject<ISnapshot[]>;
    let unidad$: BehaviorSubject<{ conceptId: string }>;
    let resultado: ISnapshot[];
    let emisiones: number;
    let subs: Subscription;

    beforeEach(() => {
        capa$ = new BehaviorSubject('medica');
        originales$ = new BehaviorSubject(camas);
        filtradas$ = new BehaviorSubject([]);
        unidad$ = new BehaviorSubject(null);
        emisiones = 0;
        subs = crearSnapshotIndicadores(capa$, originales$, filtradas$, unidad$).subscribe(valor => {
            resultado = valor;
            emisiones++;
        });
    });

    afterEach(() => subs.unsubscribe());

    it('ignora los cambios en el resultado de los filtros de sector, paciente y estado', () => {
        const iniciales = emisiones;
        filtradas$.next([camas[0]]);
        filtradas$.next([camas[1]]);
        filtradas$.next([]);
        expect(resultado).toEqual(camas);
        expect(emisiones).toBe(iniciales);
    });

    it('aplica únicamente unidad organizativa, incluyendo sus salas y pacientes', () => {
        unidad$.next({ conceptId: '123' });
        expect(resultado).toEqual(camas.slice(0, 3));
        expect(resultado.some(cama => cama.sala && !!cama.paciente)).toBe(true);
        filtradas$.next([]);
        expect(resultado).toEqual(camas.slice(0, 3));
    });

    it('recupera todas las unidades al quitar la selección', () => {
        unidad$.next({ conceptId: '123' });
        unidad$.next(null);
        expect(resultado).toEqual(camas);
    });

    it('actualiza los indicadores al cambiar los datos originales del mapa', () => {
        originales$.next([camas[1]]);
        expect(resultado).toEqual([camas[1]]);
    });

    it('conserva la fuente filtrada en las demás capas', () => {
        ['estadistica', 'estadistica-v2', 'enfermeria', 'interconsultores'].forEach(capa => {
            capa$.next(capa);
            filtradas$.next([camas[0]]);
            expect(resultado).toEqual([camas[0]]);
            filtradas$.next([]);
            expect(resultado).toEqual([]);
        });
    });

    it('deja de usar la fuente filtrada al pasar a capa médica', () => {
        capa$.next('estadistica');
        filtradas$.next([]);
        capa$.next('medica');
        expect(resultado).toEqual(camas);
        filtradas$.next([camas[0]]);
        expect(resultado).toEqual(camas);
    });
});
