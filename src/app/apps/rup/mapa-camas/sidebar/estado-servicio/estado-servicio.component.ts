import { Component, OnInit, OnDestroy } from '@angular/core';
import { MapaCamasService } from '../../services/mapa-camas.service';
import { combineLatest, Observable, Subscription, from } from 'rxjs';
import { startWith, switchMap, filter, distinct, toArray } from 'rxjs/operators';
import { ISnapshot } from '../../interfaces/ISnapshot';
import { Plex } from '@andes/plex';
import moment from 'moment';
import { calcularCamasDisponibles, calcularTotalCapacidad, crearSnapshotIndicadores, filtrarCamasIndicadores } from './capacidad-ocupacion';

@Component({
    selector: 'app-estado-servicio',
    templateUrl: './estado-servicio.component.html',
    styleUrls: ['./estado-servicio.component.scss'],
})
export class EstadoServicioComponent implements OnInit, OnDestroy {
    fechaActual$: Observable<Date>;
    fecha$: Observable<Date>;
    total: number;
    disponibles: number;
    camasXEstado: any = {};

    private subs: Subscription[] = [];
    public editaFecha = false;
    public fecha: Date;
    public puedeGuardar;
    public esEstadistica = false;
    public esMedica = false;

    salas$: Observable<ISnapshot[]>;
    salasPaciente$: Observable<ISnapshot[]>;
    mostrarTodasCamas = false;

    constructor(
        public mapaCamasService: MapaCamasService,
        private plex: Plex
    ) { }
    filtro: any = {};
    ngOnInit() {
        const snapshotIndicadores$ = crearSnapshotIndicadores(
            this.mapaCamasService.capa2,
            this.mapaCamasService.snapshot$,
            this.mapaCamasService.snapshotFiltrado$,
            this.mapaCamasService.unidadOrganizativaSelected
        );
        this.subs.push(
            this.mapaCamasService.censableSelected.subscribe(censable => {
                this.filtro.censable = censable;
            }),
            this.mapaCamasService.capa2.subscribe(capa => {
                this.esEstadistica = ['estadistica', 'estadistica-v2'].includes(capa);
                this.esMedica = capa === 'medica';
            }),
            this.mapaCamasService.mostrarTodasCamas.subscribe(valor => {
                this.mostrarTodasCamas = valor;
            }),
            combineLatest([
                snapshotIndicadores$,
                this.mapaCamasService.maquinaDeEstado$,
                this.mapaCamasService.unidadOrganizativaSelected
            ]).subscribe(([camas, maquina, unidad]) => {
                const snapshot = filtrarCamasIndicadores(camas, this.esMedica, maquina?.capacidadOcupacion);
                this.total = this.esMedica
                    ? calcularTotalCapacidad(snapshot, maquina?.capacidadOcupacion, unidad?.conceptId)
                    : snapshot.length;
                this.camasXEstado = this.groupBy(snapshot, 'estado');
                this.disponibles = this.esMedica
                    ? calcularCamasDisponibles(snapshot, maquina?.capacidadOcupacion, unidad?.conceptId)
                    : (this.camasXEstado.disponible?.length ?? 0);
            })
        );

        this.fecha$ = this.mapaCamasService.fecha2;

        this.fechaActual$ = this.mapaCamasService.fechaActual$.pipe(
            startWith(moment().toDate())
        );

        this.salas$ = snapshotIndicadores$.pipe(
            switchMap((camas) =>
                from(camas).pipe(
                    filter(c => c.sala),
                    distinct(c => c.id),
                    toArray()
                )
            )
        );

        this.salasPaciente$ = snapshotIndicadores$.pipe(
            switchMap((camas) =>
                from(camas).pipe(
                    filter(c => c.sala && !!c.paciente),
                    toArray()
                )
            )
        );
    }

    ngOnDestroy() {
        this.subs.forEach(s => s.unsubscribe());
        setTimeout(() => {
            this.mapaCamasService.mostrarTodasCamas.next(false);
        });
    }

    filtrar() {
        this.mapaCamasService.esCensable.next(
            this.filtro?.censable?.id ?? (this.mostrarTodasCamas ? null : 1)
        );
    }

    toggleMostrarTodasCamas() {
        if (this.mostrarTodasCamas) {
            this.filtro.censable = null;
            this.mapaCamasService.censableSelected.next(null);
        }
        this.mapaCamasService.mostrarTodasCamas.next(this.mostrarTodasCamas);
        this.filtrar();
    }

    groupBy(xs: ISnapshot[], key: string) {
        return xs.reduce((rv, x) => {
            (rv[x[key]] = rv[x[key]] || []).push(x);
            return rv;
        }, {});
    }

    setFecha(fechaActual) {
        this.mapaCamasService.setFecha(fechaActual);
    }

    editarFecha() {
        this.fecha = moment().toDate();
        this.editaFecha = !this.editaFecha;
        this.puedeGuardar = true;
    }

    guardar() {
        this.mapaCamasService.setFecha(this.fecha);
        this.editaFecha = !this.editaFecha;
        this.puedeGuardar = false;
        this.plex.toast('success', 'Fecha editada exitosamente');
    }

    cancelar() {
        this.fecha = moment().toDate();
        this.editaFecha = !this.editaFecha;
    }

    onChange(fecha) {
        this.fecha = fecha;
    }
}
