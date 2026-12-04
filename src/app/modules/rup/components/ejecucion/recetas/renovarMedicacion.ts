import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { forkJoin } from 'rxjs';
import { RecetaService } from 'src/app/services/receta.service';

@Component({
    selector: 'renovar-medicacion',
    templateUrl: 'renovarMedicacion.html',
})

export class RenovarMedicacionComponent {
    constructor(
        public plex: Plex,
        private recetasService: RecetaService,
        private auth: Auth,
    ) { }

    @Input() seleccionRecetas: any[];
    @Input() profesional: any;

    @Output() reseted: EventEmitter<any> = new EventEmitter<any>();
    @Output() cerrar: EventEmitter<any> = new EventEmitter<any>();

    public renovarMedicacion() {
        const organizacion = { id: this.auth.organizacion.id, nombre: this.auth.organizacion.nombre };
        const recetasValidas = (this.seleccionRecetas || []).filter(receta => receta !== null);
        const medicamentosIds = recetasValidas
            .filter(receta => !(receta.insumo || receta.esInsumo))
            .map(receta => receta.id);
        const insumosIds = recetasValidas
            .filter(receta => !!(receta.insumo || receta.esInsumo))
            .map(receta => receta.id);

        const requests = [];
        if (medicamentosIds.length > 0) {
            requests.push(this.recetasService.renovar(medicamentosIds, this.profesional, organizacion, false));
        }
        if (insumosIds.length > 0) {
            requests.push(this.recetasService.renovar(insumosIds, this.profesional, organizacion, true));
        }

        if (!requests.length) {
            return;
        }

        forkJoin(requests).subscribe({
            next: () => {
                this.reseted.emit();
                this.cerrar.emit();
                this.plex.toast('success', 'Medicaciones renovadas correctamente');
            },
            error: () => {
                this.plex.toast('danger', 'Error al renovar las medicaciones');
            }
        });
    }
}
