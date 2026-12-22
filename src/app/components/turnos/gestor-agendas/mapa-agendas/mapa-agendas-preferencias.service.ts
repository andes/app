import { Injectable } from '@angular/core';
import { DiaInicioSemana, MAPA_AGENDAS_PRIMER_DIA_SEMANA } from './mapa-agendas.constants';

@Injectable({ providedIn: 'root' })
export class MapaAgendasPreferenciasService {
    /** Hoy: constante de código. Mañana: preferencia de usuario/organización. */
    get primerDiaSemana(): DiaInicioSemana {
        return MAPA_AGENDAS_PRIMER_DIA_SEMANA;
    }
}
