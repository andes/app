import { ISnomedConcept } from '../modules/rup/interfaces/snomed-concept.interface';

export interface IMapaAgendaColor {
    id?: string;
    _id?: string;
    concepto?: ISnomedConcept;
    color: string;
    activo?: boolean;
}

export function getMapaAgendaColorId(doc: Pick<IMapaAgendaColor, 'id' | '_id'> | null | undefined): string | undefined {
    if (!doc) {
        return undefined;
    }
    const raw = doc.id ?? doc._id;
    return raw != null ? String(raw) : undefined;
}

export const MAPA_AGENDA_COLOR_PERMISO_GLOBAL = 'tm:mapa-agenda-colores:global:write';
