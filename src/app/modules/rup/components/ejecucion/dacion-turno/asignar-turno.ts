import { Plex, PlexModalComponent } from '@andes/plex';
import { Component, EventEmitter, Input, OnInit, Output, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY } from 'rxjs';
import { map, switchMap, tap } from 'rxjs/operators';
import { resolverProcedimientosOpciones } from 'src/app/components/turnos/utils/procedimiento-servicio-intermedio.util';
import { PacienteService } from 'src/app/core/mpi/services/paciente.service';
import { IServicioIntermedio } from 'src/app/interfaces/IServicioIntermedio';
import { ITipoPrestacion } from 'src/app/interfaces/ITipoPrestacion';
import { ISnomedConcept } from 'src/app/modules/rup/interfaces/snomed-concept.interface';
import { ServicioIntermedioService } from 'src/app/modules/rup/services/servicio-intermedio.service';
import { PacienteRestringidoPipe } from 'src/app/pipes/pacienteRestringido.pipe';
import { ConceptosTurneablesService } from 'src/app/services/conceptos-turneables.service';
import { AgendaService } from 'src/app/services/turnos/agenda.service';
import { IPaciente } from '../../../../../core/mpi/interfaces/IPaciente';
import { IObraSocial } from '../../../../../interfaces/IObraSocial';
import { IAgenda } from '../../../../../interfaces/turnos/IAgenda';
import { IPacienteMatch } from '../../../../../modules/mpi/interfaces/IPacienteMatch.inteface';
import { PacienteBuscarResultado } from '../../../../../modules/mpi/interfaces/PacienteBuscarResultado.inteface';
import { PrestacionesService } from '../../../../../modules/rup/services/prestaciones.service';
import { ObraSocialService } from '../../../../../services/obraSocial.service';
import { TurnoService } from '../../../../../services/turnos/turno.service';
import { AMBITOS_ORIGEN, IAmbitoOrigenOpcion } from '../../../interfaces/prestacion.interface';

@Component({
    selector: 'rup-asignar-turno',
    templateUrl: 'asignar-turno.html'
})
export class RupAsignarTurnoComponent implements OnInit {
    public pacientes: IPacienteMatch[] | IPaciente[];
    public pacienteActivo: IPaciente;
    public datosTurno: any = {};
    public prestaciones = [];
    public obraSocialPaciente: IObraSocial;
    public horaTurno = null;
    public hoy = new Date();
    public inicio: Date;
    public fin: Date;
    public guardado = false;
    private prestacionesProfesional;
    public isButtonDisabled = false;
    public tipoPrestacion: ITipoPrestacion;
    serviciosIntermedios: IServicioIntermedio[] = [];
    procedimientosOpciones: ISnomedConcept[] = [];
    turnoProcedimiento: ISnomedConcept;
    mostrarSelectProcedimiento = false;
    public ambitoOrigen: IAmbitoOrigenOpcion;
    public permiteElegirAmbito = false;
    public ambitosOrigen = AMBITOS_ORIGEN;

    // Eventos
    @Input() agenda: IAgenda;
    @Output() save: EventEmitter<any> = new EventEmitter<any>();
    @Output() cancel: EventEmitter<any> = new EventEmitter<any>();
    @ViewChild('modalAsignarTurno', { static: true }) modal: PlexModalComponent;

    constructor(
        public serviceTurno: TurnoService,
        public servicioPrestacion: PrestacionesService,
        private plex: Plex,
        private router: Router,
        private obraSocialService: ObraSocialService,
        private pacienteService: PacienteService,
        private serviceAgenda: AgendaService,
        private conceptosTurneablesService: ConceptosTurneablesService,
        private pacienteRestringido: PacienteRestringidoPipe,
        private servicioIntermedioService: ServicioIntermedioService
    ) { }

    /**
     * El select de ámbito de origen solo se muestra si el tipo de prestación lo permite.
     */
    actualizarPermiteElegirAmbito() {
        this.permiteElegirAmbito = false;
        this.conceptosTurneablesService.permiteElegirAmbito(this.tipoPrestacion?.conceptId).subscribe(permite => {
            this.permiteElegirAmbito = permite;
            if (!permite) {
                this.ambitoOrigen = null;
            }
        });
    }

