import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Component, EventEmitter, OnDestroy, OnInit, Output, QueryList, ViewChildren } from '@angular/core';
import { combineLatest, Observable, of, Subscription } from 'rxjs';
import { auditTime, filter, map, switchMap, take, tap } from 'rxjs/operators';
import { IPaciente } from 'src/app/core/mpi/interfaces/IPaciente';
import { ElementosRUPService } from 'src/app/modules/rup/services/elementosRUP.service';
import { ObraSocialService } from 'src/app/services/obraSocial.service';
import { RUPComponent } from '../../../../../modules/rup/components/core/rup.component';
import { IPrestacion } from '../../../../../modules/rup/interfaces/prestacion.interface';
import { IPrestacionRegistro } from '../../../../../modules/rup/interfaces/prestacion.registro.interface';
import { ConceptObserverService } from '../../../../../modules/rup/services/conceptObserver.service';
import { PrestacionesService } from '../../../../../modules/rup/services/prestaciones.service';
import { OcupacionService } from '../../../../../services/ocupacion/ocupacion.service';
import { OrganizacionService } from '../../../../../services/organizacion.service';
import { ProfesionalService } from '../../../../../services/profesional.service';
import { SnomedExpression } from '../../../../mitos';
import { nivelesInstruccion, origenHospitalizacion, pacienteAsociado, situacionesLaborales, snomedIngreso } from '../../constantes-internacion';
import { ISnapshot } from '../../interfaces/ISnapshot';
import { MapaCamasService } from '../../services/mapa-camas.service';
import { InternacionResumenHTTP, IResumenInternacion } from '../../services/resumen-internacion.http';
import { ListadoInternacionService } from '../../views/listado-internacion/listado-internacion.service';
import { IngresoPacienteService } from './ingreso-paciente-workflow/ingreso-paciente-workflow.service';
import { cache } from '@andes/shared';
import { IMaquinaEstados } from '../../interfaces/IMaquinaEstados';
import { ListadoInternacionCapasService } from '../../views/listado-internacion-capas/listado-internacion-capas.service';
import { IObraSocial } from 'src/app/interfaces/IObraSocial';
import { MapaCamasHTTP } from '../../services/mapa-camas.http';
import { ICama } from '../../interfaces/ICama';
import moment from 'moment';
import { InformeEstadisticaService } from 'src/app/modules/rup/services/informe-estadistica.service';
import { IInformeEstadistica } from 'src/app/modules/rup/interfaces/informe-estadistica.interface';
@Component({
    selector: 'app-ingresar-paciente',
    templateUrl: './ingresar-paciente.component.html',
    styleUrls: ['./ingresar-paciente.component.scss'],
})

export class IngresarPacienteComponent implements OnInit, OnDestroy {
    @ViewChildren(RUPComponent) rupElements: QueryList<any>;

    camas$: Observable<ISnapshot[]>;

    // EVENTOS
    @Output() saved = new EventEmitter<any>();

    // CONSTANTES
    public pacienteAsociado = pacienteAsociado;
    public origenHospitalizacion = origenHospitalizacion;
    public nivelesInstruccion = nivelesInstruccion;
    public situacionesLaborales = situacionesLaborales;
    public snomedIngreso = snomedIngreso;
    public expr = SnomedExpression;
    public fechaMax = moment().toDate();

    // VARIABLES
    public esPrepaga = false;
    public cama: ISnapshot;
    public snapshot: ISnapshot[];
    public prestacion: IPrestacion;
    public informeEstadistica: IInformeEstadistica;
    public resumen: IResumenInternacion;
    public capa: string;
    public fechaValida = true;
    public paciente = null;
    public view;
    public disableButton = false;
    public fechaHasta = moment().toDate();
    private fechaIngresoOriginal: Date;
    public inProgress = false;
    public prepagas$: Observable<any[]>;
    private backupObraSocial;
    public registrosIngresoResumen$: Observable<any>;
    public get origenExterno() {
        const tipo = this.informeIngreso?.origen?.tipo;
        return tipo === 'Traslado' || tipo?.id === 'traslado' || tipo?.nombre === 'Traslado';
    }
    public check = false;
    public informeIngreso: any = {
        fechaIngreso: new Date(),
        horaNacimiento: new Date(),
        edadAlIngreso: null,
        origen: {
            tipo: null,
            organizacionOrigen: null,
            otraOrganizacion: null
        },
        ocupacionHabitual: null,
        situacionLaboral: null,
        nivelInstruccion: null,
        especialidades: [],
        asociado: null,
        cobertura: {
            tipo: null,
            obraSocial: {
                nombre: '' as string,
                financiador: '' as string,
                codigoPuco: undefined as number | undefined
            }
        },
        nroCarpeta: null,
        motivo: null,
        organizacionOrigen: null,
        profesional: null,
        financiador: null,
        paseAunidadOrganizativa: null
    };
    public poseeMovimientos: boolean;
    private subscription: Subscription;
    private subscription2: Subscription;
    private subscriptionResumenInternacion: Subscription;
    public selectedOS = false;
    public financiador;
    public edicionFinanciador = false;
    public selectorFinanciadores: IObraSocial[] = [];
    public obrasSociales: IObraSocial[] = [];
    public OSPrivada = false;
    public esCensable = this.isCamaCensable();
    public resumenInternacion$: Observable<IResumenInternacion>;


    constructor(
        private plex: Plex,
        private servicioProfesional: ProfesionalService,
        private ocupacionService: OcupacionService,
        private organizacionService: OrganizacionService,
        private servicioPrestacion: PrestacionesService,
        public mapaCamasService: MapaCamasService,
        private camasHTTP: MapaCamasHTTP,
        private listadoInternacionService: ListadoInternacionService,
        private historialInternacionService: ListadoInternacionCapasService,
        private auth: Auth,
        private ingresoPacienteService: IngresoPacienteService,
        public elementosRUPService: ElementosRUPService,
        public internacionResumenService: InternacionResumenHTTP,
        private conceptObserverService: ConceptObserverService,
        private obraSocialService: ObraSocialService,
        private informeEstadisticaService: InformeEstadisticaService
    ) { }

    ngOnDestroy() {
        if (this.subscription) {
            this.subscription.unsubscribe();
        }
        if (this.subscription2) {
            this.subscription2.unsubscribe();
        }
        if (this.subscriptionResumenInternacion) {
            this.subscriptionResumenInternacion.unsubscribe();
        }
    }

