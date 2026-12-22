import { Auth } from '@andes/auth';
import { Cache, cacheStorage, ResourceBaseHttp, Server } from '@andes/shared';
import { Injectable } from '@angular/core';
import { ITipoPrestacion } from '../interfaces/ITipoPrestacion';
import { switchMap, map } from 'rxjs/operators';
import { Observable, of } from 'rxjs';

@Injectable()
export class ConceptosTurneablesService extends ResourceBaseHttp<ITipoPrestacion> {
    protected url = '/core/tm/conceptos-turneables';
    public static Laboratorio_CDA_ID = '4241000179101';
    public static Laboratorio_SISA_CDA_ID = '3031000246109';
    public static Vacunas_CDA_ID = '33879002';
    public static VacunacionCovid_ID = '1821000246103';
    public static Guardia_CDA_ID = '50849002';

    constructor(protected server: Server, protected auth: Auth) {
        super(server);
    }

    getByPermisos(permisos?: string, ambito?: string) {
        permisos = permisos || null;
        ambito = ambito || null;
        return this.search({ permisos, ambito }).pipe(
            switchMap((conceptosPermisos: any) => {
                conceptosPermisos = conceptosPermisos.map(c => c.conceptId);
                return this.getAll().pipe(
                    map(conceptos => conceptos.filter((c: any) => conceptosPermisos.includes(c.conceptId)))
                );
            }),
            cacheStorage({
                key: 'conceptos-turneables-' + permisos + ambito,
                until: this.auth.session(true)
            })
        );
    }

    @Cache({ key: false })
    getAll() {
        return this.search({});
    }

    /**
     * Indica si el tipo de prestación permite elegir el ámbito de origen.
     * Se consulta por conceptId porque el tipoPrestacion que viaja en agendas y turnos es una copia
     * que no trae la configuración.
     */
    permiteElegirAmbito(conceptId: string): Observable<boolean> {
        if (!conceptId) {
            return of(false);
        }
        return this.getAll().pipe(
            map((conceptos: ITipoPrestacion[]) => !!conceptos.find(c => c.conceptId === conceptId)?.permiteElegirAmbito)
        );
    }

}