    ngOnInit() {
        this.inicio = this.agenda.horaInicio;
        this.horaTurno = this.agenda.horaInicio;
        this.fin = this.agenda.horaFin;
        this.tipoPrestacion = this.agenda.tipoPrestaciones?.length === 1 ? this.agenda.tipoPrestaciones[0] : null;
        this.actualizarPermiteElegirAmbito();
        this.conceptosTurneablesService.getByPermisos('rup:tipoPrestacion:?').subscribe(data => {
            this.prestacionesProfesional = data.map(concept => concept.id);
        });
        this.servicioIntermedioService.getAll().subscribe(servicios => {
            this.serviciosIntermedios = servicios ?? [];
            this.actualizarProcedimientosSegunTipoPrestacion(this.tipoPrestacion);
        });
    }

    onTipoPrestacionChange() {
        this.actualizarProcedimientosSegunTipoPrestacion(this.tipoPrestacion);
        this.actualizarPermiteElegirAmbito();
    }

    onProcedimientoChange(_event?: unknown) { }

    private actualizarProcedimientosSegunTipoPrestacion(tipo: ITipoPrestacion | undefined) {
        const { procedimientosOpciones, mostrarSelect } = resolverProcedimientosOpciones(
            this.serviciosIntermedios,
            tipo
        );

        this.procedimientosOpciones = procedimientosOpciones;
        this.mostrarSelectProcedimiento = mostrarSelect;

        if (!tipo?.conceptId || !mostrarSelect) {
            this.turnoProcedimiento = undefined;
            return;
        }

        if (
            this.turnoProcedimiento?.conceptId
            && !procedimientosOpciones.some(p => p.conceptId === this.turnoProcedimiento.conceptId)
        ) {
            this.turnoProcedimiento = undefined;
        }
    }

    searchStart() {
        this.searchClear();
    }

    searchEnd(resultado: PacienteBuscarResultado) {
        if (resultado.err) {
            this.plex.info('danger', resultado.err);
        } else {
            this.pacientes = resultado.pacientes;
        }
    }

    searchClear() {
        this.pacientes = null;
        this.pacienteActivo = null;
    }

    esPacienteRestringido(paciente: IPaciente) {
        return this.pacienteRestringido.transform(paciente);
    }

    onPacienteSelected(paciente: IPaciente) {
        // Si se seleccionó por error un paciente fallecido
        this.pacienteService.checkFallecido(paciente);
        this.pacientes = null;
        if (paciente) {
            if (!this.esPacienteRestringido(paciente)) {
                this.pacienteActivo = paciente;
                this.obraSocialPaciente = null;
                if (paciente.id && paciente.documento) {
                    this.obraSocialService.getObrasSociales({ documento: paciente.documento, sexo: paciente.sexo }).subscribe(
                        (resultado: IObraSocial[]) => {
                            if (resultado.length > 0) {
                                this.obraSocialPaciente = resultado[0];
                            }
                            this.setPacienteTurno(paciente);
                        },
                        () => {
                            this.setPacienteTurno(paciente);
                        });
                } else {
                    this.setPacienteTurno(paciente);
                }
            } else {
                this.plex.info('warning', 'No tiene permisos para acceder a este paciente.');
            }

        } else {
            this.plex.info('warning', 'El paciente debe ser registrado en MPI');
        }
    }

    private setPacienteTurno(paciente: IPaciente) {
        const pacienteSave = {
            id: paciente.id,
            documento: paciente.documento,
            apellido: paciente.apellido,
            nombre: paciente.nombre,
            alias: paciente.alias,
            numeroIdentificacion: paciente.numeroIdentificacion,
            genero: paciente.genero,
            fechaNacimiento: paciente.fechaNacimiento,
            sexo: paciente.sexo,
            obraSocial: this.obraSocialPaciente
        };
        this.datosTurno.paciente = pacienteSave;
    }

    cancelar($event) {
        this.searchClear();
        this.cancel.emit();
    }

