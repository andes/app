import {
    ApplicationRef,
    ComponentFactoryResolver,
    EmbeddedViewRef,
    Injector,
    Injectable,
} from '@angular/core';
import { Router } from '@angular/router';
import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Observable, of } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { ModalMotivoAccesoHudsComponent } from 'src/app/modules/rup/components/huds/modal-motivo-acceso-huds.component';
import { IMotivoAcceso } from 'src/app/modules/rup/interfaces/IMotivoAcceso';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { AmbitoOrigen } from 'src/app/modules/rup/interfaces/prestacion.interface';
import { HUDSService } from 'src/app/modules/rup/services/huds.service';
import { MotivosHudsService } from 'src/app/services/motivosHuds.service';
import { PrestacionesService } from 'src/app/modules/rup/services/prestaciones.service';
import { AgendaService } from 'src/app/services/turnos/agenda.service';
import { AccionDetalleTurnoMapa } from './detalle-turno-acciones.util';

@Injectable({ providedIn: 'root' })
export class DetalleTurnoAccionesService {

    constructor(
        private auth: Auth,
        private plex: Plex,
        private router: Router,
        private agendaService: AgendaService,
        private prestacionesService: PrestacionesService,
        private hudsService: HUDSService,
        private motivosHudsService: MotivosHudsService,
        private componentFactoryResolver: ComponentFactoryResolver,
        private appRef: ApplicationRef,
        private injector: Injector,
    ) { }

    get tieneAccesoHuds(): boolean {
        return this.auth.check('huds:visualizacionHuds');
    }

    ejecutar(
        accion: AccionDetalleTurnoMapa,
        turno: ITurno,
        agenda: IAgenda
    ): Observable<{ navegoFuera: boolean }> {
        switch (accion) {
            case 'iniciar':
                return this.iniciarPrestacion(turno, agenda);
            case 'continuar':
                return this.continuarPrestacion(turno);
            case 'verResumen':
                this.navegarValidacion(turno);
                return of({ navegoFuera: true });
            case 'darAsistencia':
                return this.darAsistencia(turno, agenda);
            case 'marcarAusencia':
                return this.marcarAusencia(turno, agenda);
            case 'revertirAusencia':
                return this.revertirAusencia(turno, agenda);
            case 'verHuds':
                return this.verHuds(turno);
            case 'anularInicio':
                return this.anularInicioPrestacion(turno, agenda);
            default:
                return of({ navegoFuera: false });
        }
    }

    confirmarIniciarPrestacion(): Promise<boolean> {
        return this.plex.confirm('¿Iniciar Prestación?');
    }

    confirmarDarAsistencia(): Promise<boolean> {
        return this.plex.confirm('¿Está seguro que desea registrar la asistencia del paciente?');
    }

    confirmarMarcarAusencia(pacienteNombre: string): Promise<boolean> {
        return this.plex.confirm(
            `¿Está seguro que desea registrar la inasistencia del paciente: <b>${pacienteNombre}</b>?`
        );
    }

    confirmarRevertirAusencia(): Promise<boolean> {
        return this.plex.confirm('¿Está seguro que desea revertir los cambios?');
    }

    confirmarAnularInicio(): Promise<boolean> {
        return this.plex.confirm('¿Está seguro que desea invalidar esta prestación?');
    }

    private idTurno(turno: ITurno): string {
        return String(turno.id || turno._id);
    }

    private ambitoOrigenTurno(turno: ITurno): AmbitoOrigen {
        return (turno.ambitoOrigen as AmbitoOrigen) || 'ambulatorio';
    }

    private navegarEjecucion(prestacionId: string) {
        this.router.navigate(['/rup/ejecucion', prestacionId]);
    }

    private navegarValidacion(turno: ITurno) {
        const id = turno.prestacion?._id;
        if (id) {
            this.router.navigate(['/rup/validacion', id]);
        }
    }

