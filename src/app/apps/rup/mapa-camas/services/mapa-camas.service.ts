import { Auth } from '@andes/auth';
import { cache, notNull } from '@andes/shared';
import { Injectable } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable, of, timer } from 'rxjs';
import { catchError, map, multicast, pluck, startWith, switchMap } from 'rxjs/operators';
import { IPaciente } from '../../../../core/mpi/interfaces/IPaciente';
import { PacienteService } from '../../../../core/mpi/services/paciente.service';
import { ISectores } from '../../../../interfaces/IOrganizacion';
import { IPrestacion } from '../../../../modules/rup/interfaces/prestacion.interface';
import { ISnomedConcept } from '../../../../modules/rup/interfaces/snomed-concept.interface';
import { PrestacionesService } from '../../../../modules/rup/services/prestaciones.service';
import { ConceptosTurneablesService } from '../../../../services/conceptos-turneables.service';
import { IMAQEstado, IMAQRelacion, IMaquinaEstados } from '../interfaces/IMaquinaEstados';
import { ISnapshot } from '../interfaces/ISnapshot';
import { MapaCamaListadoColumns } from '../interfaces/mapa-camas.internface';
import { SalaComunService } from '../views/sala-comun/sala-comun.service';
import { MapaCamasHTTP } from './mapa-camas.http';
import { MaquinaEstadosHTTP } from './maquina-estados.http';
import { InternacionResumenHTTP, IResumenInternacion } from './resumen-internacion.http';
import { PermisosMapaCamasService } from '../services/permisos-mapa-camas.service';
import moment from 'moment';
import { InformeEstadisticaService } from 'src/app/modules/rup/services/informe-estadistica.service';
import { IInformeEstadistica } from 'src/app/modules/rup/interfaces/informe-estadistica.interface';
@Injectable()
export class MapaCamasService {
    public timer$;
    public fechaMax$;

    public sortBy = new BehaviorSubject<string>(null);
    public sortOrder = new BehaviorSubject<string>(null);
    public loading = new BehaviorSubject<boolean>(null);
    public ambito2 = new BehaviorSubject<string>(null);
    public capa2 = new BehaviorSubject<string>(null);
    public fecha2 = new BehaviorSubject<Date>(null);
    private organizacion2 = new BehaviorSubject<string>(null);
    public unidadOrganizativaSelected = new BehaviorSubject<ISnomedConcept>(null);
    public sectorSelected = new BehaviorSubject<ISectores>(null);
    public tipoCamaSelected = new BehaviorSubject<ISnomedConcept>(null);
    public esCensable = new BehaviorSubject<any>(null);
    public pacienteText = new BehaviorSubject<string>(null);
    public estadoSelected = new BehaviorSubject<string>(null);
    public equipamientoSelected = new BehaviorSubject<ISnomedConcept[]>(null);
    public mostrarTodasCamas = new BehaviorSubject<boolean>(false);
    public censableSelected = new BehaviorSubject<any>(null);

    public pacienteAux = new BehaviorSubject<any>({} as any);

    public selectedCama = new BehaviorSubject<ISnapshot>({} as any);

    public view = new BehaviorSubject<'mapa-camas' | 'listado-internacion' | 'mapa-recursos'>('mapa-camas');

    public prestacion$: Observable<IPrestacion>;
    public informeEstadistica$: Observable<IInformeEstadistica>;

    public selectedPrestacion = new BehaviorSubject<IPrestacion>({ id: null } as any);
    public selectedInformeEstadistica = new BehaviorSubject<IInformeEstadistica>({ id: null } as any);

    public camaSelectedSegunView$: Observable<ISnapshot>;

    public maquinaDeEstado$: Observable<IMaquinaEstados>;
    private actualizarMaquinaEstados = new BehaviorSubject<void>(undefined);

    public estado$: Observable<IMAQEstado[]>;
    public relaciones$: Observable<IMAQRelacion[]>;

    public snapshot$: Observable<ISnapshot[]>;
    public snapshotFiltrado$: Observable<ISnapshot[]>;
    public snapshotOrdenado$: Observable<ISnapshot[]>;

    public resumenInternacion$: Observable<IResumenInternacion>;
    public selectedResumen = new BehaviorSubject<IResumenInternacion>({ id: null } as any);

    public fechaActual$: Observable<Date>;

