import { Server } from '@andes/shared';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map } from 'rxjs/operators';
import { IMaquinaEstados } from '../interfaces/IMaquinaEstados';


@Injectable()
export class MaquinaEstadosHTTP {
    private url = '/modules/rup/internacion';

    constructor(
        private server: Server
    ) { }

    get(ambito: string, capa: string, organizacion: string): Observable<IMaquinaEstados[]> {
        return this.server.get(`${this.url}/estados`, {
            params: { organizacion, ambito, capa },
            showError: true
        });
    }

    getOne(ambito: string, capa: string, organizacion: string) {
        return this.get(ambito, capa, organizacion).pipe(
            map(maquinaEstados => {
                if (maquinaEstados && maquinaEstados.length > 0) {
                    return maquinaEstados[0];
                }
                throwError('NO HAY MAQUINA DE ESTADO');
            })
        );
    }

    getAll(organizacion: string, ambito: string) {
        return this.server.get(`${this.url}/estados`, {
            params: { organizacion, ambito },
            showError: true
        });
    }


    guardarCapacidad(id: string, conceptId: string, capacidad: number): Observable<IMaquinaEstados> {
        return this.server.put(`${this.url}/estados/${id}/capacidad-ocupacion/${conceptId}`, { capacidad });
    }

    eliminarCapacidad(id: string, conceptId: string): Observable<IMaquinaEstados> {
        return this.server.delete(`${this.url}/estados/${id}/capacidad-ocupacion/${conceptId}`);
    }

    save(data: any): Observable<IMaquinaEstados> {
        if (data.id) {
            return this.server.patch(`${this.url}/estados/${data.id}`, data);
        } else {
            return this.server.post(`${this.url}/estados/`, data);
        }
    }
}
