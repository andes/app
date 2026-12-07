import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MapaAgendasPreferenciasService } from './mapa-agendas-preferencias.service';
import { MapaAgendasService } from './mapa-agendas.service';
import { encabezadosSemana } from './semana-calendario.util';


@Component({
    selector: 'mapa-agenda-mes',
    templateUrl: 'mapa-agenda-mes.component.html',
    styleUrls: ['mapa-agendas.scss']
})
export class MapaAgendasMesComponent implements OnDestroy {

    public headers: string[] = [];
    public _fecha;
    public dia;
    public calendario;
    public accion = null;
    @Output() semanaDetalle = new EventEmitter<any>();
    @Output() agendasDetalles = new EventEmitter<any>();
    @Input()
    set fecha(value: any) {
        this._fecha = value;
    }

    private destroyed$ = new Subject<void>();

    constructor(
        private mapaAgendasService: MapaAgendasService,
        private preferencias: MapaAgendasPreferenciasService,
    ) {
        this.headers = encabezadosSemana(this.preferencias.primerDiaSemana);
        this.mapaAgendasService.calendario$
            .pipe(takeUntil(this.destroyed$))
            .subscribe(date => this.calendario = date);
    }

    ngOnDestroy() {
        this.destroyed$.next();
        this.destroyed$.complete();
    }

    detalleDia(dia) {
        if (dia.prestaciones?.length > 0) {
            this.agendasDetalles.emit(dia);
        }

    }

    close() {
        this.accion = null;
    }
    week(semana) {

        this.semanaDetalle.emit(semana);
    }

}
