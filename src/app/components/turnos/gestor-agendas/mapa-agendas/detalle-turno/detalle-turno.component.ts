import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { Auth } from '@andes/auth';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { IPaciente } from 'src/app/core/mpi/interfaces/IPaciente';
import {
    AccionDetalleTurnoMapa,
    botoneraDetalleTurnoMapa,
    BotonDetalleTurnoMapa,
} from '../detalle-turno-acciones.util';
import {
    asistenciaTurno,
    badgeEstadoPrestacion,
    etiquetaAmbitoDetalle,
    etiquetaEstadoTurnoExcepcional,
    horarioEjecucionPrestacion,
    procedimientoDetalleTurno,
    profesionalEjecucionPrestacion,
    rangoHorarioTurno,
} from '../detalle-turno.util';

@Component({
    selector: 'detalle-turno-mapa',
    templateUrl: 'detalle-turno.component.html',
    styleUrls: ['detalle-turno.component.scss'],
})
export class DetalleTurnoComponent implements OnChanges {

    @Input() turno: ITurno;
    @Input() agenda: IAgenda;
    /** Ficha completa cuando el shell terminó de resolverla; undefined mientras carga. */
    @Input() paciente: IPaciente | null;
    @Input() cargandoPaciente = false;
    @Input() procesando = false;
    @Input() tiposPrestacionPermitidos: string[] = [];
    @Input() prestacionesValidacion: string[] = [];

    @Output() cerrar = new EventEmitter<void>();
    @Output() accionTurno = new EventEmitter<AccionDetalleTurnoMapa>();
    @Output() confirmarInicioPrestacion = new EventEmitter<void>();

    botonesAccion: BotonDetalleTurnoMapa[] = [];
    mostrarModalIniciar = false;

    constructor(private auth: Auth) { }

    ngOnChanges(changes: SimpleChanges): void {
        if (
            changes.turno ||
            changes.agenda ||
            changes.tiposPrestacionPermitidos ||
            changes.prestacionesValidacion
        ) {
            this.actualizarBotonera();
        }
    }

    private actualizarBotonera(): void {
        if (!this.turno || !this.agenda) {
            this.botonesAccion = [];
            return;
        }
        const { botones } = botoneraDetalleTurnoMapa({
            turno: this.turno,
            agenda: this.agenda,
            tiposPrestacionPermitidos: this.tiposPrestacionPermitidos,
            prestacionesValidacion: this.prestacionesValidacion,
            usuarioUsername: this.auth.usuario?.username != null
                ? String(this.auth.usuario.username)
                : undefined,
            puedeRegistrarAsistencia: this.auth.check('turnos:turnos:registrarAsistencia'),
            tieneAccesoHuds: this.auth.check('huds:visualizacionHuds'),
        });
        this.botonesAccion = botones;
    }

    get ambito(): string {
        return etiquetaAmbitoDetalle(this.turno);
    }

    get horario() {
        return rangoHorarioTurno(this.turno, this.agenda);
    }

    get procedimiento(): string {
        return procedimientoDetalleTurno(this.turno);
    }

    get badgeAsistencia() {
        return asistenciaTurno(this.turno);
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

    get profesionalEjecucion(): string | null {
        return profesionalEjecucionPrestacion(this.turno);
    }

    get horarioEjecucion(): string | null {
        return horarioEjecucionPrestacion(this.turno);
    }

    onCerrar() {
        this.cerrar.emit();
    }

    onAccion(boton: BotonDetalleTurnoMapa) {
        if (this.procesando || !boton.habilitado) {
            return;
        }
        if (boton.id === 'iniciar') {
            this.mostrarModalIniciar = true;
            return;
        }
        this.accionTurno.emit(boton.id);
    }

    cancelarInicioPrestacion() {
        this.mostrarModalIniciar = false;
    }

    aceptarInicioPrestacion() {
        this.mostrarModalIniciar = false;
        this.confirmarInicioPrestacion.emit();
    }
}
