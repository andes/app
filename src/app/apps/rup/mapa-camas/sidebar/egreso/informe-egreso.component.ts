import { Component, OnInit } from '@angular/core';
import { IPrestacion } from '../../../../../modules/rup/interfaces/prestacion.interface';
import { Observable } from 'rxjs';
import { MapaCamasService } from '../../services/mapa-camas.service';
import { notNull } from '@andes/shared';
import { map } from 'rxjs/operators';
import { IInformeEstadistica } from 'src/app/modules/rup/interfaces/informe-estadistica.interface';
@Component({
    selector: 'app-informe-egreso',
    templateUrl: './informe-egreso.component.html',
})

export class InformeEgresoComponent implements OnInit {
    prestacion$: Observable<IPrestacion>;
    informe$: Observable<IInformeEstadistica>;
    registro$: Observable<any>;
    informeEgreso$: Observable<any>;
    // VARIABLES
    public prestacionValidada = false;
    public capa: string;

    constructor(
        public mapaCamasService: MapaCamasService
    ) { }

    ngOnInit() {
        this.capa = this.mapaCamasService.capa;

        if (this.capa === 'estadistica') {
            // Esquema nuevo
            this.informe$ = this.mapaCamasService.informeEstadistica$;

            this.registro$ = this.informe$.pipe(
                notNull(),
                map(informe => informe)
            );

            this.informeEgreso$ = this.informe$.pipe(
                notNull(),
                map(informe => informe.informeEgreso)
            );
        } else {
            // Formato base (medica, enfermeria, estadistica-v2)
            this.prestacion$ = this.mapaCamasService.prestacion$;

            this.registro$ = this.prestacion$.pipe(
                notNull(),
                map(prestacion => prestacion.ejecucion.registros[1])
            );

            this.informeEgreso$ = this.registro$.pipe(
                notNull(),
                map(registro => registro.valor.InformeEgreso)
            );
        }
    }
}