    private navegarConHudsInicio(
        paciente: { id: string },
        turno: ITurno,
        prestacionId: string,
        conceptId: string
    ): Observable<{ navegoFuera: boolean }> {
        if (!this.tieneAccesoHuds) {
            this.navegarEjecucion(prestacionId);
            return of({ navegoFuera: true });
        }
        return this.motivosHudsService.getMotivo('rup-inicio-prestacion').pipe(
            switchMap((motivoH) => {
                const paramsToken = {
                    usuario: this.auth.usuario,
                    organizacion: this.auth.organizacion,
                    paciente,
                    motivo: motivoH[0].key,
                    profesional: this.auth.profesional,
                    idTurno: this.idTurno(turno),
                    idPrestacion: conceptId,
                };
                return this.hudsService.generateHudsToken(paramsToken);
            }),
            switchMap((res) => {
                if (res?.token) {
                    window.sessionStorage.setItem('huds-token', res.token);
                }
                this.navegarEjecucion(prestacionId);
                return of({ navegoFuera: true });
            })
        );
    }

    private ejecutarPrestacionPendiente(
        prestacion: { id?: string; _id?: string },
        turno: ITurno,
        ambitoOrigen: AmbitoOrigen
    ): Observable<{ id: string }> {
        const params: Record<string, unknown> = {
            op: 'estadoPush',
            ejecucion: {
                fecha: turno.horaInicio || new Date(),
                registros: [],
                organizacion: { id: this.auth.organizacion.id, nombre: this.auth.organizacion.nombre },
            },
            estado: { tipo: 'ejecucion' },
        };
        if (ambitoOrigen) {
            params.ambitoOrigen = ambitoOrigen;
        }
        const prestacionId = prestacion.id || prestacion._id;
        return this.prestacionesService.patch(prestacionId, params).pipe(
            switchMap(() => of({ id: String(prestacionId) }))
        );
    }

    private iniciarPrestacion(turno: ITurno, agenda: IAgenda): Observable<{ navegoFuera: boolean }> {
        const paciente = turno.paciente;
        const snomedConcept = turno.tipoPrestacion;
        const ambitoOrigen = this.ambitoOrigenTurno(turno);

        return this.prestacionesService.get({
            organizacion: this.auth.organizacion.id,
            turnos: [this.idTurno(turno)],
            estado: 'pendiente',
            ambitoOrigen: 'ambulatorio',
            incluirConTurno: true,
        }).pipe(
            switchMap((pendientes) => {
                if (pendientes?.length && pendientes[0].inicio === 'servicio-intermedio') {
                    this.plex.info(
                        'info',
                        'Este turno requiere completar el alta por servicio intermedio. Será redirigido al punto de inicio RUP.',
                        'Aviso'
                    );
                    this.router.navigate(['/rup']);
                    return of({ navegoFuera: true });
                }
                if (pendientes?.length) {
                    const pendiente = pendientes[0];
                    return this.ejecutarPrestacionPendiente(pendiente, turno, ambitoOrigen).pipe(
                        switchMap(({ id }) =>
                            this.navegarConHudsInicio(paciente, turno, id, snomedConcept.conceptId)
                        )
                    );
                }
                const tipoMapa = turno.prestacion?.estadoActual?.tipo;
                if (turno.prestacion && tipoMapa === 'pendiente') {
                    return this.ejecutarPrestacionPendiente(turno.prestacion, turno, ambitoOrigen).pipe(
                        switchMap(({ id }) =>
                            this.navegarConHudsInicio(paciente, turno, id, snomedConcept.conceptId)
                        )
                    );
                }
                const fechaPrestacion = agenda.dinamica
                    ? this.prestacionesService.getFechaPrestacionTurnoDinamico(turno.horaInicio)
                    : turno.horaInicio;
                return this.prestacionesService
                    .crearPrestacion(
                        paciente,
                        snomedConcept,
                        'ejecucion',
                        fechaPrestacion,
                        this.idTurno(turno),
                        ambitoOrigen
                    )
                    .pipe(
                        catchError((err) => {
                            if (err === 'ya_iniciada') {
                                this.plex.info(
                                    'info',
                                    'La prestación ya fue iniciada por otro profesional',
                                    'Aviso'
                                );
                            } else {
                                this.plex.info('warning', err, 'Error');
                            }
                            return of(null);
                        }),
                        switchMap((nueva) => {
                            if (!nueva) {
                                return of({ navegoFuera: false });
                            }
                            if (nueva?.error) {
                                this.plex.info('info', nueva.error, 'Aviso');
                                return of({ navegoFuera: false });
                            }
                            const prestacionId = nueva.id || nueva._id;
                            return this.navegarConHudsInicio(
                                paciente,
                                turno,
                                String(prestacionId),
                                snomedConcept.conceptId
                            );
                        })
                    );
            })
        );
    }

