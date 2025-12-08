import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Location } from '@angular/common';
import { Component, EventEmitter, OnDestroy, OnInit, Output, ViewEncapsulation } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { MapaCamasHTTP } from 'src/app/apps/rup/mapa-camas/services/mapa-camas.http';
import { HeaderPacienteComponent } from '../../../../components/paciente/headerPaciente.component';
import { IPaciente } from '../../../../core/mpi/interfaces/IPaciente';
import { PacienteService } from '../../../../core/mpi/services/paciente.service';
import { HUDSService } from '../../services/huds.service';
import { ConceptObserverService } from './../../services/conceptObserver.service';
import { ElementosRUPService } from './../../services/elementosRUP.service';
import moment from 'moment';
import { RecetaService } from 'src/app/services/receta.service';
import { PacientesConsentimientoService } from 'src/app/services/paciente-concentimiento.service';

@Component({
    selector: 'rup-vistaHuds',
    templateUrl: 'vistaHuds.html',
    styleUrls: ['vistaHuds.scss'],
    encapsulation: ViewEncapsulation.None
})
export class VistaHudsComponent implements OnInit, OnDestroy {
    @Output() cambiarPaciente = new EventEmitter<boolean>();

    public paciente: IPaciente = null;
    public activeIndexPrestacion = 0;
    public activeIndexResumen = 0;
    public tabsCargadas = {
        registros: false,
        historial: false
    };
    public internacionesLength = 0;
    public internacione$: Observable<any[]>;
    public registros = [];
    public permisoHudsCompleta: boolean;
    public permisoProgramaMas65: boolean;
    public permisoLaboratorios: boolean;
    public permisoVacunas: boolean;
    public permisoRecetas: boolean;
    public permisoSolicitudes: boolean;
    private fechaDesdeInternacion = moment('2016-01-01').toDate();
    private origen: string;

    constructor(
        public elementosRUPService: ElementosRUPService,
        public plex: Plex,
        public auth: Auth,
        private router: Router,
        private route: ActivatedRoute,
        private servicioPaciente: PacienteService,
        private conceptObserverService: ConceptObserverService,
        public huds: HUDSService,
        private location: Location,
        private serviceMapaCamasHTTP: MapaCamasHTTP,
        public recetaService: RecetaService,
        private pacientesConsentimientoService: PacientesConsentimientoService
    ) { }

    /**
    *Inicializamos con el id del paciente
    * Cargamos los problemas del paciente
    *
    */
    ngOnInit() {
        this.plex.updateTitle([{
            route: '/',
            name: 'ANDES'
        }, {
            name: 'Historia Única De Salud'
        }]);

        if (!this.auth.getPermissions('huds:?')?.length) {
            this.redirect('inicio');
        }
        this.permisoProgramaMas65 = this.auth.check('huds:programaMas65');
        this.setearPermisosHuds();

        this.permisoHudsCompleta = this.auth.check('huds:visualizacionHuds');
        this.permisoLaboratorios = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:laboratorio');
        this.permisoVacunas = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:vacuna');
        this.permisoRecetas = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:receta');
        this.permisoSolicitudes = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:solicitudes');
        // cargar las internaciones y armar un filtro en api .
        this.huds.registrosHUDS.subscribe((datos) => {
            if (this.registros.length < datos.length) {
                this.activeIndexPrestacion = datos.length + 1;
            } else if (this.activeIndexPrestacion > datos.length) {
                this.activeIndexPrestacion = this.activeIndexPrestacion - 1;
            }
            this.registros = [...datos];
            this.registros.forEach((elemento, index) => {
                if (elemento.tipo === 'internacion' && elemento.data?.indices && elemento.data.registros?.length > 0) {
                    const registrosAux = elemento.data.registros[0];
                    const keys = Object.keys(registrosAux);
                    const allRegistros = [];
                    keys.forEach(key => {
                        if (registrosAux[key]?.fecha) {
                            allRegistros.push(registrosAux[key]);
                        }
                    });
                    allRegistros.sort((a, b) => {
                        const fechaA = moment(a.fecha);
                        const fechaB = moment(b.fecha);
                        return fechaB.diff(fechaA);
                    });
                    this.registros[index].data.registros[0] = allRegistros;
                }
            });
        });
        // Limpiar los valores observados al iniciar la ejecución
        // Evita que se autocompleten valores de una consulta anterior
        this.conceptObserverService.destroy();

        if (!this.paciente) {
            this.route.params.subscribe(params => {
                const id = params['id'];

                this.servicioPaciente.getById(id).subscribe(paciente => {
                    this.paciente = paciente;

                    if (this.permisoHudsCompleta) {
                        this.cargarInternaciones(id);
                    } else if (this.permisoProgramaMas65) {
                        this.validarAdhesionCuidar65(id);
                        const filtros = {
                            fechaIngresoDesde: moment('2016-01-01').toDate(),
                            idPaciente: id,
                            estado: 'validada'
                        };
                        this.internacione$ = this.serviceMapaCamasHTTP.getPrestacionesInternacion(filtros).pipe(
                            tap(internaciones => {
                            })
                        );
                    }
                    this.plex.setNavbarItem(HeaderPacienteComponent, { paciente: this.paciente });
                });
            });
        } else {
            this.plex.setNavbarItem(HeaderPacienteComponent, { paciente: this.paciente });
        }

        this.route.queryParams.subscribe(params => {
            this.origen = params['origen'];
        });
    }