    onchange(event) {
        if (event.value) {
            this.informeIngreso.organizacionOrigen = null;
            if (this.informeIngreso.origen) {
                this.informeIngreso.origen.otraOrganizacion = null;
            }
        } else {
            this.check = false;
            this.informeIngreso.organizacionOrigen = null;
            if (this.informeIngreso.origen) {
                this.informeIngreso.origen.organizacionOrigen = null;
            }
        }
    }

    private handlerPacienteID(): Observable<string> {
        if (this.ingresoPacienteService) {
            return this.ingresoPacienteService.selectedPaciente;
        }
        return combineLatest([
            this.mapaCamasService.selectedCama,
            this.mapaCamasService.prestacion$
        ]).pipe(
            map(([snap, prestacion]) => snap.paciente ? snap.paciente.id : prestacion?.paciente.id)
        ) as Observable<string>;
    }
    ngOnInit() {
        this.resumenInternacion$ = this.mapaCamasService.resumenInternacion$;
        this.subscriptionResumenInternacion = this.resumenInternacion$.pipe(
            filter(resumen => !!resumen?.id),
            tap(resumen => this.mapaCamasService.setFecha(resumen.fechaIngreso)),
            switchMap(resumen => this.mapaCamasService.historial('cama', resumen.fechaIngreso, moment().toDate()).pipe(
                filter(historial => Array.isArray(historial) && historial.length > 0),
                map(historial => moment(historial[historial.length - 1].fecha).toDate())
            ))
        ).subscribe((fechaMax) => {
            this.fechaMax = fechaMax;
        });
        this.view = this.mapaCamasService.view.getValue();
        this.fechaHasta = this.listadoInternacionService.fechaIngresoHasta.getValue();
        this.prepagas$ = this.obraSocialService.getPrepagas();
        const pacienteID$ = this.handlerPacienteID();
        this.inProgress = true;

        this.registrosIngresoResumen$ = combineLatest([
            this.mapaCamasService.capa2,
            this.mapaCamasService.fecha2,
            pacienteID$
        ]).pipe(
            switchMap(([capa, fecha, paciente]) => {
                if (capa === 'estadistica' || (capa === 'estadistica-v2' && this.view === 'mapa-camas')) {
                    const desde = moment(fecha).subtract(12, 'hours').toDate();
                    const hasta = moment(fecha).add(12, 'hours').toDate();
                    return this.internacionResumenService.search({
                        organizacion: this.auth.organizacion.id,
                        paciente: paciente,
                        ingreso: this.internacionResumenService.queryDateParams(desde, hasta)
                    }).pipe(
                        map(resumen => resumen[0])
                    );
                }
                if (capa === 'estadistica-v2' && this.view === 'listado-internacion') {
                    return this.mapaCamasService.resumenInternacion$;
                }
                return of(null);
            }),
            map(resumen => resumen?.registros.filter(r => r.tipo === 'valoracion-inicial')),
            cache()
        );

        this.subscription = combineLatest([
            this.mapaCamasService.maquinaDeEstado$,
            this.mapaCamasService.view,
            this.mapaCamasService.capa2,
            this.mapaCamasService.camaSelectedSegunView$,
            this.mapaCamasService.prestacion$,
            this.mapaCamasService.informeEstadistica$,
            this.mapaCamasService.resumenInternacion$,
            pacienteID$.pipe(
                filter(pacID => !!pacID),
                switchMap((pacID) => {
                    return this.mapaCamasService.getPaciente({ id: pacID }, false);
                })
            )]
        ).subscribe(([estado, view, capa, cama, prestacion, informeEstadistica, resumen, paciente]: [IMaquinaEstados, string, string, ISnapshot, IPrestacion, IInformeEstadistica, IResumenInternacion, IPaciente]) => {
            this.capa = capa;
            this.prestacion = prestacion;
            this.informeEstadistica = informeEstadistica;
            this.paciente = paciente;
            this.resumen = resumen;
            this.poseeMovimientos = !!(cama?.id);
            if (paciente && paciente.financiador && paciente.financiador.length > 0) {
                const os = paciente.financiador[0];
                this.backupObraSocial = os;
            }

            if (this.prestacion) {
                this.informeIngreso = this.prestacion.ejecucion?.registros?.[0]?.valor?.informeIngreso || this.informeIngreso;
                if (this.origenExterno) {
                    this.check = typeof this.informeIngreso.organizacionOrigen === 'string';
                }
                this.fechaIngresoOriginal = new Date(this.informeIngreso.fechaIngreso);
                this.paciente.obraSocial = this.prestacion.paciente.obraSocial;
                this.changeTipoObraSocial();
            } else {
                if (informeEstadistica?.informeIngreso) {
                    this.informeIngreso = { ...this.informeIngreso, ...informeEstadistica.informeIngreso };
                    this.fechaIngresoOriginal = new Date(informeEstadistica.informeIngreso.fechaIngreso);
                    this.sincronizarOrigenFormulario();
                }
                if (paciente.id) {
                    if (!this.fechaIngresoOriginal) {
                        const fechaIngresoInicial = resumen?.fechaIngreso || this.mapaCamasService.fecha;
                        this.informeIngreso.fechaIngreso = new Date(fechaIngresoInicial);
                        this.fechaIngresoOriginal = new Date(fechaIngresoInicial);
                    }
                    if (this.backupObraSocial) {
                        this.paciente.obraSocial = {
                            nombre: this.backupObraSocial.financiador,
                            financiador: this.backupObraSocial.financiador,
                            codigoPuco: this.backupObraSocial.codigoPuco
                        };
                        this.informeIngreso.asociado = {
                            id: 'Plan o Seguro público',
                            nombre: 'Plan o Seguro público'
                        };
                        this.esPrepaga = false;
                    }
                    let indiceCarpeta = -1;
                    if (paciente.carpetaEfectores && paciente.carpetaEfectores.length > 0) {
                        indiceCarpeta = paciente.carpetaEfectores.findIndex(x => (x.organizacion as any)._id === this.auth.organizacion.id);
                        if (indiceCarpeta > -1) {
                            this.informeIngreso.nroCarpeta = paciente.carpetaEfectores[indiceCarpeta].nroCarpeta;
                        }
                    }
                }
                if (capa === 'estadistica' && !informeEstadistica?.informeIngreso) {
                    this.cargarUltimaInternacion(paciente);
                }
            }

            if (cama && cama.id && cama.id !== ' ') {
                this.cama = cama;
                if (cama.estado === 'ocupada' && !cama.sala) {
                    this.paciente = cama.paciente;
                }
                if (this.informeIngreso.especialidades && this.informeIngreso.especialidades.length === 0) {
                    this.informeIngreso.especialidades = this.cama.especialidades;
                }
                this.createFormularioDinamico(cama, estado);
            } else if (view === 'listado-internacion') {
                if (this.subscription2) {
                    this.subscription2.unsubscribe();
                }
                if (this.poseeMovimientos) {
                    const idInternacion = resumen?.id || prestacion.id;
                    this.subscription2 = this.mapaCamasService.snapshot(this.informeIngreso.fechaIngreso, idInternacion).pipe(
                        map(snapshot => this.cama = snapshot[0])
                    ).subscribe();
                }
            } else {
                this.cama = null;
            }

            if (this.informeIngreso.asociado?.id === 'Plan de salud privado o Mutual') {
                this.selectedOS = true;
            }
        });

        this.camas$ = combineLatest([
            this.mapaCamasService.snapshot$,
            pacienteID$
        ]).pipe(
            auditTime(1),
            map(([snapshot, idPaciente]) => {
                this.inProgress = false;
                // filtra por cama disponible / ocupada por el mismo paciente (edicion) / cama de sala
                const camasDisponibles = snapshot.filter(snap => snap.estado === 'ocupada' && snap.paciente.id === idPaciente || snap.estado === 'disponible' || snap.sala);
                return camasDisponibles;
            })
        );
        this.obraSocialService.getListado({}).subscribe(listado => this.selectorFinanciadores = listado.filter(financiador => this.obrasSociales.every(os => os.nombre !== financiador.nombre)));
        if (this.informeIngreso.cobertura?.obraSocial) {
            this.financiador = this.selectorFinanciadores.find(
                f => f.codigoPuco === this.informeIngreso.cobertura.obraSocial.codigoPuco
            );
        }
    }
    cargarUltimaInternacion(paciente: IPaciente) {
        this.informeEstadisticaService.getByPaciente(paciente.id, true).subscribe((internaciones: any[]) => {
            const ultimoIngreso = internaciones?.find(informe => informe?.informeIngreso)?.informeIngreso;
            if (!ultimoIngreso) {
                return;
            }

            const getNombre = (value: any) => {
                if (!value) {
                    return null;
                }
                return typeof value === 'string' ? value : (value.nombre || null);
            };

            const normalizarSelect = (value: any, opciones: any[]) => {
                if (!value) {
                    return null;
                }
                const id = typeof value === 'string' ? value : value.id;
                const nombre = getNombre(value);
                return opciones?.find(item =>
                    (id && item.id === id) || (nombre && item.nombre === nombre)
                ) || (nombre ? { id: id || nombre, nombre } : null);
            };

            this.informeIngreso.situacionLaboral = normalizarSelect(
                ultimoIngreso.situacionLaboral,
                this.situacionesLaborales
            );
            this.informeIngreso.nivelInstruccion = normalizarSelect(
                ultimoIngreso.nivelInstruccion,
                this.nivelesInstruccion
            );

            const ocupacion = ultimoIngreso.ocupacionHabitual;
            if (typeof ocupacion === 'string') {
                this.informeIngreso.ocupacionHabitual = { nombre: ocupacion };
            } else if (ocupacion && typeof ocupacion === 'object') {
                this.informeIngreso.ocupacionHabitual = {
                    codigo: ocupacion.codigo,
                    nombre: ocupacion.nombre
                };
            } else {
                this.informeIngreso.ocupacionHabitual = null;
            }

            const cobertura = ultimoIngreso.cobertura || {};
            const asociadoValor = ultimoIngreso.asociado || cobertura.tipo;
            const nombreAsociado = getNombre(asociadoValor);
            this.informeIngreso.asociado = normalizarSelect(
                asociadoValor,
                this.pacienteAsociado
            );

            if (!this.informeIngreso.cobertura) {
                this.informeIngreso.cobertura = { tipo: null, obraSocial: null };
            }
            this.informeIngreso.cobertura.obraSocial = cobertura.obraSocial || null;
            this.informeIngreso.cobertura.tipo = cobertura.tipo || nombreAsociado || null;

            if (cobertura.obraSocial) {
                this.paciente.obraSocial = cobertura.obraSocial;
            }

            this.esPrepaga = this.informeIngreso.asociado?.id === 'Plan de salud privado o Mutual'
                || this.informeIngreso.asociado?.nombre === 'Plan de salud privado o Mutual';
            this.selectedOS = this.esPrepaga;
        });
    }
    changeTipoObraSocial() {
        if (!this.informeIngreso.cobertura) {
            this.informeIngreso.cobertura = { tipo: null, obraSocial: null };
        }

        const asociado = this.informeIngreso.asociado?.id || this.informeIngreso.asociado;

        if (asociado === 'Plan de salud privado o Mutual') {
            this.informeIngreso.cobertura.tipo = 'Plan de salud privado o Mutual';

            this.informeIngreso.cobertura.obraSocial = this.financiador || null;

        } else if (asociado === 'Plan o Seguro público' || asociado === 'Hospital Público') {
            this.informeIngreso.cobertura.tipo = 'Plan o Seguro público';
            this.informeIngreso.cobertura.obraSocial = null;
        } else if (asociado === 'Sin cobertura' || asociado === 'Ninguno') {
            this.informeIngreso.cobertura.tipo = 'sinCobertura';
            this.informeIngreso.cobertura.obraSocial = null;
        } else {
            this.informeIngreso.cobertura.tipo = null;
            this.informeIngreso.cobertura.obraSocial = null;
        }

    }



