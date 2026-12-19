import moment from 'moment';
import { Plex } from '@andes/plex';
import { Auth } from '@andes/auth';
import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subscription, of, timer } from 'rxjs';
import { IPaciente } from 'src/app/core/mpi/interfaces/IPaciente';
import { PacienteService } from 'src/app/core/mpi/services/paciente.service';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import {
    MAPA_AGENDAS_AUTO_REFRESH_MS,
    MAPA_AGENDAS_BUSQUEDA_PACIENTE_DEBOUNCE_MS,
} from './mapa-agendas.constants';
import { AlcanceCalendario } from './mapa-agendas.service';
import { ActivatedRoute, Router } from '@angular/router';
import { ServicioIntermedioService } from 'src/app/modules/rup/services/servicio-intermedio.service';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { AmbitoOrigen } from 'src/app/modules/rup/interfaces/prestacion.interface';
import { iconoAmbitoOrigen as iconoAmbitoOrigenUtil } from './ambito-origen-icon.util';
import { SlotSeleccionado } from './dar-turno-slot/dar-turno-slot.interface';
import { MotivoSlotNoAsignable, validarSlotParaDarTurno } from './dar-turno-slot/slot-turnos.util';
import { MapaAgendasPreferenciasService } from './mapa-agendas-preferencias.service';
import { MapaAgendasService } from './mapa-agendas.service';
import { claveSemana } from './semana-calendario.util';
import { NotaAgendaService } from './nota-agenda.service';
import { MapaAgendasSemanaComponent } from './mapa-agenda-semana.component';
import { AccionDetalleTurnoMapa } from './detalle-turno-acciones.util';
import { DetalleTurnoAccionesService } from './detalle-turno-acciones.service';
import { buscarTurnoEnAgendasMapa } from './mapa-buscar-turno.util';
import { catchError, filter, first, skip, timeout } from 'rxjs/operators';

@Component({
    selector: 'mapa-agenda',
    templateUrl: 'mapa-agendas.component.html',
    styleUrls: ['mapa-agendas.scss']
})
export class MapaAgendasComponent implements OnInit, OnDestroy {

    @ViewChild(MapaAgendasSemanaComponent) private vistaSemana?: MapaAgendasSemanaComponent;

    public accion: 'verDetalle' | 'detalleTurno' | 'nota' | 'turno' | null;
    public turnoSeleccionado: ITurno = null;
    public agendaSeleccionada: IAgenda = null;
    public pacienteDetalleTurno: IPaciente = null;
    public cargandoPacienteDetalle = false;
    private cachePacientesDetalle = new Map<string, IPaciente>();
    private pacienteDetalleFallidos = new Set<string>();
    private pacienteDetalleRequest: Subscription;
    public slot: SlotSeleccionado = null;
    public puedeDarTurno = false;
    public prestacionesTurnos: string[] = [];
    public modulo: string;
    public agendas_dia;
    public dia;
    public notaForm: any = {
        fecha: null,
        horaInicio: null,
        horaFin: null,
        servicio: null,
        texto: ''
    };
    public notaErrores: string[] = [];
    public prestacionesPermisos;
    public prestacionesValidacion: string[] = [];
    /** Permisos RUP para iniciar/continuar prestación (D14: misma botonera en citas y RUP). */
    public tiposPrestacionRup: string[] = [];
    public procesandoAccionDetalleTurno = false;
    public verMes = false;
    public diaInicio = new Date();
    public verSemana = true;
    public terminoBusquedaPaciente = '';
    public readonly busquedaPacienteDebounceMs = MAPA_AGENDAS_BUSQUEDA_PACIENTE_DEBOUNCE_MS;
    private refreshIntervalId?: ReturnType<typeof setInterval>;
    private ultimoAlcanceCargado: AlcanceCalendario;
    private ultimoRangoCargadoKey: string;
    public mostrarFiltroServicio = false;
    public serviciosIntermedio = [];
    public servicioIntermedio = null;
    constructor(
        private auth: Auth,
        private router: Router,
        private activeRoute: ActivatedRoute,
        private mapaAgendasService: MapaAgendasService,
        private preferencias: MapaAgendasPreferenciasService,
        private servicioIntermedioService: ServicioIntermedioService,
        private notaAgendaService: NotaAgendaService,
        private plex: Plex,
        private pacienteService: PacienteService,
        private detalleTurnoAcciones: DetalleTurnoAccionesService,

    ) { }