    private setearPermisosHuds(hudsCompleta = this.auth.check('huds:visualizacionHuds')) {
        this.permisoHudsCompleta = hudsCompleta;
        this.permisoLaboratorios = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:laboratorio');
        this.permisoVacunas = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:vacuna');
        this.permisoRecetas = this.permisoHudsCompleta || this.auth.check('huds:visualizacionParcialHuds:*') || this.auth.check('huds:visualizacionParcialHuds:receta');
    }

    private cargarInternaciones(idPaciente: string) {
        const filtros = {
            fechaIngresoDesde: this.fechaDesdeInternacion,
            idPaciente
        };
        this.internacione$ = this.serviceMapaCamasHTTP.getPrestacionesInternacion(filtros);
    }

    private validarAdhesionCuidar65(idPaciente: string) {
        this.pacientesConsentimientoService.getUltimoConsentimientoCuidar65(idPaciente).subscribe(consentimiento => {
            if (consentimiento?.aceptacion) {
                this.setearPermisosHuds(true);
                this.cargarInternaciones(idPaciente);
                return;
            }
            const mensaje = consentimiento
                ? 'Este paciente rechazó el último consentimiento del programa <b>Cuidar +65</b>'
                : 'Este paciente no está adherido al programa <b>Cuidar +65</b>. Usted no posee permisos para visualizar la historia de este paciente';
            this.plex.info('warning', mensaje, 'Atención');
            if (!this.permisoLaboratorios && !this.permisoVacunas && !this.permisoRecetas) {
                this.router.navigate(['/huds']);
            }
        });
    }


    ngOnDestroy() {
        this.huds.clear();
    }

    redirect(pagina: string) {
        this.router.navigate(['./' + pagina]);
        return false;
    }

    public onCloseTab(index) {
        this.huds.remove(index - 1);
    }

    /**
    * Setea el boton volver, Segun la ruta que recibe
    * Si no recibe ninguna por defecto setea RUP (el punto de inicio de RUP)
    * @param ruta
    */
    volver() {
        if (this.origen === 'mpi') {
            this.router.navigate(['apps/mpi/busqueda']);
        } else {
            this.location.back();
        }
    }


    evtCambiaPaciente() {
        this.cambiarPaciente.emit(true);
    }


    onExploracionClick() {
        this.router.navigate(['huds', 'timeline', this.paciente.id]);
    }

    detalleRegistro(registro) {
        return registro.data.class === 'situación' ||
            registro.data.class === 'hallazgo' ||
            registro.data.class === 'trastorno';
    }

    prestacionVisible(registro) {
        return registro.data.class === 'plan' ||
            registro.data.class === 'regimen' ||
            registro.data.class === 'elementoderegistro' ||
            registro.data.class === 'producto';
    }

    esGuardia(registro: any) {
        const term = (registro.tipo === 'rup') ?
            registro.data?.solicitud?.tipoPrestacion?.term :
            registro.data?.prestacion?.snomed?.term;
        const isGuardia = term && term.toLowerCase().includes('emergencia');
        return isGuardia;
    }

    get historialIndex() {
        let index = 2; // 0: Accesos, 1: Registros

        if (this.internacionesLength > 0) {
            index++;
        }
        return index;
    }

    cambioTabResumen(index: number) {
        this.activeIndexResumen = index;
        if (index === 1) {
            this.tabsCargadas.registros = true;
        } else if (index === this.historialIndex) {
            this.tabsCargadas.historial = true;
        }
    }
}