    selectCama(cama) {
        this.mapaCamasService.select(cama);
    }

    afterComponenteCarpeta($event) {
        if ($event) {
            const carpeta = $event[0];
            this.informeIngreso.nroCarpeta = carpeta.nroCarpeta;
        }
    }

    loadProfesionales(event) {
        let listaProfesionales = [];
        if (event.query) {
            const query = {
                nombreCompleto: event.query
            };
            this.servicioProfesional.get(query).subscribe(resultado => {
                listaProfesionales = resultado;
                event.callback(listaProfesionales);

            });
        } else {
            event.callback(listaProfesionales);
        }
    }

    loadOrganizacion(event) {
        if (event.query) {
            const query = {
                nombre: event.query
            };
            this.organizacionService.get(query).subscribe(event.callback);
        } else {
            let organizacionSalida = [];
            if (this.informeIngreso && this.informeIngreso.organizacionOrigen) {
                organizacionSalida = [this.informeIngreso.organizacionOrigen];
            }
            event.callback(organizacionSalida);
        }
    }

    getOcupaciones(event) {
        if (event && event.query) {
            const query = {
                nombre: event.query
            };
            this.ocupacionService.getParams(query).subscribe((rta) => {
                return event.callback(rta);
            });
        } else {
            let ocupacionHabitual = [];
            if (this.informeIngreso.ocupacionHabitual) {
                ocupacionHabitual = [this.informeIngreso.ocupacionHabitual];
            }
            event.callback(ocupacionHabitual);
        }
    }