    ngOnInit() {
        this.mapaAgendasService.resetParaNuevaVisita();
        this.modulo = this.activeRoute.snapshot.data.modulo;
        const estadoUrl = this.leerEstadoDesdeQueryParams();
        if (estadoUrl.fecha) {
            this.diaInicio = estadoUrl.fecha;
        }
        this.prestacionesTurnos = this.auth.getPermissions('turnos:darTurnos:prestacion:?');
        this.puedeDarTurno = this.auth.getPermissions('turnos:darTurnos:?').length > 0;
        let serviciosPermisos = [];
        if (this.modulo === 'rup') {
            this.mapaAgendasService.setPermisos('rup:tipoPrestacion:?');
            this.prestacionesPermisos = this.auth.getPermissions('rup:tipoPrestacion:?');
            this.prestacionesValidacion = this.auth.getPermissions('rup:validacion:?') || [];
            this.tiposPrestacionRup = this.prestacionesPermisos;
            serviciosPermisos = this.auth.getPermissions('rup:servicio-intermedio:?') || [];
            this.mostrarFiltroServicio = serviciosPermisos.length > 0;
            if (this.mostrarFiltroServicio) {
                this.mapaAgendasService.setRequiereServicioIntermedio(true);
                this.servicioIntermedioService.getAll().subscribe(servicios => {
                    this.serviciosIntermedio = (servicios || []).filter(servicio =>
                        serviciosPermisos[0] === '*' || serviciosPermisos.indexOf(servicio.id) >= 0
                    );
                    if (this.serviciosIntermedio.length) {
                        const primero = this.serviciosIntermedio[0];
                        const desdeId = estadoUrl.servicioIntermedioId;
                        const elegido = desdeId
                            ? this.serviciosIntermedio.find(s => String(s.id) === String(desdeId)) || primero
                            : primero;
                        this.accion = null;
                        this.servicioIntermedio = elegido;
                        this.mapaAgendasService.setServicioIntermedio(elegido);
                        this.recargarCalendario('semana');
                    }
                });
            } else if (!this.mostrarFiltroServicio) {
                this.recargarCalendario('semana');
            }
        } else {
            this.mapaAgendasService.setPermisos('turnos:planificarAgenda:prestacion:?');
            this.prestacionesPermisos = this.auth.getPermissions('turnos:planificarAgenda:prestacion:?');
            this.tiposPrestacionRup = this.auth.getPermissions('rup:tipoPrestacion:?') || [];
            this.prestacionesValidacion = this.auth.getPermissions('rup:validacion:?') || [];
            this.recargarCalendario('semana');
        }
        if (!(this.prestacionesPermisos && this.prestacionesPermisos.length) && !serviciosPermisos.length) {
            this.router.navigate(['inicio']);
            return;
        }
        this.iniciarAutoRefresh();
    }

    ngOnDestroy() {
        this.detenerAutoRefresh();
        this.cancelarPacienteDetalleRequest();
    }

    get etiquetaAlternarVista(): string {
        return this.verSemana ? 'Mes' : 'Semana';
    }

    alternarVista() {
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        if (this.verSemana) {
            this.verSemana = false;
            this.verMes = true;
            this.recargarCalendario('mes');
        } else {
            this.verSemana = true;
            this.verMes = false;
            this.recargarCalendario('semana');
        }
    }

    onDiaInicioSemanaChange() {
        if (!this.verSemana) {
            return;
        }
        const clave = this.claveRango('semana', this.diaInicio);
        if (clave === this.ultimoRangoCargadoKey && this.ultimoAlcanceCargado === 'semana') {
            return;
        }
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        this.recargarCalendario('semana');
    }

    onDiaInicioMesChange() {
        if (!this.verMes) {
            return;
        }
        const clave = this.claveRango('mes', this.diaInicio);
        if (clave === this.ultimoRangoCargadoKey && this.ultimoAlcanceCargado === 'mes') {
            return;
        }
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        this.recargarCalendario('mes');
    }

    private claveRango(alcance: AlcanceCalendario, fecha: Date): string {
        if (alcance === 'semana') {
            return `semana:${claveSemana(fecha, this.preferencias.primerDiaSemana)}`;
        }
        return `mes:${moment(fecha).format('YYYY-MM')}`;
    }

    private alcanceVistaActiva(): AlcanceCalendario {
        return this.verSemana ? 'semana' : 'mes';
    }

