import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';

export interface TurnoConAgenda {
    turno: ITurno;
    agenda: IAgenda;
}

/** Busca un turno por id en el cache de agendas del mapa. */
export function buscarTurnoEnAgendasMapa(
    agendas: IAgenda[] | null | undefined,
    turnoId: string
): TurnoConAgenda | null {
    if (!agendas?.length || !turnoId) {
        return null;
    }
    const idBuscado = String(turnoId);
    for (const agenda of agendas) {
        if (!agenda?.bloques) {
            continue;
        }
        for (const bloque of agenda.bloques) {
            for (const turno of bloque.turnos || []) {
                const id = turno?.id || turno?._id;
                if (id && String(id) === idBuscado) {
                    return { turno, agenda };
                }
            }
        }
        for (const sobreturno of agenda.sobreturnos || []) {
            const id = sobreturno?.id || sobreturno?._id;
            if (id && String(id) === idBuscado) {
                return { turno: sobreturno, agenda };
            }
        }
    }
    return null;
}