    changeOrigenHospitalizacion(event) {
        if (event.value && event.value.id) {
            this.informeIngreso.organizacionOrigen = null;
        }
    }

    validarRUP() {
        if (!this.prestacionFake) {
            return true;
        }
        let flagValid = true;
        this.rupElements.forEach((item) => {
            const instance = item.rupInstance;
            flagValid = flagValid && (instance.soloValores || instance.validate());
        });
        return flagValid;
    }


    guardar(valid) {
        if (valid.formValid && this.validarRUP()) {
            if (this.cama.sala) {
                this.confirmarGuardar();
                return;
            }
            this.mapaCamasService.historial('cama', this.mapaCamasService.fecha, moment().toDate(), this.cama).pipe(
                take(1),
                map(resp => resp)
            ).subscribe(historial => {
                if (historial.length) {
                    // Verificamos si hay otra internacion mas adelante. Asi mismo un bloqueo de cama o cambio de UO
                    if ((this.cama.idInternacion !== historial[0]?.idInternacion && historial[0].estado !== 'disponible') ||
                        historial[0].unidadOrganizativa.id !== this.cama.unidadOrganizativa.id) {
                        const fechaEnConflicto = moment(historial[0].fecha);

                        this.plex.confirm(`Esta cama está disponible hasta el día ${fechaEnConflicto.format('DD/MM/YYYY')} a las ${fechaEnConflicto.format('HH:mm')}. ¿Desea continuar con la internación?`, 'Aviso').then(respuesta => {
                            if (respuesta) {
                                this.confirmarGuardar();
                            }
                        });
                    } else {
                        this.confirmarGuardar();
                    }
                } else {
                    this.confirmarGuardar();
                }
            });
        }
    }

    private confirmarGuardar() {
        this.disableButton = true;
        const dtoPaciente = {
            id: this.paciente.id,
            documento: this.paciente.documento,
            numeroIdentificacion: this.paciente.numeroIdentificacion,
            nombre: this.paciente.nombre,
            alias: this.paciente.alias,
            apellido: this.paciente.apellido,
            sexo: this.paciente.sexo,
            genero: this.paciente.genero,
            fechaNacimiento: this.paciente.fechaNacimiento,
            direccion: this.paciente.direccion,
            telefono: this.paciente.telefono,
            obraSocial: this.paciente.obraSocial
        };
        if (this.capa === 'estadistica' || (this.capa === 'estadistica-v2' && !this.prestacion)) {
            this.ingresoExtendido(dtoPaciente);
        } else if (this.capa === 'estadistica-v2') {
            this.completarIngreso(dtoPaciente);
        } else if (this.prestacion) {
            this.actualizarPrestacion(dtoPaciente);
        } else {
            this.ingresoSimplificado('ocupada', dtoPaciente, this.resumen?.id);
        }
    }

    /* Sincroniza tras editar (y/o) ...
        1. fecha de ingreso entre la cama y elresumen/prestacion de cualquier capa
        2. obra social entre la cama y la prestacion (solo capa estadistica)
    */
    private sincronizarCamaInternacion(idInternacion, fechaIngresoOriginal, fechaIngreso): Observable<IResumenInternacion | ICama> {
        const setFecha = fechaIngresoOriginal.getTime() !== fechaIngreso.getTime();
        const obs$ = setFecha ?
            this.mapaCamasService.snapshot(this.fechaIngresoOriginal, idInternacion).pipe(
                switchMap(snapshot => {
                    const primeraCama = snapshot[0];
                    return this.mapaCamasService.changeTime(primeraCama, fechaIngresoOriginal, fechaIngreso, idInternacion);
                })
            ) : of(this.cama);

        return obs$.pipe(
            switchMap(cama => {
                if (!cama?.id) {
                    // algun error en changeTime
                    throw new Error();
                }
                if (setFecha) {
                    /*  si se cambió la fecha de ingreso y se pretende también actualizar la obra social, hay que actualizar
                        la cama local pero manteniendo la información del paciente que guardaba antes del changeTime
                    */
                    cama.paciente = this.cama.paciente;
                }
                this.cama = cama;

                if (this.capa === 'estadistica') {
                    if (this.edicionFinanciador || setFecha) {
                        return this.camasHTTP.updateEstados(
                            this.mapaCamasService.ambito,
                            this.capa,
                            this.informeIngreso.fechaIngreso,
                            this.cama,
                            { edicionFinanciador: this.edicionFinanciador }
                        );
                    }
                    return of(null);
                }

                /*  opcion 1: internacion de capa estadistica-v2 siendo editada (fecha de ingreso) por medica/enfermeria
                    opcion 2: edicion de fecha de ingreso en capa asistencial
                */
                return this.internacionResumenService.update(cama.idInternacion, {
                    idPrestacion: this.prestacion?.id,
                    fechaIngreso: this.informeIngreso.fechaIngreso
                });
            })
        );
    }

    isCamaCensable(): boolean {
        return !this.cama?.esCensable && (
            (this.capa === 'estadistica' && !!this.informeEstadistica) ||
            (this.capa === 'estadistica-v2' && !!this.prestacion?.id)
        );
    }


