import { ICapacidadOcupacion } from '../../interfaces/IMaquinaEstados';
import { ISnapshot } from '../../interfaces/ISnapshot';
import { combineLatest, Observable } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';

export function crearSnapshotIndicadores(
    capa$: Observable<string>, camas$: Observable<ISnapshot[]>,
    camasFiltradas$: Observable<ISnapshot[]>, unidad$: Observable<{ conceptId: string }>
): Observable<ISnapshot[]> {
    return capa$.pipe(switchMap(capa => capa === 'medica'
        ? combineLatest([camas$, unidad$]).pipe(
            map(([camas, unidad]) => unidad
                ? camas.filter(cama => cama.unidadOrganizativa?.conceptId === unidad.conceptId)
                : camas)
        )
        : camasFiltradas$));
}

export function filtrarCamasIndicadores(camas: ISnapshot[], esMedica: boolean, capacidades: ICapacidadOcupacion[] = []): ISnapshot[] {
    const unidadesConfiguradas = new Set(capacidades
        .filter(item => Number.isSafeInteger(item.capacidad) && item.capacidad > 0)
        .map(item => item.conceptId));
    return camas.filter(cama => !cama.sala && cama.estado !== 'inactiva' &&
        !(esMedica && cama.estado === 'bloqueada') &&
        (!esMedica || cama.esCensable || unidadesConfiguradas.has(cama.unidadOrganizativa?.conceptId)));
}

export function calcularTotalCapacidad(camas: ISnapshot[], capacidades: ICapacidadOcupacion[] = [], conceptId?: string): number {
    const configuradas = new Map((capacidades || [])
        .filter(item => Number.isSafeInteger(item.capacidad) && item.capacidad > 0)
        .map(item => [item.conceptId, item.capacidad]));

    if (conceptId) {
        return configuradas.get(conceptId) ?? camas.filter(cama => cama.unidadOrganizativa?.conceptId === conceptId).length;
    }

    // Las capacidades manuales no dependen de los filtros secundarios ni de que existan camas en la unidad.
    const manual = Array.from(configuradas.values()).reduce((total, capacidad) => total + capacidad, 0);
    return manual + camas.filter(cama => !configuradas.has(cama.unidadOrganizativa?.conceptId)).length;
}

export function calcularCamasDisponibles(camas: ISnapshot[], capacidades: ICapacidadOcupacion[] = [], conceptId?: string): number {
    const configuradas = capacidades || [];
    const unidades = conceptId ? [conceptId] : Array.from(new Set([
        ...camas.map(cama => cama.unidadOrganizativa?.conceptId),
        ...configuradas.map(item => item.conceptId)
    ]));

    return unidades.reduce((total, unidad) => {
        const camasUnidad = camas.filter(cama => cama.unidadOrganizativa?.conceptId === unidad);
        const capacidadUnidad = configuradas.filter(item => item.conceptId === unidad);
        const capacidad = calcularTotalCapacidad(camasUnidad, capacidadUnidad);
        const ocupadas = camasUnidad.filter(cama => cama.estado === 'ocupada').length;
        // La sobreocupación de una unidad no reduce la disponibilidad de otras.
        return total + Math.max(0, capacidad - ocupadas);
    }, 0);
}