    private continuarPrestacion(turno: ITurno): Observable<{ navegoFuera: boolean }> {
        const tipo = turno.prestacion?.estadoActual?.tipo;
        const prestacionId = turno.prestacion?._id;
        if (tipo === 'ejecucion' && prestacionId) {
            return this.navegarConHudsInicio(
                turno.paciente,
                turno,
                String(prestacionId),
                turno.tipoPrestacion?.conceptId
            );
        }
        if (tipo === 'pendiente' && turno.prestacion) {
            const ambitoOrigen = this.ambitoOrigenTurno(turno);
            return this.ejecutarPrestacionPendiente(turno.prestacion, turno, ambitoOrigen).pipe(
                switchMap(({ id }) =>
                    this.navegarConHudsInicio(turno.paciente, turno, id, turno.tipoPrestacion?.conceptId)
                )
            );
        }
        return this.prestacionesService.get({
            organizacion: this.auth.organizacion.id,
            turnos: [this.idTurno(turno)],
            estado: 'pendiente',
            ambitoOrigen: 'ambulatorio',
            incluirConTurno: true,
        }).pipe(
            switchMap((pendientes) => {
                if (!pendientes?.length) {
                    if (prestacionId) {
                        return this.navegarConHudsInicio(
                            turno.paciente,
                            turno,
                            String(prestacionId),
                            turno.tipoPrestacion?.conceptId
                        );
                    }
                    return of({ navegoFuera: false });
                }
                const ambitoOrigen = this.ambitoOrigenTurno(turno);
                return this.ejecutarPrestacionPendiente(pendientes[0], turno, ambitoOrigen).pipe(
                    switchMap(({ id }) =>
                        this.navegarConHudsInicio(turno.paciente, turno, id, turno.tipoPrestacion?.conceptId)
                    )
                );
            })
        );
    }

    private patchAsistencia(
        turno: ITurno,
        agenda: IAgenda,
        op: 'darAsistencia' | 'noAsistio' | 'sacarAsistencia'
    ): Observable<{ navegoFuera: boolean }> {
        return this.agendaService.patch(agenda.id, {
            op,
            turnos: [this.idTurno(turno)],
        }).pipe(
            switchMap(() => {
                let mensaje = '';
                if (op === 'darAsistencia') {
                    mensaje = 'Se registró la asistencia del paciente.';
                    this.plex.info('success', mensaje, 'Éxito');
                } else if (op === 'noAsistio') {
                    this.plex.info('success', 'Se registró la inasistencia del paciente.', 'Éxito');
                } else {
                    this.plex.info('success', 'Se revirtió la inasistencia.', 'Éxito');
                }
                return of({ navegoFuera: false });
            })
        );
    }

    private darAsistencia(turno: ITurno, agenda: IAgenda): Observable<{ navegoFuera: boolean }> {
        return this.patchAsistencia(turno, agenda, 'darAsistencia');
    }

    private marcarAusencia(turno: ITurno, agenda: IAgenda): Observable<{ navegoFuera: boolean }> {
        return this.patchAsistencia(turno, agenda, 'noAsistio');
    }

    private revertirAusencia(turno: ITurno, agenda: IAgenda): Observable<{ navegoFuera: boolean }> {
        return this.patchAsistencia(turno, agenda, 'sacarAsistencia');
    }

    private tipoTurnoEnAgenda(turno: ITurno, agenda: IAgenda): 'turno' | 'sobreturno' {
        const turnoId = this.idTurno(turno);
        const esSobreturno = (agenda.sobreturnos || []).some(
            (s) => String(s.id || s._id) === turnoId
        );
        return esSobreturno ? 'sobreturno' : 'turno';
    }