    ingresoSimplificado(estado, paciente, idInternacion = null, nuevaPrestacion = null) {
        // si idInternacion === null es ingreso nuevo
        // estadistica-v2 crea el resumen junto con la prestación nueva
        // Se modifica el estado de la cama
        this.cama.estado = estado;
        this.cama.paciente = paciente;
        this.cama.fechaIngreso = new Date(this.informeIngreso.fechaIngreso);
        if (this.capa === 'estadistica' && this.informeEstadistica && this.poseeMovimientos) {
            this.cama.idInternacion = idInternacion;
            if (this.informeIngreso.fechaIngreso.getTime() !== this.fechaIngresoOriginal.getTime()) {
                this.sincronizarCamaInternacion(idInternacion, this.fechaIngresoOriginal, this.informeIngreso.fechaIngreso).subscribe(() => {
                    this.plex.info('success', 'Los datos se actualizaron correctamente');
                    this.mapaCamasService.setFecha(this.informeIngreso.fechaIngreso);
                    this.listadoInternacionService.setFechaHasta(this.informeIngreso.fechaIngreso);
                    this.disableButton = false;
                    this.saved.emit();
                }, () => {
                    this.plex.info('danger', 'Ocurrió un error actualizando los datos. Revise los movimientos e intente nuevamente.', 'Atención');
                    this.disableButton = false;
                });
            } else {
                this.plex.info('success', 'Los datos se actualizaron correctamente');
                this.mapaCamasService.setFecha(this.informeIngreso.fechaIngreso);
                this.listadoInternacionService.setFechaHasta(this.informeIngreso.fechaIngreso);
                this.disableButton = false;
                this.saved.emit();
            }
        } else {
            if (nuevaPrestacion) {
                this.prestacion = nuevaPrestacion;
            }
            if (this.cama.idInternacion) {
                // Edición de internación existente por capa medica/enfermeria
                this.sincronizarCamaInternacion(this.cama.idInternacion, this.fechaIngresoOriginal, this.informeIngreso.fechaIngreso).subscribe(() => {
                    this.saved.emit();
                    this.disableButton = false;
                    this.mapaCamasService.fecha2.next(this.informeIngreso.fechaIngreso);
                    this.mapaCamasService.select(this.cama);
                    this.historialInternacionService.refresh.next(null);
                    this.plex.info('success', 'Los datos se actualizaron correctamente');
                }, () => {
                    this.plex.info('danger', 'Ocurrió un error actualizando los datos. Revise los movimientos e intente nuevamente.', 'Atención');
                    this.disableButton = false;
                });
            } else {
                // Nueva internacion por capa medica/enfermería/estadistica-v2
                delete this.cama['sectorName'];
                delete this.cama['diaEstada'];
                delete this.cama['_key'];
                this.cama.extras = {
                    ingreso: true
                };
                const ingreso = this.elementoRUP ? {
                    elementoRUP: this.elementoRUP,
                    registros: this.prestacionFake.ejecucion.registros
                } : null;

                const createAction: Observable<any> = idInternacion ? of({ id: idInternacion }) :
                    this.internacionResumenService.create({
                        ambito: this.mapaCamasService.ambito,
                        fechaIngreso: this.informeIngreso.fechaIngreso,
                        paciente: this.cama.paciente,
                        organizacion: { ...this.auth.organizacion },
                        ingreso,
                        idPrestacion: this.capa === 'estadistica-v2' ? nuevaPrestacion?.id : undefined
                    });

                createAction.pipe(
                    switchMap(internacion => {
                        if (!internacion.id) {
                            throw new Error();
                        }
                        this.cama.idInternacion = internacion.id;
                        return this.mapaCamasService.save(this.cama, this.informeIngreso.fechaIngreso);
                    })
                ).subscribe(camaEstado => {
                    if (camaEstado?.id) {
                        this.plex.info('success', 'Paciente internado');
                        this.mapaCamasService.setFecha(this.informeIngreso.fechaIngreso);
                        this.selectCama(camaEstado);
                        this.saved.emit();
                    } else {
                        this.plex.info('warning', 'Ocurrió un error realizando el ingreso. Por favor revise los movimientos y de ser necesario anule la internación.', 'Atención');
                    }
                    this.disableButton = false;
                }, () => {
                    this.plex.info('warning', 'Ocurrió un error realizando el ingreso. Por favor revise los movimientos y de ser necesario anule la internación.', 'Atención');
                    this.disableButton = false;
                });
            }
        }
    }

    ingresoExtendido(paciente) {
        if (this.capa !== 'estadistica') {
            // Formato base (estadistica-v2, medica, enfermeria)
            this.informeIngreso.situacionLaboral = this.informeIngreso.situacionLaboral ? this.informeIngreso.situacionLaboral.nombre : null;
            this.informeIngreso.nivelInstruccion = (typeof this.informeIngreso.nivelInstruccion === 'string') ? this.informeIngreso.nivelInstruccion : (Object(this.informeIngreso.nivelInstruccion).nombre);
            this.informeIngreso.asociado = (typeof this.informeIngreso.asociado === 'string') ? this.informeIngreso.asociado : (Object(this.informeIngreso.asociado).nombre);
            this.informeIngreso.origen = (typeof this.informeIngreso.origen === 'string') ? this.informeIngreso.origen : (Object(this.informeIngreso.origen).nombre);

            if (this.origenExterno && !this.check) {
                this.informeIngreso.organizacionOrigen = {
                    id: this.informeIngreso.organizacionOrigen?.id,
                    nombre: this.informeIngreso.organizacionOrigen?.nombre
                };
            }
            this.informeIngreso.PaseAunidadOrganizativa = { ...this.informeIngreso.PaseAunidadOrganizativa };

            if (!this.informeIngreso.asociado && this.informeIngreso.obraSocial) {
                delete this.informeIngreso.obraSocial;
            }
            if (this.informeIngreso.asociado === 'Plan o Seguro público') {
                this.informeIngreso.obraSocial = null;
            } else {
                this.informeIngreso.obraSocial = this.paciente.obraSocial || this.financiador;
            }

            if (this.paciente.fechaNacimiento) {
                this.informeIngreso.edadAlIngreso = this.mapaCamasService.calcularEdad(this.paciente.fechaNacimiento, this.informeIngreso.fechaIngreso);
            }

            if (this.prestacion) {
                this.actualizarPrestacion(paciente);
            } else {
                this.crearPrestacion(paciente);
            }
            return;
        }

        // Esquema nuevo (estadistica)
        const origenAntiguo: string | { [key: string]: any } = (this.informeIngreso as any).origen;

        if (origenAntiguo) {
            if (typeof origenAntiguo === 'string') {
                this.informeIngreso.origen = {
                    tipo: origenAntiguo,
                    organizacionOrigen: null,
                    otraOrganizacion: null
                };
            } else {
                this.informeIngreso.origen = {
                    tipo: origenAntiguo.tipo || null,
                    organizacionOrigen: origenAntiguo.organizacionOrigen || null,
                    otraOrganizacion: origenAntiguo.otraOrganizacion || null
                };
            }
        } else {
            this.informeIngreso.origen = {
                tipo: null,
                organizacionOrigen: null,
                otraOrganizacion: null
            };
        }
        if (this.origenExterno) {
            if (this.check) {
                const otra = typeof this.informeIngreso.organizacionOrigen === 'string'
                    ? this.informeIngreso.organizacionOrigen
                    : (this.informeIngreso.organizacionOrigen?.nombre
                        || this.informeIngreso.origen.otraOrganizacion
                        || null);

                this.informeIngreso.origen.otraOrganizacion = otra;
                this.informeIngreso.origen.organizacionOrigen = null;
            } else {
                const orgOrigen = this.informeIngreso.organizacionOrigen
                    || this.informeIngreso.origen.organizacionOrigen;

                this.informeIngreso.origen.organizacionOrigen = orgOrigen
                    ? {
                        id: orgOrigen.id || orgOrigen._id,
                        nombre: orgOrigen.nombre
                    }
                    : null;
                this.informeIngreso.origen.otraOrganizacion = null;
            }
        } else {
            this.informeIngreso.origen.organizacionOrigen = null;
            this.informeIngreso.origen.otraOrganizacion = null;
        }

        if (this.informeIngreso.origen?.tipo && typeof this.informeIngreso.origen.tipo !== 'string') {
            this.informeIngreso.origen.tipo = this.informeIngreso.origen.tipo.nombre || null;
        }
        if (!this.informeIngreso.cobertura) {
            this.informeIngreso.cobertura = { tipo: null, obraSocial: null };
        }

        const asociado = this.informeIngreso.asociado?.id || this.informeIngreso.asociado;
        if (asociado === 'Plan de salud privado o Mutual') {
            this.informeIngreso.cobertura.tipo = 'Plan de salud privado o Mutual';
            this.informeIngreso.cobertura.obraSocial =
                this.financiador || this.paciente.obraSocial || this.informeIngreso.cobertura.obraSocial || null;
        } else if (asociado === 'Plan o Seguro público' || asociado === 'Hospital Público') {
            this.informeIngreso.cobertura.tipo = 'Plan o Seguro público';
            this.informeIngreso.cobertura.obraSocial = null;
        } else if (asociado === 'Sin cobertura' || asociado === 'Ninguno') {
            this.informeIngreso.cobertura.tipo = 'sinCobertura';
            this.informeIngreso.cobertura.obraSocial = null;
        } else {
            if (!this.informeIngreso.cobertura.tipo && this.informeIngreso.cobertura.obraSocial) {
                this.informeIngreso.cobertura.obraSocial = null;
            }
            if (this.informeIngreso.cobertura.tipo === 'Plan o Seguro público') {
                this.informeIngreso.cobertura.obraSocial = null;
            } else {
                this.informeIngreso.cobertura.obraSocial = this.paciente.obraSocial || this.financiador;
            }
        }

        if (this.paciente.fechaNacimiento) {
            this.informeIngreso.edadAlIngreso = this.mapaCamasService.calcularEdad(this.paciente.fechaNacimiento, this.informeIngreso.fechaIngreso);
        }
        if (this.informeEstadistica) {
            // Si ya existe un informe estadístico, lo actualiza
            this.actualizarInformeEstadistica(paciente);
        } else {
            this.crearInformeEstadistica(paciente);
        }
    }

