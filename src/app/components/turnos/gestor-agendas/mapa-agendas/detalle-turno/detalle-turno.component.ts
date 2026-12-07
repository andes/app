import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { IPaciente } from 'src/app/core/mpi/interfaces/IPaciente';
import { iconoAmbitoOrigen } from '../ambito-origen-icon.util';
import {
    badgeEstadoPrestacion,
    badgeEstadoPrincipalTurno,
    etiquetaAmbitoDetalle,
    etiquetaEstadoTurnoExcepcional,
    procedimientoDetalleTurno,
    rangoHorarioTurno,
} from '../detalle-turno.util';

@Component({
    selector: 'detalle-turno-mapa',
    templateUrl: 'detalle-turno.component.html',
    styleUrls: ['detalle-turno.component.scss'],
})
export class DetalleTurnoComponent {

    @Input() turno: ITurno;
    @Input() agenda: IAgenda;
    /** Ficha completa cuando el shell terminó de resolverla; undefined mientras carga. */
    @Input() paciente: IPaciente | null;
    @Input() cargandoPaciente = false;

    @Output() cerrar = new EventEmitter<void>();

    iconoAmbito = iconoAmbitoOrigen;

    get ambito(): string {
        return etiquetaAmbitoDetalle(this.turno);
    }

    get horario() {
        return rangoHorarioTurno(this.turno, this.agenda);
    }

    get procedimiento(): string {
        return procedimientoDetalleTurno(this.turno);
    }

    get badgePrincipal() {
        return badgeEstadoPrincipalTurno(this.turno);
    }

    get badgePrestacion() {
        return badgeEstadoPrestacion(this.turno);
    }

    get etiquetaEstadoTurno(): string | null {
        return etiquetaEstadoTurnoExcepcional(this.turno);
    }

    get profesional(): string | null {
        const p = this.agenda?.profesionales?.[0];
        if (!p?.apellido && !p?.nombre) {
            return null;
        }
        if (p.apellido && p.nombre) {
            return `${p.apellido}, ${p.nombre}`;
        }
        return p.apellido || p.nombre || null;
    }

    get organizacion(): string | null {
        return this.agenda?.organizacion?.nombre || null;
    }

    get espacioFisico(): string | null {
        return this.agenda?.espacioFisico?.nombre || null;
    }

    onCerrar() {
        this.cerrar.emit();
    }
}
