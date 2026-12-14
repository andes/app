import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { map } from 'rxjs/operators';
import { aporteOxigeno, monitorFisiologico, monitorTelemetrico, respirador } from '../../../constantes-internacion';
import { MapaCamasService } from '../../../services/mapa-camas.service';

@Component({
    selector: 'tr[app-item-cama]',
    templateUrl: './item-cama.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})

export class ItemCamaComponent implements OnChanges {
    @Input() cama: any;
    @Input() estadoCama: any;

    columns$ = this.mapaCamasService.columnsMapa.pipe(
        map((columns) => {
            return columns;
        })
    );
    public equipos = {
        aporteOxigeno: false,
        respirador: false,
        monitorParamedico: false,
        usaRespirador: false
    };

    get sectorCama() {
        return this.cama.sectores[this.cama.sectores.length - 1].nombre;
    }

    constructor(
        private mapaCamasService: MapaCamasService
    ) {
    }

    ngOnChanges() {
        this.equipos = {
            aporteOxigeno: false,
            respirador: false,
            monitorParamedico: false,
            usaRespirador: false
        };
        if (this.cama.equipamiento) {
            this.cama.equipamiento.map(equip => {
                if (equip.conceptId === aporteOxigeno.conceptId) {
                    this.equipos.aporteOxigeno = true;
                }

                if (equip.conceptId === respirador.conceptId) {
                    this.equipos.respirador = true;
                }

                if ((equip.conceptId === monitorTelemetrico.conceptId) || (equip.conceptId === monitorFisiologico.conceptId)) {
                    this.equipos.monitorParamedico = true;
                }
            });
        }
        if (this.cama.registros?.length) {
            const respirador: any[] = this.cama.registros.filter(r => r.tipo === 'respirador');
            if (respirador.length > 0) {
                this.equipos.usaRespirador = respirador.some(r => !r.fechaHasta);
            }
        }
    }

}