    private sincronizarOrigenFormulario() {
        if (this.capa !== 'estadistica') {
            return;
        }

        const origen = this.informeIngreso?.origen || {};
        const tieneOtra = !!origen.otraOrganizacion;
        const tieneOrg = !!origen.organizacionOrigen;

        if (!this.origenExterno) {
            this.check = false;
            this.informeIngreso.organizacionOrigen = null;
            return;
        }

        if (tieneOtra) {
            this.check = true;
            this.informeIngreso.organizacionOrigen = origen.otraOrganizacion;
        } else if (tieneOrg) {
            this.check = false;
            this.informeIngreso.organizacionOrigen = origen.organizacionOrigen;
        } else if (typeof this.informeIngreso.organizacionOrigen === 'string') {
            this.check = true;
            this.informeIngreso.origen.otraOrganizacion = this.informeIngreso.organizacionOrigen;
        } else {
            this.check = false;
            this.informeIngreso.organizacionOrigen = null;
        }
    }

    private normalizarInformeIngreso(informeIngreso: any) {
        const asociado = typeof informeIngreso?.asociado === 'string'
            ? informeIngreso.asociado
            : (informeIngreso?.asociado?.nombre || informeIngreso?.asociado?.id || null);

        return {
            ...informeIngreso,
            asociado
        };
    }

    actualizarInformeEstadistica(paciente) {
        const idInforme = this.informeEstadistica?.id || this.informeEstadistica?._id;
        if (!idInforme) {
            this.plex.info('danger', 'No se encontró el identificador del informe estadístico');
            this.disableButton = false;
            return;
        }
        const cambios = {
            op: 'update',
            paciente: this.paciente,
            informeIngreso: this.normalizarInformeIngreso(this.informeIngreso),
        };

        this.informeEstadisticaService.patch(idInforme, cambios).subscribe({
            next: (informeActualizado: any) => {
                const informeActualizadoId = informeActualizado?.id || informeActualizado?._id || idInforme;
                const asociadoGuardado = informeActualizado.informeIngreso?.asociado;
                const asociado = this.pacienteAsociado.find(item =>
                    item.id === asociadoGuardado || item.nombre === asociadoGuardado
                ) || this.informeIngreso.asociado;
                this.informeIngreso = {
                    ...informeActualizado.informeIngreso,
                    asociado
                };
                this.sincronizarOrigenFormulario();
                this.mapaCamasService.selectInformeEstadistica({
                    ...informeActualizado,
                    id: informeActualizadoId
                });
                // La cama referencia al resumen, no al documento del informe estadístico.
                this.ingresoSimplificado('ocupada', paciente, this.cama?.idInternacion);
            },
            error: () => {
                this.plex.info('danger', 'Error al actualizar informe estadístico');
                this.disableButton = false;
            }
        });
    }

    actualizarPrestacion(paciente) {
        // reemplazamos el Informe de ingreso en la prestacion
        const registros = this.prestacion.ejecucion?.registros || [];
        let indexInforme = registros.findIndex(r => r.concepto?.conceptId === this.snomedIngreso.conceptId);
        if (indexInforme === -1) {
            indexInforme = 0;
        }
        if (!registros[indexInforme]) {
            this.plex.info('danger', 'No se encontró el registro de ingreso de la prestación');
            this.disableButton = false;
            return;
        }
        registros[indexInforme].valor = { informeIngreso: this.informeIngreso };
        const cambios = {
            op: 'registros',
            registros,
            paciente: this.paciente
        };
        this.servicioPrestacion.patch(this.prestacion.id, cambios).subscribe((prestacion: any) => {
            this.informeIngreso = prestacion.ejecucion?.registros?.[0]?.valor?.informeIngreso || this.informeIngreso;
            this.mapaCamasService.selectPrestacion(prestacion);
            const idInternacion = this.resumen?.id || this.cama?.idInternacion || prestacion.id;
            this.ingresoSimplificado('ocupada', paciente, idInternacion);
        }, (err) => {
            this.plex.info('danger', err);
        });
    }