    private recargarCalendario(alcance: AlcanceCalendario) {
        this.ultimoAlcanceCargado = alcance;
        this.ultimoRangoCargadoKey = this.claveRango(alcance, this.diaInicio);
        this.mapaAgendasService.cargarCalendario(this.diaInicio, alcance);
        this.reiniciarRelojAutoRefresh();
        this.sincronizarQueryParams();
    }

    private leerEstadoDesdeQueryParams(): { fecha?: Date; servicioIntermedioId?: string } {
        const params = this.activeRoute.snapshot.queryParamMap;
        const resultado: { fecha?: Date; servicioIntermedioId?: string } = {};
        const fechaStr = params.get('fecha');
        if (fechaStr && moment(fechaStr, 'YYYY-MM-DD', true).isValid()) {
            resultado.fecha = moment(fechaStr, 'YYYY-MM-DD').startOf('day').toDate();
        }
        const servicioId = params.get('servicioIntermedio');
        if (servicioId) {
            resultado.servicioIntermedioId = servicioId;
        }
        return resultado;
    }

    private sincronizarQueryParams(): void {
        const fecha = moment(this.diaInicio).format('YYYY-MM-DD');
        const queryParams: Record<string, string | null> = { fecha };
        if (this.mostrarFiltroServicio) {
            queryParams.servicioIntermedio = this.servicioIntermedio?.id
                ? String(this.servicioIntermedio.id)
                : null;
        } else {
            queryParams.servicioIntermedio = null;
        }
        const actual = this.activeRoute.snapshot.queryParamMap;
        const servicioActual = actual.get('servicioIntermedio');
        const servicioNuevo = queryParams.servicioIntermedio;
        if (
            actual.get('fecha') === fecha &&
            (servicioActual || null) === (servicioNuevo || null)
        ) {
            return;
        }
        this.router.navigate([], {
            relativeTo: this.activeRoute,
            queryParams,
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    private recargarVistaActiva() {
        this.recargarCalendario(this.alcanceVistaActiva());
    }

    private iniciarAutoRefresh() {
        this.detenerAutoRefresh();
        this.refreshIntervalId = setInterval(() => this.tickAutoRefresh(), MAPA_AGENDAS_AUTO_REFRESH_MS);
    }

    private detenerAutoRefresh() {
        if (this.refreshIntervalId !== undefined) {
            clearInterval(this.refreshIntervalId);
            this.refreshIntervalId = undefined;
        }
    }

    private reiniciarRelojAutoRefresh() {
        if (this.refreshIntervalId === undefined) {
            return;
        }
        this.iniciarAutoRefresh();
    }

    private tickAutoRefresh() {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            return;
        }
        if (this.accion !== null) {
            return;
        }
        if (this.mapaAgendasService.cargando) {
            return;
        }
        this.mapaAgendasService.refrescarCalendario();
    }

    filtrarServicioIntermedio(servicio) {
        if (this.mostrarFiltroServicio && !servicio?.id) {
            return;
        }
        const id = servicio?.id || null;
        const idActual = this.mapaAgendasService.servicioIntermedio?.id || null;
        if (id === idActual) {
            return;
        }
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        this.servicioIntermedio = servicio || null;
        this.mapaAgendasService.setServicioIntermedio(this.servicioIntermedio);
        this.recargarVistaActiva();
        this.vistaSemana?.recentrarScroll();
    }


    visualizarSemana(semana) {
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        const diaSema = semana.find(dia => !dia.estado);
        this.diaInicio = moment(diaSema.fecha).toDate();
        this.verSemana = true;
        this.verMes = false;
        this.recargarCalendario('semana');
    }

    verAgendas(dia) {
        this.dia = dia;
        // agrupo por agendas
        const agenda_Prestaciones = [];
        const agendas = {};
        dia.prestaciones.forEach(p => {

            if (!agendas[p.agenda.id]) {
                agendas[p.agenda.id] = {
                    Prestaciones: [],
                    agenda: p.agenda,
                    fecha: dia.fecha

                };
            }

            agendas[p.agenda.id].Prestaciones.push(p);

        });

        for (const property in agendas) {

            agenda_Prestaciones.push(agendas[property]);
        }
        this.accion = 'verDetalle';
        this.agendas_dia = agenda_Prestaciones;
    }

    abrirDetalleTurno(evento: { turno: ITurno; agenda: IAgenda }) {
        if (!evento?.turno || !evento?.agenda) {
            return;
        }
        this.slot = null;
        this.turnoSeleccionado = evento.turno;
        this.agendaSeleccionada = evento.agenda;
        this.accion = 'detalleTurno';
        this.resolverPacienteDetalleTurno(evento.turno);
    }

    close() {
        this.limpiarDetalleTurno();
        this.accion = null;
        this.slot = null;
        this.notaErrores = [];
    }

    private limpiarDetalleTurno() {
        this.cancelarPacienteDetalleRequest();
        this.turnoSeleccionado = null;
        this.agendaSeleccionada = null;
        this.pacienteDetalleTurno = null;
        this.cargandoPacienteDetalle = false;
    }

    private cancelarPacienteDetalleRequest() {
        if (this.pacienteDetalleRequest) {
            this.pacienteDetalleRequest.unsubscribe();
            this.pacienteDetalleRequest = undefined;
        }
    }

    private resolverPacienteDetalleTurno(turno: ITurno) {
        this.cancelarPacienteDetalleRequest();
        this.pacienteDetalleTurno = null;
        const paciente = turno?.paciente;
        if (!paciente?.id) {
            this.cargandoPacienteDetalle = false;
            return;
        }
        const id = String(paciente.id);
        const enCache = this.cachePacientesDetalle.get(id);
        if (enCache) {
            this.pacienteDetalleTurno = enCache;
            this.cargandoPacienteDetalle = false;
            return;
        }
        if (this.pacienteDetalleFallidos.has(id)) {
            this.cargandoPacienteDetalle = false;
            return;
        }
        this.cargandoPacienteDetalle = true;
        const turnoIdAlPedir = turno?.id || turno?._id;
        this.pacienteDetalleRequest = this.pacienteService.getById(id).subscribe(
            (ficha) => {
                if ((this.turnoSeleccionado?.id || this.turnoSeleccionado?._id) !== turnoIdAlPedir) {
                    return;
                }
                this.cachePacientesDetalle.set(id, ficha);
                this.pacienteDetalleTurno = ficha;
                this.cargandoPacienteDetalle = false;
            },
            () => {
                if ((this.turnoSeleccionado?.id || this.turnoSeleccionado?._id) !== turnoIdAlPedir) {
                    return;
                }
                this.pacienteDetalleFallidos.add(id);
                this.cargandoPacienteDetalle = false;
            },
        );
    }

    etiquetaPrestacionTurno(turno: ITurno) {
        return this.mapaAgendasService.etiquetaPrestacionTurno(turno);
    }

    iconoAmbitoOrigen(ambito?: AmbitoOrigen | null): string | null {
        return iconoAmbitoOrigenUtil(ambito);
    }

    onSlotSeleccionado(slot: SlotSeleccionado) {
        this.limpiarDetalleTurno();
        const resultado = validarSlotParaDarTurno(
            this.mapaAgendasService.agendas,
            slot,
            this.prestacionesTurnos
        );
        if (!resultado.valido) {
            const mensaje = this.mensajeSlotNoAsignable(resultado.motivo);
            this.plex.info('warning', mensaje);
            this.accion = null;
            this.slot = null;
            return;
        }
        this.slot = slot;
        this.accion = 'turno';
    }

    private mensajeSlotNoAsignable(motivo?: MotivoSlotNoAsignable): string {
        switch (motivo) {
            case 'pasado':
                return 'No se puede dar turno en un horario ya transcurrido.';
            case 'sin_agendas_permitidas':
                return 'No hay agendas para las prestaciones habilitadas en ese horario.';
            case 'dinamica_sin_cupo':
                return 'La agenda dinámica no tiene cupo disponible.';
            case 'sin_turno_disponible':
            default:
                return 'No hay turnos disponibles en ese horario.';
        }
    }

    turnoGuardado() {
        this.close();
        this.recargarVistaActiva();
    }

    onConfirmarInicioPrestacionDetalle() {
        this.ejecutarAccionDetalleTurno('iniciar');
    }

    onAccionDetalleTurno(accion: AccionDetalleTurnoMapa) {
        if (accion === 'darAsistencia') {
            this.detalleTurnoAcciones.confirmarDarAsistencia().then((ok) => {
                if (ok) {
                    this.ejecutarAccionDetalleTurno(accion);
                }
            });
            return;
        }
        if (accion === 'marcarAusencia') {
            const paciente = this.turnoSeleccionado?.paciente;
            const nombre = paciente
                ? `${paciente.apellido || ''} ${paciente.alias || paciente.nombre || ''}`.trim()
                : '';
            this.detalleTurnoAcciones.confirmarMarcarAusencia(nombre).then((ok) => {
                if (ok) {
                    this.ejecutarAccionDetalleTurno(accion);
                }
            });
            return;
        }
        if (accion === 'revertirAusencia') {
            this.detalleTurnoAcciones.confirmarRevertirAusencia().then((ok) => {
                if (ok) {
                    this.ejecutarAccionDetalleTurno(accion);
                }
            });
            return;
        }
        if (accion === 'anularInicio') {
            this.detalleTurnoAcciones.confirmarAnularInicio().then((ok) => {
                if (ok) {
                    this.ejecutarAccionDetalleTurno(accion);
                }
            });
            return;
        }
        this.ejecutarAccionDetalleTurno(accion);
    }

    private ejecutarAccionDetalleTurno(accion: AccionDetalleTurnoMapa) {
        if (!this.turnoSeleccionado || !this.agendaSeleccionada || this.procesandoAccionDetalleTurno) {
            return;
        }
        const turnoId = String(this.turnoSeleccionado.id || this.turnoSeleccionado._id);
        this.procesandoAccionDetalleTurno = true;
        this.detalleTurnoAcciones
            .ejecutar(accion, this.turnoSeleccionado, this.agendaSeleccionada)
            .subscribe({
                next: (resultado) => {
                    this.procesandoAccionDetalleTurno = false;
                    if (resultado.navegoFuera) {
                        return;
                    }
                    this.aplicarCambioLocalTrasAccion(accion);
                    this.sincronizarTurnoTrasAccion(turnoId);
                },
                error: (err) => {
                    this.procesandoAccionDetalleTurno = false;
                    this.plex.info('warning', err?.message || String(err), 'Error');
                    if (accion === 'iniciar') {
                        this.sincronizarTurnoTrasAccion(turnoId);
                    }
                },
            });
    }

    private aplicarCambioLocalTrasAccion(accion: AccionDetalleTurnoMapa) {
        if (!this.turnoSeleccionado) {
            return;
        }
        const turno = { ...this.turnoSeleccionado };
        switch (accion) {
            case 'darAsistencia':
                turno.asistencia = 'asistio';
                turno.horaAsistencia = new Date();
                break;
            case 'marcarAusencia':
                turno.asistencia = 'noAsistio';
                turno.horaAsistencia = undefined;
                break;
            case 'revertirAusencia':
                turno.asistencia = 'sinDatos';
                turno.horaAsistencia = undefined;
                break;
            case 'anularInicio':
                turno.prestacion = undefined;
                break;
            default:
                return;
        }
        this.turnoSeleccionado = turno;
    }

    private sincronizarTurnoTrasAccion(turnoId: string) {
        const mantenerDetalle = this.accion === 'detalleTurno';
        const esperarCalendarioYRebind = () => {
            this.mapaAgendasService.calendario$.pipe(
                skip(1),
                filter((cal) => cal != null),
                first(),
                timeout(20000),
                catchError(() => of(null))
            ).subscribe(() => {
                this.rebindTurnoDetalleDesdeCache(turnoId, mantenerDetalle);
            });
            this.mapaAgendasService.refrescarCalendario();
        };
        if (this.mapaAgendasService.cargando) {
            timer(0, 100).pipe(
                filter(() => !this.mapaAgendasService.cargando),
                first()
            ).subscribe(() => esperarCalendarioYRebind());
        } else {
            esperarCalendarioYRebind();
        }
    }

    private rebindTurnoDetalleDesdeCache(turnoId: string, mantenerDetalle: boolean) {
        if (!mantenerDetalle) {
            return;
        }
        const encontrado = buscarTurnoEnAgendasMapa(this.mapaAgendasService.agendas, turnoId);
        if (encontrado) {
            this.turnoSeleccionado = { ...encontrado.turno };
            this.agendaSeleccionada = encontrado.agenda;
        }
    }

    nuevaNota(horario?: { fecha?: Date; horaInicio?: Date; horaFin?: Date }) {
        if (!this.notasHabilitadas()) {
            return;
        }
        this.notaErrores = [];
        this.notaForm = {
            id: null,
            fecha: moment(horario?.fecha || this.diaInicio).startOf('day').toDate(),
            horaInicio: horario?.horaInicio ?? null,
            horaFin: horario?.horaFin ?? null,
            servicio: this.servicioIntermedio?.id ? this.servicioIntermedio : null,
            texto: ''
        };
        this.accion = 'nota';
    }

    verNota(nota) {
        if (!this.notasHabilitadas() || !nota) {
            return;
        }
        const fechaNota = nota.fecha || nota.horaInicio || this.diaInicio;
        this.notaErrores = [];
        this.notaForm = {
            id: nota.id || nota._id || null,
            _id: nota._id || null,
            fecha: moment(fechaNota).startOf('day').toDate(),
            horaInicio: nota.horaInicio ? moment(nota.horaInicio).toDate() : null,
            horaFin: nota.horaFin ? moment(nota.horaFin).toDate() : null,
            servicio: this.servicioDeLaNota(nota),
            texto: nota.texto || ''
        };
        this.accion = 'nota';
    }

    guardarNota() {
        if (!this.notasHabilitadas()) {
            return;
        }
        const data = this.armarNota();
        if (!data.id && this.notaForm?._id) {
            data.id = this.notaForm._id;
        }
        this.notaErrores = this.validarNota(data);
        if (this.notaErrores.length) {
            return;
        }
        this.notaAgendaService.save(data).subscribe(() => {
            this.recargarVistaActiva();
            this.close();
        }, () => undefined);
    }

    eliminarNota() {
        if (!this.notasHabilitadas()) {
            return;
        }
        const id = this.notaForm?.id || this.notaForm?._id;
        if (!id) {
            return;
        }
        this.notaAgendaService.delete(id).subscribe(() => {
            this.recargarVistaActiva();
            this.close();
        }, () => undefined);
    }

    private notasHabilitadas() {
        return this.modulo === 'rup' && this.mostrarFiltroServicio;
    }

    private servicioDeLaNota(nota) {
        const servicioNota = nota?.servicioIntermedio;
        const servicioId = servicioNota?.id || servicioNota?._id;
        if (!servicioId) {
            return null;
        }
        const encontrado = (this.serviciosIntermedio || []).find(servicio =>
            String(servicio?.id) === String(servicioId)
        );
        return encontrado || {
            id: servicioId,
            nombre: servicioNota.nombre
        };
    }

    private armarNota() {
        const fechaDia = this.notaForm?.fecha ? moment(this.notaForm.fecha).startOf('day') : null;
        const horaInicio = this.combinarFechaHora(fechaDia, this.notaForm?.horaInicio);
        const horaFin = this.combinarFechaHora(fechaDia, this.notaForm?.horaFin);
        const servicio = this.notaForm?.servicio;
        const data: any = {
            texto: (this.notaForm?.texto || '').trim(),
            fecha: fechaDia?.isValid() ? fechaDia.toDate() : null,
            horaInicio: horaInicio?.isValid() ? horaInicio.toDate() : null,
            horaFin: horaFin?.isValid() ? horaFin.toDate() : null
        };
        if (servicio?.id) {
            data.servicioIntermedio = {
                _id: servicio.id,
                nombre: servicio.nombre
            };
        }
        const id = this.notaForm?.id || this.notaForm?._id;
        if (id) {
            data.id = id;
        }
        return data;
    }

    private validarNota(data) {
        const errores = [];
        if (!data?.texto) {
            errores.push('El texto es obligatorio.');
        } else if (data.texto.length > 500) {
            errores.push('El texto no puede superar los 500 caracteres.');
        }
        if (!data?.fecha) {
            errores.push('La fecha es obligatoria.');
        }
        if (!data?.horaInicio) {
            errores.push('La hora de inicio es obligatoria.');
        }
        if (!data?.horaFin) {
            errores.push('La hora de fin es obligatoria.');
        }
        if (!data?.servicioIntermedio?._id) {
            errores.push('El servicio es obligatorio.');
        }
        if (data?.fecha && data?.horaInicio && data?.horaFin) {
            const fecha = moment(data.fecha);
            const horaInicio = moment(data.horaInicio);
            const horaFin = moment(data.horaFin);
            if (!horaFin.isAfter(horaInicio)) {
                errores.push('La hora de fin tiene que ser posterior a la hora de inicio.');
            }
            if (!fecha.isSame(horaInicio, 'day') || !fecha.isSame(horaFin, 'day') || !horaInicio.isSame(horaFin, 'day')) {
                errores.push('La fecha, la hora de inicio y la hora de fin tienen que ser el mismo día.');
            }
        }
        return errores;
    }

    private combinarFechaHora(fecha, hora) {
        if (!fecha || !hora) {
            return null;
        }
        const base = moment(fecha);
        const momentoHora = moment(hora);
        if (!base.isValid() || !momentoHora.isValid()) {
            return null;
        }
        return base.clone().hour(momentoHora.hour()).minute(momentoHora.minute()).second(0).millisecond(0);
    }
}
