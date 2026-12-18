import { Component, Input, OnChanges } from '@angular/core';
import { IPaciente } from '../../../../core/mpi/interfaces/IPaciente';
import { PacientesVacunasService } from '../../../../services/pacientes-vacunas.service';

@Component({
    selector: 'app-aplicaciones-paciente',
    templateUrl: './aplicaciones-paciente.component.html'
})
export class AplicacionesPacienteComponent implements OnChanges {
    @Input() paciente: IPaciente;
    public aplicaciones = [];
    public vacunas = [];
    public vacunaSeleccionada = 'todas';
    public aplicacionesFiltradas = [];

    constructor(
        private pacientesVacunasService: PacientesVacunasService
    ) { }

    ngOnChanges() {
        this.pacientesVacunasService.search({ paciente: this.paciente.id }).subscribe((vacunas: any) => {
            this.aplicaciones = vacunas?.length ? vacunas[0].aplicaciones : null;
            const nombresVacunas = [...new Set((this.aplicaciones || []).map((item: any) => item.vacuna.nombre))];
            this.vacunas = [
                { id: 'todas', nombre: 'Todas las vacunas' },
                ...nombresVacunas.map((nombre: string) => ({ id: nombre, nombre }))
            ];
            this.vacunaSeleccionada = 'todas';
            this.filtrarAplicaciones();
        });
    }

    filtrarAplicaciones() {
        const valorSeleccionado = typeof this.vacunaSeleccionada === 'object' && this.vacunaSeleccionada !== null
            ? (this.vacunaSeleccionada as any).id
            : this.vacunaSeleccionada;

        if (!valorSeleccionado || valorSeleccionado === 'todas') {
            this.aplicacionesFiltradas = this.aplicaciones || [];
            return;
        }

        this.aplicacionesFiltradas = (this.aplicaciones || []).filter(
            (item: any) => item?.vacuna?.nombre === valorSeleccionado
        );
    }
}