    crearPrestacion(paciente) {
        const nuevaPrestacion = this.datosBasicosPrestacion();

        this.servicioPrestacion.post(nuevaPrestacion).subscribe({
            next: (prestacion) => {
                if (this.cama) {
                    this.ingresoSimplificado('ocupada', paciente, null, prestacion);
                } else {
                    this.plex.info('warning', 'Paciente ingresado a lista de espera');
                    this.disableButton = false;
                }
            },
            error: () => {
                this.plex.info('danger', 'ERROR: La prestación no pudo ser registrada');
                this.disableButton = false;
            }
        });
    }


    crearInformeEstadistica(paciente) {
        const nuevoInforme = this.datosBasicosInformeEstad();

        this.informeEstadisticaService.post(nuevoInforme).subscribe({
            next: (informe) => {
                const idInforme = informe?.id || informe?._id;
                if (!idInforme) {
                    this.plex.info('danger', 'ERROR: El informe estadístico no devolvió un identificador');
                    this.disableButton = false;
                    return;
                }
                this.mapaCamasService.selectInformeEstadistica({
                    ...informe,
                    id: idInforme
                });
                // 🔗 Vinculamos el informe con un resumen de internación
                this.internacionResumenService.create({
                    _id: idInforme,
                    ambito: 'internacion',
                    fechaIngreso: this.informeIngreso.fechaIngreso,
                    paciente: paciente,
                    organizacion: this.auth.organizacion,
                    idInformeEstadistica: idInforme
                }).subscribe({
                    next: (resumen) => {
                        if (this.cama) {
                            this.ingresoSimplificado('ocupada', paciente, resumen.id);
                        } else {
                            console.warn('⚠️ Paciente ingresado en lista de espera (sin cama asignada)');
                            this.plex.info('warning', 'Paciente ingresado en lista de espera (sin cama asignada)');
                            this.disableButton = false;
                        }
                    },
                    error: () => {
                        this.plex.info('danger', 'ERROR: No se pudo crear el resumen de internación');
                        this.disableButton = false;
                    }
                });
            },
            error: (err) => {
                const mensaje = err?.error?.message || err?.message || 'El informe no pudo ser registrado';
                this.plex.info('danger', `ERROR: ${mensaje}`);
                this.disableButton = false;
            }
        });
    }
    // Inicializa una prestación con todos sus datos básicos
    datosBasicosPrestacion() {
        // armamos el elemento data a agregar al array de registros
        const nuevoRegistro = new IPrestacionRegistro(null, snomedIngreso);
        nuevoRegistro.valor = {
            informeIngreso: this.informeIngreso
        };
        // armamos dto con datos principales del profesional
        const dtoProfesional = {
            id: this.informeIngreso.profesional.id,
            documento: this.informeIngreso.profesional.documento,
            nombre: this.informeIngreso.profesional.nombre,
            apellido: this.informeIngreso.profesional.apellido
        };
        // creamos la prestacion de internacion y agregamos el registro de ingreso
        const nuevaPrestacion = this.servicioPrestacion.inicializarPrestacion(this.paciente, PrestacionesService.InternacionPrestacion, 'ejecucion', this.mapaCamasService.ambito, this.informeIngreso.fechaIngreso, null, dtoProfesional);
        nuevaPrestacion.ejecucion.registros = [nuevoRegistro];
        nuevaPrestacion.unidadOrganizativa = this.cama.unidadOrganizativa;
        nuevaPrestacion.paciente['_id'] = this.paciente.id;

        return nuevaPrestacion;
    }

    datosBasicosInformeEstad(): IInformeEstadistica {
        const nuevoInforme: IInformeEstadistica = {
            organizacion: this.auth.organizacion,
            unidadOrganizativa: this.cama?.unidadOrganizativa || this.cama?.unidadOrganizativaOriginal || this.mapaCamasService.unidadOrganizativaSelected.getValue(),
            paciente: this.paciente,
            informeIngreso: this.normalizarInformeIngreso(this.informeIngreso) as any,
            estados: [{
                tipo: 'ejecucion',
                fecha: new Date(),
                createdAt: new Date(),
                createdBy: this.informeIngreso.profesional
            }],
            estadoActual: {
                tipo: 'ejecucion',
                fecha: new Date()
            },
            createdAt: new Date(),
            createdBy: {
                id: this.informeIngreso.profesional.id,
                nombreCompleto: this.informeIngreso.profesional.nombre + ' ' + this.informeIngreso.profesional.apellido,
                nombre: this.informeIngreso.profesional.nombre,
                apellido: this.informeIngreso.profesional.apellido,
                username: this.informeIngreso.profesional.documento,
                documento: this.informeIngreso.profesional.documento,
                organizacion: this.auth.organizacion
            }
        };

        return nuevoInforme;
    }


    // Crea o actualiza una prestación de internación
    completarIngreso(paciente) {
        if (!this.prestacion) {
            // creamos la prestacion de internacion y agregamos el registro de ingreso
            const nuevaPrestacion = this.datosBasicosPrestacion();
            this.servicioPrestacion.post(nuevaPrestacion).pipe(
                switchMap(prestacion => {
                    return this.internacionResumenService.update(this.cama.idInternacion, { idPrestacion: prestacion.id });
                })
            ).subscribe(() => {
                this.saved.emit();
                this.disableButton = false;
                this.mapaCamasService.select(this.cama);
                this.plex.info('success', 'Registro completado con éxito');
            }, () => {
                this.plex.info('danger', 'ERROR: La prestación no pudo ser registrada');
            });
        } else {
            this.actualizarPrestacion(paciente);
        }
    }

    setFecha() {
        if (this.prestacion?.id || this.resumen?.id || this.informeEstadistica?._id) { // Si se trata de un movimiento (Paciente ya ingresado)
            this.checkEstadoCama();
            this.checkMovimientos();
        }

        this.mapaCamasService.setFecha(this.informeIngreso.fechaIngreso);
        if (!this.prestacion?.id && !this.resumen?.id && !this.informeEstadistica?._id) { // se trata de un ingreso nuevo
            // chequeamos estado de la cama

            this.mapaCamasService.snapshot$.subscribe(camas => {
                if (this.informeIngreso.fechaIngreso && this.cama) {
                    //  si para la nueva fecha la cama seleccionada se encuentra ocupada, anulamos la seleccion
                    const camaSeleccionada = camas.filter(cama => cama.id === this.cama.id)?.shift();

                    if (!camaSeleccionada || camaSeleccionada?.estado === 'ocupada') {
                        this.plex.toast('danger', 'La cama seleccionada no está disponible en la fecha indicada');
                        this.mapaCamasService.select(null);
                    }
                }
            });

        }
    }

