import { Auth } from '@andes/auth';
import { MAPA_AGENDA_COLOR_PERMISO_GLOBAL } from '../../interfaces/IMapaAgendaColor';

export function puedeEscribirMapaAgendaColores(auth: Auth): boolean {
    return auth.check(MAPA_AGENDA_COLOR_PERMISO_GLOBAL);
}
