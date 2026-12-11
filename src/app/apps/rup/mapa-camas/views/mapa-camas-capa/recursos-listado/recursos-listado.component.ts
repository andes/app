import { Component, OnInit, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';
import { MapaCamasService } from '../../../services/mapa-camas.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ISnapshot } from '../../../interfaces/ISnapshot';
@Component({
    selector: 'app-recursos-listado',
    templateUrl: './recursos-listado.component.html',
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class RecursosListadoComponent implements OnInit {

    sectore$: Observable<any[]>;
    selectedCama$: Observable<ISnapshot>;
    @Output() accionRecurso = new EventEmitter<any>();
    sectorActivo;
    constructor(
        public mapaCamasService: MapaCamasService
    ) {

    }
    ngOnInit() {
        this.selectedCama$ = this.mapaCamasService.selectedCama.pipe(
            map((cama) => {
                return cama;
            })
        );
        this.sectore$ = this.mapaCamasService.snapshotOrdenado$.pipe(
            map(snapshots => {
                const arreglo = [];
                snapshots = snapshots.filter(snap => snap.estado !== 'inactiva');
                snapshots.map(c => {
                    if (!(arreglo.find(d => d.sectorName === c.sectorName))) {
                        arreglo.push(c);
                    }
                });
                return arreglo.map(sector => {
                    const nombre = sector.sectorName.split(',').reverse()[0];
                    const aux = sector.sectorName.split(',').reverse();
                    const subtitulo = aux.slice(1, aux.length).join(', ');

                    return {
                        nombre: nombre,
                        subtitulo: subtitulo,
                        camasSector: snapshots.filter(c => c.sectorName === sector.sectorName)
                    };
                });

            })
        );
    }

    diasEstada(cama) {
        return this.mapaCamasService.calcularDiasEstada(cama.fechaIngreso);
    }

    verDetalle(cama: ISnapshot, selectedCama: ISnapshot) {
        const data = {
            verDetalle: true,
            cama: cama,
            selectedCama: selectedCama
        };
        this.accionRecurso.emit(data);

    }

    isActive(sector: any) {
        return this.sectorActivo && this.sectorActivo.nombre === sector.nombre && this.sectorActivo.subtitulo === sector.subtitulo;
    }

    toggleSector(sector: any) {
        this.sectorActivo = sector;
    }
}