    onType() {
        this.inProgress = true;
    }

    selectReadonly() {
        return this.capa !== 'estadistica' && this.capa !== 'estadistica-v2' && this.resumen?.id && this.poseeMovimientos;
    }

    /**
     *  Se debe controlar que:
        La cama este disponible en la fecha que la quiero usar,
        Y que no puede ser una fecha posterior al siguiente movimiento
     */
    checkMovimientos() {
        const HOY = moment().toDate();
        this.mapaCamasService.historial('internacion', this.fechaIngresoOriginal, HOY).subscribe(h => {
            const movimientoEncontrado = h.filter((s: ISnapshot) => {
                if (s.fecha.getTime() > this.fechaIngresoOriginal.getTime() && s.fecha.getTime() < this.informeIngreso.fechaIngreso?.getTime()) {
                    return s;
                }
            });
            if (movimientoEncontrado && movimientoEncontrado.length) {
                this.informeIngreso.fechaIngreso = new Date(this.fechaIngresoOriginal);
                this.plex.info('warning', 'No es posible realizar el cambio de fecha porque la internacion tiene movimientos previos a la fecha ingresada');
            }
        });
    }

    checkEstadoCama() {
        this.checkMovimientos();
        if (this.cama?.idCama) {
            this.mapaCamasService.get(this.informeIngreso.fechaIngreso, this.cama.id).subscribe((cama) => {
                if (cama && cama.estado !== 'disponible') {
                    const controlEstadistica = this.capa === 'estadistica' && cama.idInternacion !== this.cama?.idInternacion;
                    const controlEstadisticaV2 = this.resumen && cama.idInternacion !== this.resumen.id;
                    // como la cama esta ocupada, se controla que sea por la misma internación
                    if (!cama.idInternacion || controlEstadistica || controlEstadisticaV2) {
                        this.informeIngreso.fechaIngreso = new Date(this.fechaIngresoOriginal);
                        this.plex.info('warning', `No es posible realizar el cambio de fecha porque la cama ${this.cama.nombre.bold()} no se encuentra disponible`,
                            'Cama no disponible');
                        this.mapaCamasService.setFecha(this.informeIngreso.fechaIngreso);
                    }
                }
            });
        }
    }

    public prestacionFake;
    public elementoRUP: string;

    createFormularioDinamico(cama: ISnapshot, estado: any) {
        this.conceptObserverService.destroy();
        const molecula = estado.ingresos && estado.ingresos[cama.id as string];
        if (!molecula) {
            this.elementoRUP = null;
            this.prestacionFake = null;
            return;
        }

        this.elementoRUP = molecula;
        const elementoRUP = this.elementosRUPService.getById(molecula);

        this.prestacionFake = {
            paciente: this.paciente,
            solicitud: {
                tipoPrestacion: {},
                organizacion: { ...this.auth.organizacion },
                profesional: {}
            },
            ejecucion: {
                organizacion: { ...this.auth.organizacion },
                registros: [],
            }
        };

        for (const elementoRequerido of elementoRUP.requeridos) {
            const elementoRUP_ = this.elementosRUPService.buscarElemento(elementoRequerido.concepto, false);
            const nuevoRegistro = new IPrestacionRegistro(elementoRUP_, elementoRequerido.concepto, this.prestacionFake);
            this.prestacionFake.ejecucion.registros.push(nuevoRegistro);
        }
    }

    /**
     * Retorna true si la prestacion de internación es censable.
     * Una internación es cesable unicamente si posee flag 'esCensable'
     * y el mismo posee valor true
     */
    public get esInternacionCensable() {
        if (this.capa === 'estadistica') {
            return this.informeIngreso?.esCensable === true;
        }
        const reg = this.prestacion?.ejecucion.registros[0];
        if (reg) {
            return ('esCensable' in reg) && reg.esCensable === true;
        }
        return false;
    }

    /**
     * Retorna true si la prestacion de internación es censable.
     * Una internación es 'no censable' unicamente si posee flag 'esCensable'
     * y el mismo posee valor false
     */
    public get esInternacionNoCensable() {
        if (this.capa === 'estadistica') {
            return this.informeIngreso?.esCensable === false;
        }
        const reg = this.prestacion?.ejecucion.registros[0];
        if (reg) {
            return ('esCensable' in reg) && reg.esCensable === false;
        }
        return false;
    }

    /**
     * Se marca una internación como 'censable' seteando el flag 'esCensable'
     * en valor true.
     * Se desmarca una internación como 'censable' eliminando el flag 'esCensable'
     */
    togglePrestacionCensable() {
        if (this.capa === 'estadistica') {
            if ('esCensable' in this.informeIngreso) {
                delete this.informeIngreso.esCensable;
            } else {
                this.informeIngreso.esCensable = true;
            }
            return;
        }
        const reg: any = this.prestacion?.ejecucion?.registros?.[0];
        if (!reg) {
            return;
        }
        if ('esCensable' in reg) {
            delete reg.esCensable;
        } else {
            reg.esCensable = true;
        }
    }

    /**
     * Se marca una internación como 'no censable' seteando el flag 'esCensable'
     * en valor false.
     * Se desmarca una internación como 'no censable' eliminando el flag 'esCensable'
     */
    togglePrestacionNoCensable() {
        if (this.capa === 'estadistica') {
            if ('esCensable' in this.informeIngreso) {
                delete this.informeIngreso.esCensable;
            } else {
                this.informeIngreso.esCensable = false;
            }
            return;
        }
        const reg: any = this.prestacion?.ejecucion?.registros?.[0];
        if (!reg) {
            return;
        }
        if ('esCensable' in reg) {
            delete reg.esCensable;
        } else {
            reg.esCensable = false;
        }
    }

    public setFinanciador(financiador) {
        this.financiador = financiador;
    }
    onAsociadoChange(asociado: any) {
        this.informeIngreso.asociado = asociado;
        this.changeTipoObraSocial();
        if (asociado?.id === 'Plan de salud privado o Mutual' || asociado === 'Plan de salud privado o Mutual') {
            this.selectedOS = true;
        } else {
            this.selectedOS = false;
        }
        this.edicionFinanciador = true;
    }


    onFinanciadorChange(financiador: any) {
        this.financiador = financiador;
        if (!this.informeIngreso.cobertura) {
            this.informeIngreso.cobertura = { tipo: null, obraSocial: null };
        }
        this.informeIngreso.cobertura.obraSocial = financiador;
    }
}
