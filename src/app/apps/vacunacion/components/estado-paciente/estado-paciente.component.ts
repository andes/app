import { Auth } from '@andes/auth';
import { Component, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { IPaciente } from '../../../../core/mpi/interfaces/IPaciente';
import { PacienteBusquedaComponent } from '../../../../modules/mpi/components/paciente-busqueda.component';

@Component({
    selector: 'app-estado-paciente',
    templateUrl: './estado-paciente.component.html',
    styleUrls: ['./estado-paciente.component.scss']
})
export class EstadoPacienteComponent implements OnInit {
    @ViewChild(PacienteBusquedaComponent) pacienteBusqueda: PacienteBusquedaComponent;
    public paciente: IPaciente = null;
    public showLabel = true;
    public datosPersonalesAbiertos = false;
    public pacienteFields = ['sexo', 'fechaNacimiento', 'edad', 'direccion', 'telefono'];

    constructor(
        private auth: Auth,
        private router: Router
    ) { }

    ngOnInit(): void {
        if (!this.auth.check('vacunacion:verificar-estado')) {
            this.router.navigate(['./inicio']);
        }
    }

    onSearchStart() {
        this.showLabel = false;
    }

    onSearchClear() {
        this.showLabel = false;
        this.paciente = null;
        this.datosPersonalesAbiertos = false;
    }

    searchVacunas(event) {
        this.paciente = event;
        this.showLabel = false;
        this.datosPersonalesAbiertos = false;
    }

    close() {
        this.paciente = null;
        this.showLabel = false;
        this.datosPersonalesAbiertos = false;
    }

    clearPatient() {
        this.pacienteBusqueda?.limpiar();
        this.paciente = null;
        this.showLabel = true;
        this.datosPersonalesAbiertos = false;
    }
}
