import { arrayToSet } from '@andes/shared';
import { Component, OnInit, Input } from '@angular/core';
import { Observable, combineLatest } from 'rxjs';
import { filter, map, tap } from 'rxjs/operators';
import { MapaCamasService } from '../../../services/mapa-camas.service';

@Component({
    selector: 'app-filtros-camas',
    templateUrl: './filtros-camas.component.html',
    styleUrls: ['filtros-camas.scss']
})
export class FiltrosCamasComponent implements OnInit {

    @Input() filtroCompleto = true;

    public unidadOrganizativaList$: Observable<any[]>;
    public sectorList$: Observable<any[]>;
    public tipoCamaList$: Observable<any[]>;
    public equipamientoList$: Observable<any[]>;
    public estadoList$: Observable<any[]>;
    public paciente = '';
    public collapse = true;
    mostrarTodasCamas = false;
    filtro: any = {};
    private _externalUpdate = false;
    censables = [
        { id: 0, nombre: 'No censable' },
        { id: 1, nombre: 'Censable' }
    ];

    constructor(
        public mapaCamasService: MapaCamasService
    ) { }

    ngOnInit() {
        if (this.mapaCamasService.capa === 'medica') {
            this.mapaCamasService.tipoCamaSelected.next(null);
            this.mapaCamasService.equipamientoSelected.next(null);
        }
        this.unidadOrganizativaList$ = this.mapaCamasService.snapshotFiltrado$.pipe(
            map((camas) => arrayToSet(camas, 'conceptId', (item) => item.unidadOrganizativa))
        );

        this.sectorList$ = this.mapaCamasService.snapshotFiltrado$.pipe(
            map(cama => this.arraySectores(cama))
        );

        this.tipoCamaList$ = this.mapaCamasService.snapshotFiltrado$.pipe(
            map((camas) => arrayToSet(camas.filter(snap => !snap.sala), 'conceptId', (item) => item.tipoCama))
        );

        this.equipamientoList$ = this.mapaCamasService.snapshotFiltrado$.pipe(
            map((camas) => arrayToSet(camas.filter(snap => !snap.sala), 'conceptId', ((item) => item.equipamiento ? item.equipamiento : []))),
        );

        this.estadoList$ = this.mapaCamasService.snapshotFiltrado$.pipe(
            map((camas) => arrayToSet(camas, 'estado', (item) => item)),
            map(estados => estados.map(e => ({ estado: e.estado })))
        );

        this.mapaCamasService.censableSelected.subscribe(censable => {
            this._externalUpdate = true;
            this.filtro.censable = censable;
            setTimeout(() => {
                this._externalUpdate = false;
            });
        });

        this.mapaCamasService.mostrarTodasCamas.subscribe(valor => {
            this.mostrarTodasCamas = valor;
        });

        this.checkSeleccion();
    }

    checkSeleccion() {
        const filtros = [this.mapaCamasService.tipoCamaSelected, this.mapaCamasService.esCensable, this.mapaCamasService.equipamientoSelected];

        combineLatest(filtros).pipe(
            filter(values => values.some(value => value !== null)),
        ).subscribe(() => {
            setTimeout(() => this.collapse = false);
        });
    }

    colapsar() {
        this.collapse = !this.collapse;
    }

    onCensableChange() {
        if (this._externalUpdate) {
            return;
        }
        this.mapaCamasService.censableSelected.next(this.filtro.censable);
        let mostrarNoCensables = false;

        if (this.filtro.censable?.id === 0) {
            mostrarNoCensables = true;
        }
        this.mapaCamasService.mostrarTodasCamas.next(mostrarNoCensables);
        this.filtrar();
    }
    filtrar() {
        if (this.mapaCamasService.capa === 'medica') {
            // Los filtros ocultos no deben restaurarse desde el formulario guardado.
            this.filtro.tipoCama = null;
            this.filtro.censable = null;
            this.filtro.equipamiento = null;
        }
        this.mapaCamasService.unidadOrganizativaSelected.next(this.filtro.unidadOrganizativa);
        this.mapaCamasService.sectorSelected.next(this.filtro.sector);
        this.mapaCamasService.tipoCamaSelected.next(this.filtro.tipoCama);
        this.mapaCamasService.pacienteText.next(this.filtro.paciente);
        this.mapaCamasService.equipamientoSelected.next(this.filtro.equipamiento);
        this.mapaCamasService.estadoSelected.next(this.filtro.estado);
        this.mapaCamasService.esCensable.next(
            this.filtro.censable?.id ?? (this.mostrarTodasCamas ? null : 1)
        );
    }

    // Devuelve un array de jerarquía de sectores sin repetidos
    arraySectores(camas) {
        const listado = [];
        camas.forEach(elem => {
            const jerarquia = elem.jerarquiaSectores || [];
            const sectores = elem.sectores || [];
            for (let i = 0; i < jerarquia.length; i++) {
                const sector = sectores[i];
                if (!sector) {
                    continue;
                }
                const sect = { _id: sector._id, nombre: jerarquia[i] };
                const index = listado.findIndex(ind => ind._id === sector._id);
                if (index < 0) {
                    listado.push(sect);
                }
            }
        });
        return listado;
    }
}
