import moment from 'moment';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Plex } from '@andes/plex';
import { Auth } from '@andes/auth';
import { Observable, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { snomedIngreso, snomedEgreso } from '../../constantes-internacion';
import { PrestacionesService } from '../../../../../modules/rup/services/prestaciones.service';
import { IPrestacion } from '../../../../../modules/rup/interfaces/prestacion.interface';
import { MapaCamasService } from '../../services/mapa-camas.service';
import { ListadoInternacionService } from './listado-internacion.service';
import { IngresoPacienteService } from '../../sidebar/ingreso/ingreso-paciente-workflow/ingreso-paciente-workflow.service';
import { PermisosMapaCamasService } from '../../services/permisos-mapa-camas.service';
import { InformeEstadisticaService } from 'src/app/modules/rup/services/informe-estadistica.service';
import { IInformeEstadistica } from 'src/app/modules/rup/interfaces/informe-estadistica.interface';

@Component({
    selector: 'app-internacion-listado',
    templateUrl: './listado-internacion.component.html',
})
export class InternacionListadoComponent implements OnInit, OnDestroy {

    // La capa estadística trabaja con informes estadísticos, el resto de las capas siguen usando prestaciones.
    public esEstadistica = false;

    listaInternacion$: Observable<IPrestacion[] | IInformeEstadistica[]>;
    selectedPrestacion$: Observable<IPrestacion>;
    selectedInforme$: Observable<IInformeEstadistica>;

    get selected$(): Observable<IPrestacion | IInformeEstadistica> {
        return this.esEstadistica ? this.selectedInforme$ : this.selectedPrestacion$;
    }

    fechaIngresoHasta$ = this.listadoInternacionService.fechaIngresoHasta;
    mainView$ = this.mapaCamasService.mainView;

    public mostrar = 'datosInternacion';
    public cambiarUO = false;
    public puedeValidar = false;
    public puedeRomper = false;
    public romperValidacionVencida = false;
    private vencimientoSub: Subscription;
    public editando = false;
    public estaBuscando = false;

    public columns = [];

    private columnsPrestacion = [
        { // prioriza nombre autopercibido en caso de tener
            key: 'apellido-nombre',
            label: 'Apellido y nombre',
            sorteable: true,
            opcional: false,
            sort: (a, b) => {
                const aNombre = a.paciente.alias || a.paciente.nombre;
                const bNombre = b.paciente.alias || b.paciente.nombre;
                return (a.paciente.apellido + aNombre).localeCompare(b.paciente.apellido + bNombre);
            }
        },
        {
            key: 'documento',
            label: 'Documento',
            sorteable: true,
            opcional: false,
            sort: (a, b) => {
                const aDocumento = a.paciente.documento || a.paciente.numeroIdentificacion;
                const bDocumento = b.paciente.documento || b.paciente.numeroIdentificacion;
                return aDocumento.localeCompare(bDocumento);
            }
        },
        {
            key: 'diagnostico',
            label: 'Motivo Ingreso',
            sorteable: true,
            opcional: true,
            sort: (a: any, b: any) => {
                const nameA = a.ejecucion?.registros[0]?.valor?.informeIngreso?.motivo || '';
                const nameB = b.ejecucion?.registros[0]?.valor?.informeIngreso?.motivo || '';
                return nameA.localeCompare(nameB);
            }
        },
        {
            key: 'fechaIngreso',
            label: 'Fecha de ingreso',
            sorteable: true,
            opcional: false,
            sort: (a, b) => moment(this.devuelveFecha(a, 'ingreso')).diff(moment(this.devuelveFecha(b, 'ingreso')))
        },
        {
            key: 'fechaEgreso',
            label: 'Fecha de egreso',
            sorteable: true,
            opcional: false,
            sort: (a, b) => {
                let fecha1 = this.devuelveFecha(a, 'egreso');
                let fecha2 = this.devuelveFecha(b, 'egreso');
                if (fecha1) {
                    fecha1 = moment(fecha1);
                    if (fecha2) {
                        fecha2 = moment(fecha2);
                        return fecha1.diff(fecha2);
                    }
                    return 1;
                }
                return -1;
            }
        },
        {
            key: 'obraSocial',
            label: 'Obra social',
            sorteable: true,
            opcional: false,
            sort: (a, b) => {
                const p1 = a.paciente.obraSocial?.nombre || '';
                const p2 = b.paciente.obraSocial?.nombre || '';
                return p1.localeCompare(p2);
            }
        },
        {
            key: 'unidadOrganizativa',
            label: 'Unidad organizativa',
            sorteable: true,
            opcional: false,
            sort: (a, b) => a.unidadOrganizativa.term.localeCompare(b.unidadOrganizativa.term)
        },
        {
            key: 'estado',
            label: 'Estado',
            sorteable: true,
            opcional: false,
            sort: (a, b) => a.estadoActual.tipo.localeCompare(b.estadoActual.tipo)
        }
    ];

    private columnsInforme = [
        {
            key: 'apellido-nombre',
            label: 'Apellido y nombre',
            sorteable: true,
            opcional: false,
            sort: (a, b) => ((a.paciente?.apellido || '') + (a.paciente?.nombre || '')).localeCompare((b.paciente?.apellido || '') + (b.paciente?.nombre || ''))
        },
        {
            key: 'documento',
            label: 'Documento',
            sorteable: true,
            opcional: false,
            sort: (a, b) => (a.paciente?.documento || '').localeCompare(b.paciente?.documento || '')
        },
        {
            key: 'diagnostico',
            label: 'Motivo ingreso',
            sorteable: true,
            opcional: true,
            sort: (a, b) => (a.informeIngreso?.motivo || '').localeCompare(b.informeIngreso?.motivo || '')
        },
        {
            key: 'fechaIngreso',
            label: 'Fecha de ingreso',
            sorteable: true,
            opcional: false,
            sort: (a, b) => moment(a.informeIngreso?.fechaIngreso).diff(moment(b.informeIngreso?.fechaIngreso))
        },
        {
            key: 'fechaEgreso',
            label: 'Fecha de egreso',
            sorteable: true,
            opcional: false,
            sort: (a, b) => moment(a.informeEgreso?.fechaEgreso).diff(moment(b.informeEgreso?.fechaEgreso))
        },
        {
            key: 'obraSocial',
            label: 'Obra social',
            sorteable: true,
            opcional: false,
            sort: (a, b) => (a.informeIngreso?.cobertura?.obraSocial?.nombre || '').localeCompare(b.informeIngreso?.cobertura?.obraSocial?.nombre || '')
        },
        {
            key: 'unidadOrganizativa',
            label: 'Unidad organizativa',
            sorteable: true,
            opcional: false,
            sort: (a, b) => (a.unidadOrganizativa?.term || '').localeCompare(b.unidadOrganizativa?.term || '')
        },
        {
            key: 'estado',
            label: 'Estado',
            sorteable: true,
            opcional: false,
            sort: (a, b) => (a.estadoActual?.tipo || '').localeCompare(b.estadoActual?.tipo || '')
        }
    ];

    constructor(
        private plex: Plex,
        private location: Location,
        private prestacionService: PrestacionesService,
        private informeEstadisticaService: InformeEstadisticaService,
        public mapaCamasService: MapaCamasService,
        private listadoInternacionService: ListadoInternacionService,
        private ingresoPacienteService: IngresoPacienteService,
        private permisosMapaCamasService: PermisosMapaCamasService,
        private route: ActivatedRoute,
        private router: Router,
        private auth: Auth
    ) { }

    ngOnInit() {
        const capa = this.route.snapshot.paramMap.get('capa');
        this.esEstadistica = capa === 'estadistica';
        this.columns = this.esEstadistica ? this.columnsInforme : this.columnsPrestacion;

        const permisosInternacion = this.auth.getPermissions('internacion:rol:?');
        if (permisosInternacion.length >= 1 && (permisosInternacion.includes(capa) || permisosInternacion[0] === '*')) {
            this.mapaCamasService.setCapa(capa);
        } else {
            this.router.navigate(['/inicio']);
        }

        this.mapaCamasService.setAmbito('internacion');
        this.permisosMapaCamasService.setAmbito('internacion');
        this.mapaCamasService.setView('listado-internacion');
        this.mapaCamasService.select({ id: ' ' } as any);

        this.plex.updateTitle([
            { route: '/inicio', name: 'Andes' },
            { name: 'Internación' },
            { name: 'Listado de Internación' }
        ]);

        this.selectedPrestacion$ = this.mapaCamasService.selectedPrestacion.pipe(
            map(prestacion => {
                this.puedeValidar = false;
                this.puedeRomper = false;
                this.romperValidacionVencida = false;
                if (prestacion?.ejecucion?.registros[1] && prestacion.ejecucion.registros[1].valor?.InformeEgreso) {
                    const informeEgreso = prestacion.ejecucion.registros[1].valor.InformeEgreso;
                    this.puedeValidar = prestacion.estados[prestacion.estados.length - 1].tipo !== 'validada' &&
                        informeEgreso.fechaEgreso &&
                        informeEgreso.tipoEgreso &&
                        informeEgreso.diagnosticoPrincipal;
                    this.puedeRomper = prestacion.estados[prestacion.estados.length - 1].tipo === 'validada';
                }
                return prestacion;
            })
        );

        this.selectedInforme$ = this.mapaCamasService.selectedInformeEstadistica.pipe(
            map((informe: IInformeEstadistica) => {
                this.verificarInforme(informe);
                return informe;
            })
        );

        this.listaInternacion$ = this.esEstadistica
            ? this.listadoInternacionService.listaInformesEstadisticaFiltrada$.pipe(
                map((res: any) => {
                    if (Array.isArray(res)) {
                        return res;
                    }
                    if (Array.isArray(res?.data)) {
                        return res.data;
                    }
                    if (Array.isArray(res?.listaInternacion)) {
                        return res.listaInternacion;
                    }
                    return [];
                })
            )
            : this.listadoInternacionService.listaInternacionFiltrada$;
    }

    ngOnDestroy() {
        this.vencimientoSub?.unsubscribe();
    }

    devuelveFecha(internacion: IPrestacion | IInformeEstadistica, tipo: 'ingreso' | 'egreso') {
        if (this.esEstadistica) {
            const informe = internacion as IInformeEstadistica;
            return tipo === 'ingreso' ? informe.informeIngreso?.fechaIngreso : informe.informeEgreso?.fechaEgreso || null;
        }
        const informe = this.verRegistro(internacion, tipo);
        if (tipo === 'ingreso') {
            return informe?.informeIngreso?.fechaIngreso;
        }
        return informe ? informe.InformeEgreso?.fechaEgreso : null;
    }

    verRegistro(prestacion, tipoRegistro) {
        let registro = null;
        if (tipoRegistro === 'ingreso') {
            registro = prestacion.ejecucion.registros.find(r => r.concepto.conceptId === snomedIngreso.conceptId);
        }
        if (tipoRegistro === 'egreso') {
            registro = prestacion.ejecucion.registros.find(r => r.concepto.conceptId === snomedEgreso.conceptId);
        }
        return registro ? registro.valor : null;
    }

    seleccionar(internacion: IPrestacion | IInformeEstadistica, selected: IPrestacion | IInformeEstadistica) {
        if (this.esEstadistica) {
            this.seleccionarInforme(internacion as IInformeEstadistica, selected as IInformeEstadistica);
        } else {
            this.seleccionarPrestacion(internacion as IPrestacion, selected as IPrestacion);
        }
    }

    seleccionarInforme(informe: IInformeEstadistica, selected: IInformeEstadistica) {
        const id = informe.id || informe._id;
        const selectedId = selected?.id || selected?._id;

        if (this.mostrar === 'datosInternacion') {
            if (selectedId === id) {
                this.mapaCamasService.selectInformeEstadistica(null);
                this.mapaCamasService.select(null);
            } else {
                const informeNormalizado = { ...informe, id, _id: id };
                this.mapaCamasService.selectInformeEstadistica(informeNormalizado);
                this.mapaCamasService.setFecha(informeNormalizado.informeIngreso?.fechaIngreso);
                this.ingresoPacienteService.selectPaciente(informeNormalizado.paciente.id);
                this.mapaCamasService.isLoading(true);
            }
        }
    }

    seleccionarPrestacion(prestacion: IPrestacion, selectedPrestacion: IPrestacion) {
        if (this.mostrar === 'datosInternacion') {
            if (selectedPrestacion?.id === prestacion.id || (selectedPrestacion as any)?._id === (prestacion as any)?._id) {
                this.mapaCamasService.selectPrestacion(null);
                this.mapaCamasService.select(null);
            } else {
                this.mapaCamasService.selectPrestacion(prestacion);
                this.mapaCamasService.setFecha(prestacion.ejecucion.registros[0].valor.informeIngreso.fechaIngreso);
                this.ingresoPacienteService.selectPaciente(prestacion.paciente.id);
                this.verificarPrestacion(prestacion);
                this.mapaCamasService.isLoading(true);
            }
        }
    }

    validar(selected: IPrestacion | IInformeEstadistica) {
        if (this.esEstadistica) {
            this.validarInforme(selected as IInformeEstadistica);
        } else {
            this.validarPrestacion(selected as IPrestacion);
        }
    }

    validarInforme(seleccionarInforme: IInformeEstadistica) {
        this.plex.confirm('Luego de validar la prestación ya no podrá editarse.<br />¿Desea continuar?', 'Confirmar validación').then(validar => {
            if (validar && seleccionarInforme) {
                const id = seleccionarInforme.id || seleccionarInforme._id;
                const egresoExiste = seleccionarInforme.informeEgreso;
                const ultimoEstado = seleccionarInforme.estadoActual?.tipo
                    || seleccionarInforme.estados?.[seleccionarInforme.estados.length - 1]?.tipo;
                if (egresoExiste && ultimoEstado !== 'validada') {
                    if (egresoExiste.fechaEgreso && egresoExiste.tipoEgreso && egresoExiste.diagnosticos?.principal) {
                        this.informeEstadisticaService.validarInforme(id).subscribe({
                            next: informe => {
                                this.mapaCamasService.selectInformeEstadistica(informe);
                                this.verificarInforme(informe);
                                this.listadoInternacionService.refresh.next(true);
                            },
                            error: () => this.plex.info('danger', 'ERROR: No es posible validar la información')
                        });
                    } else {
                        this.plex.info('danger', 'ERROR: Faltan datos');
                    }
                } else {
                    this.plex.info('danger', 'ERROR: Debe completar los datos mínimos de egreso para validar la internación');
                }
            }
        });
    }

    validarPrestacion(selectedPrestacion: IPrestacion) {
        this.plex.confirm('Luego de validar la prestación ya no podrá editarse.<br />¿Desea continuar?', 'Confirmar validación').then(validar => {
            if (validar && selectedPrestacion?.ejecucion?.registros[1]) {
                const egresoExiste = selectedPrestacion.ejecucion.registros[1].valor;
                if (egresoExiste && selectedPrestacion.estados[selectedPrestacion.estados.length - 1].tipo !== 'validada') {
                    if (egresoExiste.InformeEgreso.fechaEgreso && egresoExiste.InformeEgreso.tipoEgreso &&
                        egresoExiste.InformeEgreso.diagnosticoPrincipal) {
                        this.prestacionService.validarPrestacion(selectedPrestacion).subscribe({
                            next: prestacion => {
                                this.mapaCamasService.selectPrestacion(prestacion);
                                this.verificarPrestacion(prestacion);
                                this.listadoInternacionService.refresh.next(true);
                            },
                            error: () => this.plex.info('danger', 'ERROR: No es posible validar la prestación')
                        });
                    } else {
                        this.plex.info('danger', 'ERROR: Faltan datos');
                    }
                } else {
                    this.plex.info('danger', 'ERROR: Debe completar los datos mínimos de egreso para validar la internación');
                }
            }
        });
    }

    romperValidacion(selected: IPrestacion | IInformeEstadistica) {
        if (this.esEstadistica) {
            this.romperValidacionInforme(selected as IInformeEstadistica);
        } else {
            this.romperValidacionPrestacion(selected as IPrestacion);
        }
    }

    romperValidacionInforme(seleccionarInforme: IInformeEstadistica) {
        const id = seleccionarInforme.id || seleccionarInforme._id;
        this.plex.confirm('Esta acción puede traer consecuencias <br />¿Desea continuar?', 'Romper validación').then(validar => {
            if (validar) {
                this.informeEstadisticaService.romperValidacion(id).subscribe({
                    next: informe => {
                        this.mapaCamasService.selectInformeEstadistica(informe);
                        this.verificarInforme(informe);
                        this.listadoInternacionService.refresh.next(true);
                    },
                    error: () => this.plex.toast('danger', 'ERROR: No es posible romper la validación del informe')
                });
            }
        });
    }

    romperValidacionPrestacion(selectedPrestacion: IPrestacion) {
        this.prestacionService.estaVencidaRomperValidacion(selectedPrestacion).subscribe(vencida => {
            if (vencida) {
                this.romperValidacionVencida = true;
                this.plex.info('warning', 'El tiempo para romper la validación ha vencido.', 'Romper validación');
                return;
            }
            this.plex.confirm('Esta acción puede traer consecuencias <br />¿Desea continuar?', 'Romper validación').then(validar => {
                if (validar) {
                    // hacemos el patch y luego creamos los planes
                    const cambioEstado: any = {
                        op: 'romperValidacion',
                        desdeInternacion: true
                    };
                    // En api el estado de la prestación cambia a ejecucion
                    this.prestacionService.patch(selectedPrestacion.id, cambioEstado).subscribe({
                        next: prestacion => {
                            this.mapaCamasService.selectPrestacion(prestacion);
                            this.verificarPrestacion(prestacion);
                            this.listadoInternacionService.refresh.next(true);
                        },
                        error: () => this.plex.toast('danger', 'ERROR: No es posible romper la validación de la prestación')
                    });
                }
            });
        });
    }

    verificarInforme(informe: IInformeEstadistica) {
        this.puedeValidar = false;
        this.puedeRomper = false;
        this.romperValidacionVencida = false;
        if (informe) {
            const ultimoEstado = informe.estados?.length ? informe.estados[informe.estados.length - 1].tipo : (informe.estadoActual?.tipo || informe.estado);
            if (ultimoEstado !== 'validada') {
                const informeEgreso = informe.informeEgreso;
                if (informeEgreso?.fechaEgreso && informeEgreso?.tipoEgreso && informeEgreso?.diagnosticos?.principal) {
                    this.puedeValidar = true;
                }
            } else {
                this.puedeRomper = true;
            }
        }
    }

    verificarPrestacion(prestacion: IPrestacion) {
        this.puedeValidar = false;
        this.puedeRomper = false;
        this.romperValidacionVencida = false;
        if (prestacion.ejecucion) {
            if (prestacion.ejecucion.registros[1]) {
                if (prestacion.estados[prestacion.estados.length - 1].tipo !== 'validada') {
                    const informeEgreso = prestacion.ejecucion.registros[1].valor.InformeEgreso;
                    if (informeEgreso) {
                        if (informeEgreso.fechaEgreso && informeEgreso.tipoEgreso && informeEgreso.diagnosticoPrincipal) {
                            this.puedeValidar = true;
                        }
                    }
                } else {
                    this.puedeRomper = true;
                    this.vencimientoSub?.unsubscribe();
                    this.vencimientoSub = this.prestacionService.estaVencidaRomperValidacion(prestacion).subscribe(vencida => {
                        if (this.mapaCamasService.selectedPrestacion.getValue()?.id === prestacion.id) {
                            this.romperValidacionVencida = vencida;
                        }
                    });
                }
            }
        }
    }

    cancelar() {
        this.mapaCamasService.selectPrestacion(null);
        this.mapaCamasService.selectInformeEstadistica(null);
        this.mostrar = 'datosInternacion';
    }

    cambiarCama() {
        this.mostrar = 'desocuparCama';
    }

    refresh() {
        this.listadoInternacionService.refresh.next(true);
        this.volverADetalle();
    }

    volverADetalle() {
        this.mostrar = 'datosInternacion';
    }

    volver() {
        this.mapaCamasService.selectPrestacion(null);
        this.mapaCamasService.selectInformeEstadistica(null);
        this.location.back();
    }

    accionDesocupar(accion) {
        this.mostrar = 'cambiarCama';
        this.cambiarUO = accion.cambiarUO;
    }

    onAccion($event) {
        this.editando = $event?.accion === 'editando';
    }

    buscando(valor) {
        this.estaBuscando = valor;
    }
}