    public columnsMapa = new BehaviorSubject<MapaCamaListadoColumns>({} as any);

    public mainView = new BehaviorSubject<any>('principal');

    public ambito: string;
    public capa: string;
    public fecha: Date;
    public permisos: string[];
    public esProfesional = this.auth.profesional;

    /**
     * Listado de movimientos de la internacion seleccionada
     */
    public historialInternacion$: Observable<ISnapshot[]>;

    constructor(
        private camasHTTP: MapaCamasHTTP,
        private prestacionService: PrestacionesService,
        private informeEstadisticaService: InformeEstadisticaService,
        private pacienteService: PacienteService,
        private maquinaEstadosHTTP: MaquinaEstadosHTTP,
        private salaComunService: SalaComunService,
        private internacionResumenHTTP: InternacionResumenHTTP,
        private conceptosTurneablesService: ConceptosTurneablesService,
        public auth: Auth,
        public permisosMapaCamasService: PermisosMapaCamasService
    ) {
        this.maquinaDeEstado$ = combineLatest([
            this.ambito2,
            this.capa2,
            this.organizacion2,
            this.actualizarMaquinaEstados
        ]).pipe(
            switchMap(([ambito, capa, organizacion]) => {
                return this.maquinaEstadosHTTP.getOne(ambito, capa, organizacion);
            }),
            cache()
        );
        this.estado$ = this.maquinaDeEstado$.pipe(pluck('estados'));
        this.relaciones$ = this.maquinaDeEstado$.pipe(pluck('relaciones'));

        this.snapshot$ = combineLatest([
            this.ambito2,
            this.capa2,
            this.fecha2
        ]).pipe(
            switchMap(([ambito, capa, fecha]) => {
                return this.camasHTTP.snapshot(ambito, capa, fecha, null, null, null, this.organizacion2.getValue()).pipe(
                    map(snapshot => [snapshot, fecha])
                );
            }),
            map(([snapshot, fecha]: [ISnapshot[], Date]) => {
                snapshot = snapshot.filter(snap => snap && snap.estado !== 'inactiva');
                snapshot.forEach((snap) => {
                    const sectores = Array.isArray(snap.sectores) ? snap.sectores : [];
                    snap.sectores = sectores;
                    let sector = '';
                    let nombreSectores = '';
                    const sectorName = [...sectores].reverse().map(s => s.nombre).join(', ');
                    const arraySectores = [];
                    sectores.forEach(s => {
                        sector = sector + s.nombre + ' - ';
                        nombreSectores = sector.slice(0, -3);
                        arraySectores.push(nombreSectores);
                    });
                    (snap as any).sectorName = sectorName;
                    (snap as any).jerarquiaSectores = arraySectores;

                    snap._key = snap.id + '-' + snap.idInternacion;

                    if (snap.fechaIngreso && snap.estado === 'ocupada') {
                        snap.diaEstada = this.calcularDiasEstada(snap.fechaIngreso, fecha);
                    } else {
                        snap.diaEstada = 0;
                    }
                });
                const getUnidad = (snap: ISnapshot) => String(snap.unidadOrganizativa?.term || '');
                const getUltimoSector = (snap: ISnapshot) => {
                    const sectores = Array.isArray(snap.sectores) ? snap.sectores : [];
                    return sectores.length ? String(sectores[sectores.length - 1]?.nombre || '') : '';
                };
                const getNombre = (snap: ISnapshot) => String(snap.nombre || '');
                return snapshot.sort((a, b) =>
                    getUnidad(a).localeCompare(getUnidad(b)) ||
                    getUltimoSector(a).localeCompare(getUltimoSector(b)) ||
                    getNombre(a).localeCompare(getNombre(b))
                );
            }),
            cache()
        );

        this.snapshotFiltrado$ = combineLatest([
            this.snapshot$,
            this.pacienteText,
            this.unidadOrganizativaSelected,
            this.sectorSelected,
            this.tipoCamaSelected,
            this.esCensable,
            this.estadoSelected,
            this.equipamientoSelected
        ]).pipe(
            map(([camas, paciente, unidadOrganizativa, sector, tipoCama, esCensable, estado, equipamiento]) =>
                this.filtrarSnapshot(camas, paciente, unidadOrganizativa, sector, tipoCama, esCensable, estado, equipamiento)
            )
        );

        this.snapshotOrdenado$ = combineLatest([
            this.snapshotFiltrado$,
            this.sortBy,
            this.sortOrder
        ]).pipe(
            map(([camas, sortBy, sortOrder]) =>
                this.sortSnapshots(camas, sortBy, sortOrder)
            )
        );

        // Devuelve la prestación que contiene el informe de ingreso
        this.prestacion$ = combineLatest([
            this.selectedPrestacion,
            this.selectedInformeEstadistica,
            this.selectedCama,
            this.view,
            this.capa2
        ]).pipe(
            switchMap(([selectedPrestacion, informeEstadistica, cama, view, capa]) => {
                // Estadística usa informes estadísticos, el resto de las capas usa prestaciones.
                const prestacion = capa === 'estadistica' ? informeEstadistica : selectedPrestacion;
                if (view === 'listado-internacion') {
                    // estadistica || estadistica-v2 (listadoInternacion || listadoInternacionUnificado)
                    if (prestacion?.id) {
                        // capa estadistica-v2 podria no tener prestacion
                        return this.prestacionService.getById(prestacion.id, { showError: false });
                    }
                    return of(null);
                }
                // mapa de camas
                if (!cama.idInternacion) {
                    return of(null);
                }
                if (capa === 'estadistica') {
                    return of(null);
                }
                return this.internacionResumenHTTP.get(cama.idInternacion).pipe(
                    switchMap(internacionResumen => {
                        if (internacionResumen.idPrestacion) {
                            return this.prestacionService.getById((internacionResumen.idPrestacion as string), { showError: false });
                        }
                        return of(null);
                    })
                );
            }),
            catchError(() => of(null)),
            cache()
        );


        this.resumenInternacion$ = combineLatest([
            this.selectedCama,
            this.ambito2,
            this.capa2
        ]).pipe(
            switchMap(([cama, , capa]) => {
                if (capa === 'estadistica') {
                    return of(null);
                }
                if (cama?.idInternacion) {
                    // mapa de camas
                    return this.internacionResumenHTTP.get(cama.idInternacion);
                }
                // listado de internacion
                return of(this.selectedResumen.getValue());
            }),
            catchError(() => of(null)),
            cache()
        ) as Observable<IResumenInternacion>;

        this.informeEstadistica$ = combineLatest([
            this.selectedInformeEstadistica,
            this.selectedCama,
            this.view,
            this.capa2
        ]).pipe(
            switchMap(([informe, cama, view, capa]) => {

                if (view === 'listado-internacion') {
                    if (informe?.id) {
                        return of(informe);
                    }

                    const pacienteId = cama?.paciente?.id;
                    if (pacienteId) {
                        return this.informeEstadisticaService.get({ idPaciente: pacienteId }).pipe(
                            map(informes => informes?.[0] || null)
                        );
                    }

                    return of(null);
                }

                if (!cama?.idInternacion) {
                    return of(null);
                }

                if (capa === 'estadistica') {
                    return this.internacionResumenHTTP.get(cama.idInternacion).pipe(
                        switchMap(resumen => {
                            const informeSeleccionado = informe?.paciente?.id === cama.paciente?.id
                                ? informe?.id
                                : null;
                            const idInforme = resumen?.idInformeEstadistica || informeSeleccionado;

                            if (idInforme) {
                                return this.informeEstadisticaService.getById(idInforme, { showError: false });
                            }

                            return this.informeEstadisticaService.get({ idPaciente: cama.paciente?.id }).pipe(
                                map(informes => informes?.[0] || null)
                            );
                        })
                    );
                }

                return of(null);
            }),
            catchError(() => {
                return of(null);
            }),
            cache()
        );


        this.camaSelectedSegunView$ = this.view.pipe(
            switchMap(view => {
                if (view === 'mapa-camas') {
                    return this.selectedCama;
                }
                // Para conseguir la cama de la internación desde el listado
                return combineLatest([
                    this.selectedPrestacion,
                    this.selectedInformeEstadistica,
                    this.selectedResumen
                ]).pipe(
                    switchMap(([prestacion, informeEstadistica, resumen]) => {
                        const seleccion = this.capa === 'estadistica' ? informeEstadistica : prestacion;
                        const internacion = {
                            id: this.capa === 'estadistica'
                                ? (seleccion?.id || resumen?.id || resumen?._id)
                                : (resumen?.id || resumen?._id),
                            fecha: this.fecha
                        };
                        return this.camasHTTP.snapshot(this.ambito, this.capa, internacion.fecha, internacion.id).pipe(
                            map(snap => {
                                if (snap.length) {
                                    snap = snap.filter(sn => sn.idInternacion && sn.idInternacion === internacion.id);
                                }
                                return snap[0];
                            }),
                            cache()
                        );
                    })
                );
            })
        );

        this.historialInternacion$ = this.historial('internacion', null).pipe(
            map((historial: ISnapshot[]) => {
                return historial.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());
            }),
            multicast(
                () => new BehaviorSubject([])
            )
        );
        (this.historialInternacion$ as any).connect();

