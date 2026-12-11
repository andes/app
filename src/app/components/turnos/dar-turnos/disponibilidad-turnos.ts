import moment from 'moment';
import { IAgenda } from '../../../interfaces/turnos/IAgenda';
import { IBloque } from '../../../interfaces/turnos/IBloque';

export type ModoDacion = 'top' | 'citas' | 'otro';
export type TipoCupo = 'delDia' | 'programado' | 'gestion' | 'profesional';

export interface ContextoDisponibilidad {
    modo: ModoDacion;
    autocitado: boolean;
    condicionLlave: boolean;
    tipoPrestacion?: { conceptId: string };
    profesional?: { id: string };
    permisos?: string[];
}

export interface BloqueDisponible {
    bloque: IBloque;
    tipoTurno: TipoCupo;
    cantidad: number;
}

export function esAgendaDeHoy(agenda: IAgenda, ahora: Date): boolean {
    return moment(agenda.horaInicio).isSame(ahora, 'day');
}

export function tipoParaBloque(agenda: IAgenda, bloque: IBloque, contexto: ContextoDisponibilidad, ahora: Date): TipoCupo | null {
    const hoy = esAgendaDeHoy(agenda, ahora);
    const accesoDirecto = bloque.accesoDirectoDelDia > 0 || bloque.accesoDirectoProgramado > 0;

    if (contexto.modo === 'top') {
        // Los bloques mixtos de hoy ya no tienen reservas utilizables desde TOP.
        if (hoy && accesoDirecto) {
            return null;
        }
        return contexto.autocitado ? 'profesional' : 'gestion';
    }

    // La llave usa reservas; hoy un bloque mixto se atiende por acceso directo.
    if (contexto.condicionLlave && bloque.restantesGestion > 0 && (!hoy || !accesoDirecto)) {
        return 'gestion';
    }
    return hoy ? 'delDia' : 'programado';
}

export function cantidadPorTipo(bloque: IBloque, tipo: TipoCupo): number {
    switch (tipo) {
        case 'delDia': return bloque.restantesDelDia + bloque.restantesProgramados;
        case 'programado': return bloque.restantesProgramados;
        case 'gestion': return bloque.restantesGestion;
        case 'profesional': return bloque.restantesProfesional;
    }
}

export function bloquesDisponibles(agenda: IAgenda, contexto: ContextoDisponibilidad, ahora: Date): BloqueDisponible[] {
    if (agenda.dinamica || (agenda.estado !== 'disponible' && agenda.estado !== 'publicada')) {
        return [];
    }
    if (contexto.profesional && !agenda.profesionales.some(p => String(p.id) === String(contexto.profesional.id))) {
        return [];
    }

    return agenda.bloques.reduce((resultado: BloqueDisponible[], bloque) => {
        const prestaciones = bloque.tipoPrestaciones.filter(p =>
            (!contexto.tipoPrestacion || p.conceptId === contexto.tipoPrestacion.conceptId) &&
            (!contexto.permisos || contexto.permisos[0] === '*' || contexto.permisos.includes(p.id))
        );
        if (!prestaciones.length) {
            return resultado;
        }

        const tipoTurno = tipoParaBloque(agenda, bloque, contexto, ahora);
        if (!tipoTurno || ((tipoTurno === 'delDia' || tipoTurno === 'programado') && agenda.estado !== 'publicada')) {
            return resultado;
        }

        // Un cupo solo es ofertable si también existe un horario futuro libre.
        const cupos = cantidadPorTipo(bloque, tipoTurno);
        const horarios = bloque.turnos.filter(t => t.estado === 'disponible' && new Date(t.horaInicio).getTime() >= ahora.getTime()).length;
        if (cupos > 0 && horarios > 0) {
            resultado.push({ bloque, tipoTurno, cantidad: Math.min(cupos, horarios) });
        }
        return resultado;
    }, []);
}
