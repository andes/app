import { Server } from '@andes/shared';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable } from 'rxjs';
import { IPrestacionRegistro } from '../interfaces/prestacion.registro.interface';

// Por el momento lo dejo en any.
// Este alias me permite en el futuro cambiar el tipo en todos lados
type Registro = any;
interface ElementoHUDS {
    tipo: string;
    data: Registro;
}

@Injectable()
export class HUDSService {

    private _registrosHUDS: ElementoHUDS[] = [];
    private _obsRegistros = new BehaviorSubject<ElementoHUDS[]>([]);
    public registrosHUDS = this._obsRegistros.asObservable();
    private _obsActiveTab = new BehaviorSubject<number>(-1);
    public activeTab$ = this._obsActiveTab.asObservable();
    public activeTab = -1;
    private hudsUrl = '/modules/huds/accesos';
    private hudsSituaciones = '/modules/huds';

    constructor(
        private server: Server,
        private router: Router
    ) { }

    /**
     * Controladores globales de las tabs de la huds
     */
    private setActiveTab(index: number) {
        this.activeTab = index;
        this._obsActiveTab.next(index);
    }

    private push(elemento: ElementoHUDS) {
        this._registrosHUDS = [...this._registrosHUDS, elemento];
        this._obsRegistros.next([...this._registrosHUDS]);
        this.setActiveTab(this._registrosHUDS.length);
    }

    public remove(index) {
        this._registrosHUDS.splice(index, 1);
        this._obsRegistros.next([...this._registrosHUDS]);

    }

    /**
     * Abre un elemento en un tab. Si ya está abierto, activa ese tab en lugar de cerrarlo.
     * @param registro Elemento seleccionado en hudsBusqueda.
     * @param tipo 'cda' 'rup' 'concepto'.
     */
    public open(registro: Registro, tipo: string) {
        const index = this.index(registro, tipo);
        if (index === -1) {
            this.push({ tipo: tipo, data: { ...registro } });
        } else {
            this.setActiveTab(index + 1);
        }
    }

    /**
     * Agrega o quita un elemento a las tabs
     * @param registro Elemento seleccionado en hudsBusqueda.
     * @param tipo 'cda' 'rup' 'concepto'.
     */
    public toogle(registro: Registro, tipo: string) {
        const index = this.index(registro, tipo);

        if (index === -1) {
            const elemento: ElementoHUDS = {
                tipo: tipo,
                data: { ...registro }
            };
            this.push(elemento);
        } else {
            this.remove(index);
        }
    }

    public clear() {
        this._registrosHUDS = [];
        this._obsRegistros.next([]);
        this.setActiveTab(-1);
    }

    index(registro: Registro, tipo: string) {
        if (!this._registrosHUDS.length) {
            return -1;
        }
        for (let i = 0; i < this._registrosHUDS.length; i++) {
            const _registro = this._registrosHUDS[i].data;

            if (this._registrosHUDS[i].tipo === tipo) {
                switch (tipo) {
                    case 'concepto':
                        if (registro.idRegistro === _registro.idRegistro) {
                            return i;
                        }
                        break;
                    case 'rup-group':
                        if (registro[0].id === _registro[0].id) {
                            return i;
                        }
                        break;
                    case 'rup':
                    case 'cda':
                    case 'dominio':
                    case 'solicitudes':
                        if (registro.id === _registro.id || registro.data?.id === _registro.id) { return i; }
                        break;
                    case 'ficha-epidemiologica':
                        if (registro.id === _registro.id || registro.data?.id === _registro.id) {
                            return i;
                        }
                        break;
                    case 'recc':
                        if (registro._id === _registro._id) {
                            return i;
                        }
                        break;
                    case 'internacion':
                        if (registro.id === _registro.id && registro.index === _registro.index) {
                            return i;
                        }
                        break;

                    case 'laboratorio':
                        if ((registro.idProtocolo && registro.idProtocolo === _registro.idProtocolo) ||
                            (!registro.idProtocolo && registro.data?.id === _registro.data?.id)) {
                            return i;
                        }
                        break;

                    case 'receta':
                        if (registro.conceptId === _registro.conceptId) { return i; }
                        break;
                }
            }
        }
        return -1;
    }

    isOpen(registro: Registro, tipo: string) {
        return this.index(registro, tipo) >= 0;
    }

    someOpen(registro: Registro, index?: number) {
        return this._registrosHUDS.some(item => registro?.id === item.data.id && index === item.data.index);
    }

    /**
    * Genera un token para el acceso a la HUDS de un paciente
    */
    generateHudsToken(paramsToken) {
        return this.server.post(this.hudsUrl + '/token', {
            ...paramsToken,
            modulo: paramsToken.modulo || this.getModuloActual()
        });
    }

    private getModuloActual(): string {
        const url = this.router.url.split('?')[0];

        if (url.startsWith('/mapa-camas') || url.startsWith('/internacion')) {
            return 'Internación';
        }
        if (url.startsWith('/apps/mpi')) {
            return 'MPI';
        }
        if (url.startsWith('/buscador')) {
            return 'Turnos y prestaciones';
        }
        if (url.startsWith('/solicitudes')) {
            return 'Solicitudes';
        }
        if (url.startsWith('/citas')) {
            return 'CITAS';
        }
        if (url.startsWith('/rup')) {
            return 'RUP';
        }
        if (url.startsWith('/huds')) {
            return 'HUDS';
        }
        if (url.startsWith('/epidemiologia')) {
            return 'Epidemiología';
        }
        if (url.startsWith('/visualizacion-informacion')) {
            return 'Visualización de información';
        }

        return 'ANDES';
    }

    getTiempoRestante(params: any): Observable<any> {
        return this.server.get(this.hudsUrl + '/timeLeft', params);
    }

    getAccesos(params: any): Observable<any> {
        return this.server.get(this.hudsUrl, { params: params });
    }

    getHudsToken() {
        return window.sessionStorage.getItem('huds-token');
    }

    getSituacionesActivas(id: String): Observable<any> {
        return this.server.get(`${this.hudsSituaciones}/${id}/situacionesActivas`);
    }

    getAntecedentesFamiliares(id: String): Observable<any> {
        return this.server.get(`${this.hudsSituaciones}/${id}/antecedentesFamiliares`);
    }

    getAntecedentesPersonales(id: String): Observable<any> {
        return this.server.get(`${this.hudsSituaciones}/${id}/antecedentesPersonales`);
    }

    armarRelaciones(registros: IPrestacionRegistro[]) {
        const registrosDeep: any = {};
        let relacionesOrdenadas = [];
        const roots = registros.filter(x => x.relacionadoCon.length === 0);

        const traverse = (_registros, registro, deep) => {
            let orden = [];
            const hijos = _registros.filter(item => item.relacionadoCon[0] && (item.relacionadoCon[0].id === registro.id || item.relacionadoCon[0].conceptId === registro.concepto.conceptId));
            registrosDeep[registro.id] = deep;
            hijos.forEach((hijo) => {
                orden = [...orden, hijo, ...traverse(_registros, hijo, deep + 1)];
            });
            return orden;
        };

        roots.forEach((root) => {
            registrosDeep[root.id] = 0;
            relacionesOrdenadas = [...relacionesOrdenadas, root, ...traverse(registros, root, 1)];
        });


        return { relacionesOrdenadas, registrosDeep };
    }
}