    /**
     * Obtiene los datos del formulario y llama a guardar el turno
     *
     * @param {any} $event formulario a validar
     */
    guardar($event: any) {
        if ($event.formValid) {
            if (this.datosTurno.paciente) {
                this.datosTurno.tipoPrestacion = this.tipoPrestacion;
                this.guardarDatosTurno();
            } else {
                this.plex.info('warning', 'Debe seleccionar un paciente');
            }
        } else {
            this.plex.info('warning', 'Completar datos requeridos');
        }
    }

    confirmar() {
        this.isButtonDisabled = true;
        const paciente = this.datosTurno.paciente;
        let fechaTurno;

        const datosConfirma = {
            nota: '',
            motivoConsulta: '',
            tipoPrestacion: this.datosTurno.tipoPrestacion,
            procedimiento: this.mostrarSelectProcedimiento ? this.turnoProcedimiento : undefined,
            idAgenda: this.agenda.id,
            paciente,
            ambitoOrigen: this.ambitoOrigen?.id
        };
        // guardamos el turno
        this.serviceTurno.saveDinamica(datosConfirma).pipe(
            map(turnoDado => {
                fechaTurno = turnoDado.horaInicio;
                return turnoDado?.paciente?.id === paciente.id ? turnoDado.id : null;
            }), switchMap(idturnoDado => {
                if (idturnoDado) {
                    return this.servicioPrestacion.crearPrestacion(paciente, this.datosTurno.tipoPrestacion, 'ejecucion', this.servicioPrestacion.getFechaPrestacionTurnoDinamico(fechaTurno), idturnoDado, this.ambitoOrigen?.id).pipe(tap(prestacion => {
                        this.router.navigate(['rup/ejecucion/', prestacion.id]);
                    })
                    );
                } else {
                    this.plex.info('danger', 'No fue posible crear la prestación');
                    return EMPTY;
                }
            })
        ).subscribe();
    }

    cerrar() {
        this.modal.close();
    }

    getEquipoProfesional() {
        let equipo = '';
        this.agenda?.profesionales?.forEach((profesional) => {
            equipo += `${profesional.nombre} ${profesional.apellido}, `;
        });

        return equipo === '' ? '-' : equipo.slice(0, -2);
    }

    /**
    * Guarda el turno en la agenda y crea la prestación
    */
    guardarDatosTurno() {
        if (this.agenda.dinamica) {
            this.modal.show();
        } else {
            const paciente = this.datosTurno.paciente;

            if (!this.horaTurno) {
                return this.plex.info('warning', 'Debe seleccionar hora del sobreturno');
            }

            const patch = {
                'op': 'agregarSobreturno',
                'sobreturno': {
                    horaInicio: this.combinarFechas(this.agenda.horaInicio, this.horaTurno),
                    estado: 'asignado',
                    tipoPrestacion: this.tipoPrestacion,
                    paciente: this.pacienteActivo,
                    procedimiento: this.mostrarSelectProcedimiento ? this.turnoProcedimiento : undefined,
                    ambitoOrigen: this.ambitoOrigen?.id
                }
            };

            this.serviceAgenda.patch(this.agenda.id, patch).subscribe(agenda => {
                const sobreTurno = agenda.sobreturnos[agenda.sobreturnos.length - 1];
                if (sobreTurno) {
                    this.servicioPrestacion.crearPrestacion(paciente, sobreTurno.tipoPrestacion, 'ejecucion', sobreTurno.horaInicio, sobreTurno.id, this.ambitoOrigen?.id).subscribe(
                        prestacion => {
                            this.router.navigate(['rup/ejecucion/', prestacion.id]);
                        }
                    );
                } else {
                    this.plex.info('danger', 'No fue posible crear la prestación');
                }
            });

            this.guardado = true;
        }
    }

    combinarFechas(fecha1, fecha2) {
        if (fecha1 && fecha2) {
            const auxiliar = new Date(fecha1);
            const horas = fecha2.getHours();
            const minutes = fecha2.getMinutes();
            auxiliar.setHours(horas, minutes, 0, 0);
            return auxiliar;
        } else {
            return null;
        }
    }

}