    private preguntarMotivoAccesoHuds(): Observable<IMotivoAcceso> {
        return new Observable((observer) => {
            const componentFactory = this.componentFactoryResolver.resolveComponentFactory(
                ModalMotivoAccesoHudsComponent
            );
            const componentRef = componentFactory.create(this.injector);
            const modalComponent = componentRef.instance;
            modalComponent.show = true;

            const sub = modalComponent.motivoAccesoHuds.subscribe((motivo: IMotivoAcceso) => {
                observer.next(motivo);
                observer.complete();
            });

            this.appRef.attachView(componentRef.hostView);
            const domElem = (componentRef.hostView as EmbeddedViewRef<unknown>).rootNodes[0] as HTMLElement;
            document.body.appendChild(domElem);

            return () => {
                sub.unsubscribe();
                this.appRef.detachView(componentRef.hostView);
                componentRef.destroy();
                observer.complete();
            };
        });
    }

    private solicitarTokenHudsTurno(
        paciente: { id: string },
        idTurno: string,
        idPrestacion: string
    ): Observable<string> {
        return this.preguntarMotivoAccesoHuds().pipe(
            switchMap((motivoAcceso) => {
                if (!motivoAcceso) {
                    return of(null);
                }
                let textoMotivo = '';
                let descripcionAcceso: string | null = null;
                if (typeof motivoAcceso === 'object') {
                    textoMotivo = motivoAcceso.motivo ? motivoAcceso.motivo : '';
                    descripcionAcceso = motivoAcceso.textoObservacion ? motivoAcceso.textoObservacion : null;
                }
                return this.hudsService.generateHudsToken({
                    usuario: this.auth.usuario,
                    organizacion: this.auth.organizacion,
                    paciente,
                    motivo: textoMotivo,
                    profesional: this.auth.profesional,
                    idTurno,
                    idPrestacion,
                    detalleMotivo: descripcionAcceso,
                }).pipe(
                    switchMap((hudsToken) => {
                        if (hudsToken?.token) {
                            window.sessionStorage.setItem('huds-token', hudsToken.token);
                            return of(hudsToken.token);
                        }
                        return of(null);
                    })
                );
            })
        );
    }

    private verHuds(turno: ITurno): Observable<{ navegoFuera: boolean }> {
        const paciente = turno.paciente;
        const idPrestacion = turno.tipoPrestacion?.id;
        if (!this.tieneAccesoHuds || !paciente?.id || !idPrestacion) {
            return of({ navegoFuera: false });
        }
        return this.solicitarTokenHudsTurno(paciente, this.idTurno(turno), idPrestacion).pipe(
            switchMap((token) => {
                if (!token) {
                    return of({ navegoFuera: false });
                }
                this.router.navigate(['/huds/paciente', paciente.id]);
                return of({ navegoFuera: true });
            }),
            catchError(() => of({ navegoFuera: false }))
        );
    }

    private anularInicioPrestacion(turno: ITurno, agenda: IAgenda): Observable<{ navegoFuera: boolean }> {
        const prestacion = turno.prestacion as { id?: string; _id?: string; solicitud?: { turno?: string } } | undefined;
        const prestacionId = prestacion?.id || prestacion?._id;
        if (!prestacionId || turno.prestacion?.estadoActual?.tipo !== 'ejecucion') {
            return of({ navegoFuera: false });
        }
        const data = {
            idAgenda: agenda.id,
            idTurno: prestacion.solicitud?.turno,
            tipoTurno: this.tipoTurnoEnAgenda(turno, agenda),
        };
        return this.prestacionesService.invalidarPrestacion(
            { ...prestacion, id: prestacionId },
            data
        ).pipe(
            switchMap(() => {
                this.plex.info('success', 'La prestación fue invalidada.', 'Éxito');
                return of({ navegoFuera: false });
            }),
            catchError(() => {
                this.plex.info('warning', 'No se pudo invalidar la prestación', 'Aviso');
                return of({ navegoFuera: false });
            })
        );
    }
}
