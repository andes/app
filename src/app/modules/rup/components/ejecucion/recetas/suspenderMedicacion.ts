import { Plex } from '@andes/plex';
import { Component, EventEmitter, Input, Output, ChangeDetectorRef, AfterViewChecked, ViewChild, OnInit } from '@angular/core';
import { RecetaService } from 'src/app/services/receta.service';

@Component({
    selector: 'suspender-medicacion',
    templateUrl: 'suspenderMedicacion.html',
    styleUrls: ['suspenderMedicacion.scss']
})

export class SuspenderMedicacionComponent implements AfterViewChecked, OnInit {
    constructor(
        public plex: Plex,
        private recetasService: RecetaService,
        private cdr: ChangeDetectorRef
    ) { }

    @Input() seleccionRecetas: any[];
    @Input() motivosSuspension: any[];
    @Input() profesional: any;

    @Output() reseted: EventEmitter<any> = new EventEmitter<any>();

    public motivoSelector: any;
    public observacion: string;

    @ViewChild('modal', { static: true }) modal: any;

    ngOnInit() {
        if (this.modal) {
            setTimeout(() => this.modal.show());
        }
    }

    get groupedMedicamentos() {
        if (!this.seleccionRecetas || !Array.isArray(this.seleccionRecetas)) {
            return [];
        }
        const validRecetas = this.seleccionRecetas.filter(receta => receta && receta.medicamento && (receta.medicamento.nombre || receta.medicamento.concepto));
        const grouped = validRecetas.reduce((acc, receta) => {
            const term = receta.medicamento.nombre || receta.medicamento.concepto?.term;
            if (!acc[term]) {
                acc[term] = {
                    term: term,
                    count: 0,
                    profesional: receta.profesional
                };
            }
            acc[term].count++;
            return acc;
        }, {});
        return Object.values(grouped);
    }

    public suspenderMedicacion() {
        if (!this.seleccionRecetas || !Array.isArray(this.seleccionRecetas) || this.seleccionRecetas.length === 0) {
            this.plex.toast('warning', 'No hay recetas seleccionadas para suspender');
            return;
        }

        const count = this.seleccionRecetas.length;
        const medicamento = this.seleccionRecetas[0]?.medicamento?.nombre || this.seleccionRecetas[0]?.medicamento?.concepto?.term || 'medicamento';
        const msg = count === 1
            ? `¿Está seguro que desea suspender <br><b>"${medicamento}"</b>?`
            : `¿Está seguro que desea suspender las <b>${count} medicaciones seleccionadas</b>?`;
        this.plex.confirm(msg, 'Atención').then(confirmacion => {
            const recetasASuspender = this.filtrarRecetasUnicas(this.seleccionRecetas);
            if (confirmacion && recetasASuspender.length > 0) {
                let completadas = 0;
                let errores = 0;
                const total = recetasASuspender.length;

                recetasASuspender.forEach(receta => {
                    const esInsumo = !!receta.insumo || receta.esInsumo;
                    this.recetasService.suspenderReceta(receta.id, this.profesional, this.motivoSelector?.nombre || 'Sin motivo', this.observacion, esInsumo).subscribe({
                        next: () => {
                            completadas++;
                            if (completadas + errores === total) {
                                this.reseted.emit();
                                if (this.modal) {
                                    this.modal.close();
                                }
                                if (errores === 0) {
                                    this.plex.toast('success', 'Medicaciones suspendidas correctamente');
                                } else {
                                    this.plex.toast('warning', `${completadas} medicaciones suspendidas, ${errores} fallaron`);
                                }
                            }
                        },
                        error: () => {
                            errores++;
                            if (completadas + errores === total) {
                                if (completadas > 0) {
                                    this.plex.toast('warning', `${completadas} medicaciones suspendidas, ${errores} fallaron`);
                                } else {
                                    this.plex.toast('danger', 'Error al suspender las medicaciones');
                                }
                            }
                        }
                    });
                });
            }
        });
    }

    filtrarRecetasUnicas(recetas: any[]): any[] {
        const seen = new Set();
        return recetas.filter(receta => {
            const conceptId = receta.medicamento?.concepto?.conceptId || receta.medicamento?.nombre || receta.insumo?.id || receta.insumo?.concepto?.conceptId;
            const key = `${receta.idRegistro}-${conceptId}`;
            if (seen.has(key)) { return false; }
            seen.add(key);
            return true;
        });
    }

    cancelar() {
        if (this.modal) {
            this.modal.close();
        }
        this.reseted.emit();
    }

    ngAfterViewChecked() {
        if (this.cdr) {
            this.cdr.detectChanges();
        }
    }
}