        const proximoMinuto = moment().add(1, 'minute').startOf('minute');
        const segundosAPoxMin = proximoMinuto.diff(moment());
        this.fechaActual$ = timer(segundosAPoxMin, 60000).pipe(
            startWith(0),
            map(() => moment().endOf('minute').toDate()),
        );
    }

    resetView() {
        this.mainView.next('principal');
    }

    isLoading(event) {
        this.loading.next(event);
    }

    getEstadoCama(cama: ISnapshot) {
        return this.estado$.pipe(
            map(estados => {
                return estados.filter(est => cama.estado === est.key)[0];
            })
        );
    }

    /**
     * Dado el estado actual de una cama, retorna los posibles estados finales segun las acciones
     * que pueden ser llevadas a cabo en su estado actual
     */
    private getEstadosRelacionesCama(cama: ISnapshot, estados: IMAQEstado[], relaciones: IMAQRelacion[]) {
        const relacionesPosibles = [];
        const estadoCama = estados.filter(est => cama.estado === est.key)[0];

        if (estadoCama) {
            estados.map(est => relaciones.map(rel => {
                if (estadoCama.key === rel.origen) {
                    if (est.key === rel.destino && rel.destino !== 'inactiva') {
                        relacionesPosibles.push(rel);
                    }
                }
            }));
        }
        return relacionesPosibles;
    }

    getRelacionesPosibles(cama: ISnapshot) {
        return combineLatest([this.estado$, this.relaciones$]).pipe(
            map(([estados, relaciones]) => {
                return this.getEstadosRelacionesCama(cama, estados, relaciones);
            })
        );
    }

    private getCamasDisponiblesCama(camas: ISnapshot[], cama: ISnapshot) {
        const camasMismaUO = [];
        const camasDistintaUO = [];
        if (cama?.id) {
            camas.map(c => {
                if (c.sala || c.estado === 'disponible') {
                    if (c.id !== cama.id) {
                        if (c.unidadOrganizativa.conceptId === cama.unidadOrganizativa.conceptId) {
                            camasMismaUO.push(c);
                        } else {
                            camasDistintaUO.push(c);
                        }
                    }
                }
            });
        }
        return { camasMismaUO, camasDistintaUO };
    }

    getCamasDisponibles(cama: ISnapshot) {
        return this.snapshot$.pipe(
            map((camas) => {
                return this.getCamasDisponiblesCama(camas, cama);
            })
        );
    }

    setAmbito(ambito: string) {
        this.ambito2.next(ambito);
        this.ambito = ambito;
    }

    setCapa(capa: string) {
        this.esCensable.next(null);
        this.mostrarTodasCamas.next(false);
        this.censableSelected.next(null);
        this.capa2.next(capa);
        this.capa = capa;
    }

    setOrganizacion(organizacion: string) {
        this.organizacion2.next(organizacion);
    }

    setFecha(fecha: Date) {
        this.fecha2.next(fecha);
        this.fecha = fecha;
    }

    setView(view: 'mapa-camas' | 'listado-internacion' | 'mapa-recursos') {
        this.view.next(view);
    }

    select(cama: ISnapshot) {
        if (!cama) {
            return this.selectedCama.next({ idCama: null } as any);
        }
        this.selectedCama.next(cama);
    }

    selectPrestacion(prestacion: IPrestacion) {
        if (!prestacion) {
            return this.selectedPrestacion.next({ id: null } as any);
        }
        this.selectedPrestacion.next(prestacion);
    }

    refrescarMaquinaEstados() {
        this.actualizarMaquinaEstados.next();
    }
    selectInformeEstadistica(informe: IInformeEstadistica) {
        if (!informe) {
            return this.selectedInformeEstadistica.next({ id: null } as any);
        }

        this.selectedInformeEstadistica.next(informe);

    }


    selectResumen(resumen: IResumenInternacion) {
        if (!resumen) {
            return this.selectedResumen.next({ id: null } as any);
        }
        this.selectedResumen.next(resumen);
    }

    filtrarSnapshot(camas: ISnapshot[], paciente: string, unidadOrganizativa: ISnomedConcept, sector: ISectores, tipoCama: ISnomedConcept, esCensable, estado, equipamiento: ISnomedConcept[]) {
        let camasFiltradas = camas;

        if (paciente) {
            camasFiltradas = camasFiltradas.filter((snap: ISnapshot) => snap.estado === 'ocupada');
            const esNumero = Number.isInteger(Number(paciente));
            if (esNumero) {
                camasFiltradas = camasFiltradas.filter((snap: ISnapshot) =>
                    snap.paciente.documento.includes(paciente) || snap.paciente.numeroIdentificacion?.includes(paciente));
            } else {
                camasFiltradas = camasFiltradas.filter((snap: ISnapshot) => (
                    snap.paciente.nombre.toLowerCase().includes(paciente.toLowerCase()) ||
                    snap.paciente.alias?.toLowerCase().includes(paciente.toLowerCase()) ||
                    snap.paciente.apellido.toLowerCase().includes(paciente.toLowerCase())
                ));
            }
        }

        if (unidadOrganizativa) {
            camasFiltradas = camasFiltradas.filter((snap: ISnapshot) => snap.unidadOrganizativa.conceptId === unidadOrganizativa.conceptId);
        }

        if (sector) {
            camasFiltradas = camasFiltradas.filter((snap: ISnapshot) => snap.jerarquiaSectores.some(sect => sect === sector.nombre));
        }

        if (tipoCama) {
            camasFiltradas = camasFiltradas.filter((snap: ISnapshot) => (snap.tipoCama && snap.tipoCama.conceptId === tipoCama.conceptId));
        }

        if (estado) {
            camasFiltradas = camasFiltradas.filter(snap => snap.estado === estado.estado);
        }

        if (equipamiento && equipamiento.length > 0) {
            camasFiltradas = camasFiltradas.filter(snap => !!snap.equipamiento).filter(snap => {
                return equipamiento.every(equip => {
                    return snap.equipamiento.some(e => e.conceptId === equip.conceptId);
                });
            });
        }

        camasFiltradas = this.capa2.getValue() !== 'medica' && (esCensable === 0 || esCensable === 1)
            ? camasFiltradas.filter(snap => snap.sala || (esCensable === 1 ? snap.esCensable : !snap.esCensable))
            : camasFiltradas;


        return camasFiltradas;
    }

    sortSnapshots(snapshots: ISnapshot[], sortBy: string, sortOrder: string) {
        if (sortOrder === 'asc') {
            snapshots = snapshots.reverse();
        } else {
            if (sortBy === 'cama') {
                snapshots = snapshots.sort((a, b) => a.nombre.localeCompare((b.nombre as string)));
            } else if (sortBy === 'unidadOrganizativa') {
                snapshots = snapshots.sort((a, b) => a.unidadOrganizativa.term.localeCompare(b.unidadOrganizativa.term));
            } else if (sortBy === 'estado') {
                snapshots = snapshots.sort((a, b) => a.estado.localeCompare((b.estado as string)));
            } else if (sortBy === 'paciente') {
                snapshots = snapshots.sort((a, b) => (!a.paciente) ? 1 : (!b.paciente) ? -1 : a.paciente.apellido.localeCompare((b.paciente.apellido as string)));
            } else if (sortBy === 'diasEstada') {
                snapshots = snapshots.sort((a, b) => {
                    if (a.fechaIngreso) {
                        if (b.fechaIngreso) {
                            return a.diaEstada - b.diaEstada;
                        } else {
                            return 1;
                        }
                    }
                    return -1;
                });
            } else if (sortBy === 'fechaIngreso') {
                snapshots = snapshots.sort((a, b) => {
                    if (!a.fechaIngreso) {
                        return -1;
                    }
                    if (!b.fechaIngreso) {
                        return 1;
                    }
                    return a.fechaIngreso.getTime() - b.fechaIngreso.getTime();
                });
            } else if (sortBy === 'fechaMovimiento') {
                snapshots = snapshots.sort((a, b) => a.fecha.getTime() - b.fecha.getTime());
            } else if (sortBy === 'usuario') {
                snapshots = snapshots.sort((a, b) => {
                    const compareApellido = a.createdBy.apellido.localeCompare((b.createdBy.apellido as string));
                    return (compareApellido !== 0) ? compareApellido : a.createdBy.nombre.localeCompare((b.createdBy.nombre as string));
                });
            } else if (sortBy === 'sector') {
                snapshots = snapshots.sort((a, b) => {
                    const sectorA = Array.isArray(a.sectores) && a.sectores.length ? String(a.sectores[0]?.nombre || '') : '';
                    const sectorB = Array.isArray(b.sectores) && b.sectores.length ? String(b.sectores[0]?.nombre || '') : '';
                    return sectorA.localeCompare(sectorB);
                });
            } else if (sortBy === 'documento') {
                snapshots = snapshots.sort((a, b) => (!a.paciente) ? 1 : (!b.paciente) ? -1 : a.paciente.documento.localeCompare((b.paciente.documento as string)));
            } else if (sortBy === 'sexo') {
                snapshots = snapshots.sort((a, b) => (!a.paciente) ? 1 : (!b.paciente) ? -1 : a.paciente.sexo.localeCompare((b.paciente.sexo as string)));
            } else if (sortBy === 'prioridad') {
                snapshots = snapshots.sort((a, b) => (a.prioridad?.id || -10) - (b.prioridad?.id || -10));
            } else if (sortBy === 'guardia') {
                snapshots = snapshots.sort((a, b) => {
                    const dateA = a.fechaAtencion || a.fechaIngreso;
                    const dateB = b.fechaAtencion || b.fechaIngreso;
                    if (!dateA) {
                        return -1;
                    } else if (!dateB) {
                        return 1;
                    } else {
                        return dateA.getTime() - dateB.getTime();
                    }
                });
            }
        }

        return snapshots;
    }

    filtrarListaInternacion(listaInternacion: IPrestacion[], documento: string, apellido: string, estado: string) {
        let listaInternacionFiltrada = listaInternacion;

        if (documento) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) => internacion.paciente.documento.toLowerCase().includes(documento.toLowerCase())
                || internacion.paciente.numeroIdentificacion.toLowerCase().includes(documento.toLowerCase()));
        }

        if (apellido) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) => internacion.paciente.apellido.toLowerCase().includes(apellido.toLowerCase()));
        }

        if (estado) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) =>
                internacion.estados[internacion.estados.length - 1].tipo === estado
            );
        }

        return listaInternacionFiltrada;
    }

    filtrarInformesEstadistica(
        listaInformes: IInformeEstadistica[],
        documento?: string,
        apellido?: string,
        estado?: string
    ): IInformeEstadistica[] {
        let listaFiltrada = listaInformes;

        if (documento) {
            const doc = documento.toLowerCase();
            listaFiltrada = listaFiltrada.filter((informe: IInformeEstadistica) =>
                informe.paciente?.documento?.toLowerCase().includes(doc) ||
                informe.paciente?.numeroIdentificacion?.toLowerCase().includes(doc)
            );
        }

        if (apellido) {
            const ape = apellido.toLowerCase();
            listaFiltrada = listaFiltrada.filter((informe: IInformeEstadistica) =>
                informe.paciente?.apellido?.toLowerCase().includes(ape)
            );
        }

        if (estado) {
            listaFiltrada = listaFiltrada.filter((informe: IInformeEstadistica) =>
                informe.estadoActual?.tipo === estado
            );
        }

        return listaFiltrada;
    }

    snapshot(fecha, idInternacion = null, ambito: string = null, capa: string = null, estado: string = null): Observable<ISnapshot[]> {
        ambito = ambito || this.ambito;
        capa = capa || this.capa;

        return this.camasHTTP.snapshot(ambito, capa, fecha, idInternacion, estado) as any;
    }

    historial(type: 'cama' | 'internacion', desde: Date, hasta: Date = null, cama: ISnapshot = null): Observable<ISnapshot[]> {
        if (!desde) {
            desde = moment().subtract(12, 'months').toDate();
        }
        return combineLatest([
            this.ambito2,
            this.capa2,
            this.selectedCama,
            this.selectedPrestacion,
            this.selectedInformeEstadistica,
            this.selectedResumen,
            this.view
        ]).pipe(
            switchMap(([ambito, capa, selectedCama, selectedPrestacion, selectedInformeEstadistica, selectedResumen, view]) => {
                const seleccion = capa === 'estadistica' ? selectedInformeEstadistica : selectedPrestacion;
                hasta = hasta || new Date();
                if (type === 'cama') {
                    return this.camasHTTP.historial(ambito, capa, desde, hasta, { idCama: cama ? cama.idCama : selectedCama.idCama });

                } else if (type === 'internacion') {
                    if (view === 'mapa-camas' && selectedCama.idInternacion) {
                        return this.camasHTTP.historialInternacion(ambito, capa, desde, hasta, selectedCama.idInternacion);

                    } else if (view === 'listado-internacion') {
                        if (!desde) {
                            desde = capa === 'estadistica'
                                ? (selectedInformeEstadistica?.informeIngreso?.fechaIngreso || selectedResumen?.fechaIngreso)
                                : ((seleccion as IPrestacion)?.solicitud?.fecha || selectedResumen?.fechaIngreso);
                        }
                        if ((capa === 'estadistica' || capa === 'estadistica-v2') && selectedInformeEstadistica?.id) {
                            desde = [desde, selectedInformeEstadistica.informeIngreso.fechaIngreso].sort((a, b) => moment(a).diff(moment(b)))[0];
                            return this.camasHTTP.historialInternacion(ambito, capa, desde, hasta, selectedInformeEstadistica.id);
                        }
                        if (selectedResumen._id) {
                            desde = [desde, selectedResumen.fechaIngreso].sort((a, b) => moment(a).diff(moment(b)))[0];
                            return this.camasHTTP.historialInternacion(ambito, capa, desde, hasta, selectedResumen._id);
                        }
                        if (selectedCama.idInternacion) {
                            return this.camasHTTP.historialInternacion(ambito, capa, desde, hasta, selectedCama.idInternacion);
                        }
                    }
                    return of([]);
                }
            }),
            catchError(() => of([]))
        );
    }

    get(fecha, idCama): Observable<ISnapshot> {
        return this.camasHTTP.get(this.ambito, this.capa, fecha, idCama);
    }

    save(data, fecha, esMovimiento = true): Observable<any> {
        if (!data.sala) {
            data.esMovimiento = esMovimiento;
            return this.camasHTTP.updateEstados(this.ambito, this.capa, fecha, data);
        } else {
            if (data.estado === 'ocupada') {
                return this.salaComunService.ingresarPaciente(data, fecha);
            } else {
                return this.salaComunService.egresarPaciente(data, fecha);
            }
        }
    }

    changeTime(cama, fechaOriginal, nuevaFecha, idInternacion, ambito: string = null, capa: string = null) {
        ambito = ambito || this.ambito;
        capa = capa || this.capa;
        return this.camasHTTP.changeTime(ambito, capa, cama, idInternacion, fechaOriginal, nuevaFecha);
    }

    censoDiario(fecha, unidadOrganizativa): Observable<any[]> {
        return this.camasHTTP.censoDiario(fecha, unidadOrganizativa);
    }

    listaEspera(ambito: string, capa: string): Observable<any[]> {
        ambito = ambito || this.ambito;
        capa = capa || this.capa;
        return this.camasHTTP.listaEspera(ambito, capa);
    }

    censoMensual(fechaDesde, fechaHasta, unidadOrganizativa): Observable<any[]> {
        return this.camasHTTP.censoMensual(fechaDesde, fechaHasta, unidadOrganizativa);
    }

    calcularEdad(fechaNacimiento: Date, fechaCalculo: Date): any {
        let edad: any;
        const fechaActual: Date = fechaCalculo ? fechaCalculo : new Date();
        const fechaNac = moment(fechaNacimiento, 'YYYY-MM-DD HH:mm:ss');
        const fechaAct = moment(fechaActual, 'YYYY-MM-DD HH:mm:ss');
        const difDias = fechaAct.diff(fechaNac, 'd'); // Diferencia en días
        const difAnios = Math.floor(difDias / 365.25);
        const difMeses = Math.floor(difDias / 30.4375);
        const difHs = fechaAct.diff(fechaNac, 'h'); // Diferencia en horas
        const difMn = fechaAct.diff(fechaNac, 'm'); // Diferencia en minutos

        if (difAnios !== 0) {
            edad = {
                valor: difAnios,
                unidad: 'año/s'
            };
        } else if (difMeses !== 0) {
            edad = {
                valor: difMeses,
                unidad: 'mes/es'
            };
        } else if (difDias !== 0) {
            edad = {
                valor: difDias,
                unidad: 'día/s'
            };
        } else if (difHs !== 0) {
            edad = {
                valor: difHs,
                unidad: 'hora/s'
            };
        } else if (difMn !== 0) {
            edad = {
                valor: difMn,
                unidad: 'minuto/s'
            };
        }

        return (String(edad.valor) + ' ' + edad.unidad);
    }

    private paciente$: { [key: string]: Observable<IPaciente> } = {};
    getPaciente(paciente, _startWith = true) {
        if (!this.paciente$[paciente.id]) {
            this.paciente$[paciente.id] = this.pacienteService.getById(paciente.id).pipe(
                _startWith ? startWith(paciente) : map(res => res)
            );
        }
        return this.paciente$[paciente.id];
    }


    prestacionesPermitidas(cama: Observable<ISnapshot>) {
        const conceptosTurneables$ = this.conceptosTurneablesService.getAll().pipe(
            map((ct) => {
                const tipoPrestacionPermisos = this.auth.getPermissions('rup:tipoPrestacion:?');
                return ct.filter(c => {
                    return c.ambito?.includes('internacion') && tipoPrestacionPermisos.includes(c.id as string);
                });
            })
        );

        const unidadOrganizativa$ = cama.pipe(
            pluck('unidadOrganizativa')
        );
        const estadoCama$ = cama.pipe(
            switchMap(_cama => this.getEstadoCama(_cama)),
            notNull(),
            map(({ checkRupTiposPrestacion, acciones }) => ({ checkRupTiposPrestacion, acciones }))
        );

        return combineLatest([
            conceptosTurneables$,
            estadoCama$,
            unidadOrganizativa$,
        ]).pipe(
            map(([conceptosTurneables, estadoCama, uo]) => {
                if (!uo) {
                    return [];
                }
                const registros = estadoCama?.acciones.filter(acc => acc.tipo === 'nuevo-registro');
                const filteredRegistros = registros.filter((registro) => {
                    const { unidadOrganizativa } = registro.parametros;
                    if (unidadOrganizativa.length === 0 || unidadOrganizativa[0] === null) {
                        return true;
                    }
                    const isExclude = unidadOrganizativa[0]?.startsWith('!');
                    if (!isExclude) {
                        return unidadOrganizativa.includes(uo.conceptId);
                    } else {
                        return !unidadOrganizativa.map(s => s.substr(1)).includes(uo.conceptId);
                    }
                });

                if (estadoCama?.checkRupTiposPrestacion && Array.isArray(conceptosTurneables)) {
                    const ct = conceptosTurneables.map((ct) => {
                        return {
                            tipo: 'nuevo-registro',
                            label: ct.fsn,
                            parametros: {
                                concepto: ct,
                            }
                        };
                    });
                    return [
                        ...filteredRegistros,
                        ...ct
                    ];
                } else {
                    return filteredRegistros;
                }

            })
        );
    }

    calcularDiasEstada(fechaDesde, fechaHasta?) {
        /*  Si la fecha de egreso es el mismo día del ingreso -> debe mostrar 1 día de estada
            Si la fecha de egreso es al otro día del ingreso, no importa la hora -> debe mostrar 1 día de estada
            Si la fecha de egreso es posterior a los dos casos anteriores -> debe mostrar la diferencia de días */
        const dateDif = moment(fechaHasta).endOf('day').diff(moment(fechaDesde).startOf('day'), 'days');
        const diasEstada = dateDif === 0 ? 1 : dateDif;
        return diasEstada;
    }

    controlRegistros() {
        return this.prestacionesPermitidas(this.selectedCama).pipe(map(prestacion =>
            (prestacion?.length && this.permisosMapaCamasService.registros && this.esProfesional && this.capa !== 'farmaceutica') ? true : false));
    }
}
