import moment from 'moment';
import {
    AfterViewInit,
    Component,
    ElementRef,
    EventEmitter,
    Input,
    OnDestroy,
    OnInit,
    Output,
    ViewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { AmbitoOrigen } from 'src/app/modules/rup/interfaces/prestacion.interface';
import {
    etiquetaAmbitoOrigen as etiquetaAmbitoOrigenUtil,
    iconoAmbitoOrigen as iconoAmbitoOrigenUtil
} from './ambito-origen-icon.util';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { estadoPrestacionParaMapa as estadoPrestacionParaMapaUtil } from './mapa-prestacion-estado.util';
import {
    clasesIndicadorAsistenciaGrillaMapa,
    indicadorAsistenciaGrillaMapa,
} from './mapa-asistencia-indicador.util';
import { SlotSeleccionado } from './dar-turno-slot/dar-turno-slot.interface';
import { bloqueDelTurno, duracionMinutosTurno, validarSlotParaDarTurno } from './dar-turno-slot/slot-turnos.util';
import {
    calcularScrollTopGrillaSemana,
    semanaVisibleIncluyeHoy,
} from './mapa-agenda-semana-scroll.util';
import { indicesSlotsConAgenda } from './mapa-agenda-semana-slot.util';
import {
    MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX,
    MAPA_AGENDAS_GRILLA_HORA_FIN,
    MAPA_AGENDAS_GRILLA_HORA_INICIO,
    MAPA_AGENDAS_GRILLA_INTERVALO_MIN,
} from './mapa-agendas.constants';
import {
    alturaCuerpoDiaPx,
    asignarSubcolumnasNotas,
    asignarSubcolumnasTurnos,
    cantidadFilasGrilla,
    posicionVerticalEvento,
    slotIntersectaTurnoAsignado,
    turnoIntersectaNota,
} from './mapa-agenda-semana-layout.util';
import { MapaAgendasPreferenciasService } from './mapa-agendas-preferencias.service';
import { MapaAgendasService } from './mapa-agendas.service';
import { claveSemana, diasSemana, encabezadosSemana, esMismaSemana } from './semana-calendario.util';
import { MapaHoverService } from './hover/mapa-hover.service';
import {
    tokensBusquedaPacienteMapa,
    turnoCoincideBusquedaPacienteMapa,
} from './mapa-buscar-paciente.util';

@Component({
    selector: 'mapa-agenda-semana',
    templateUrl: 'mapa-agenda-semana.component.html',
    styleUrls: ['mapa-agendas.scss']
})
export class MapaAgendasSemanaComponent implements OnInit, OnDestroy, AfterViewInit {

    public headers: string[] = [];
    public semana = [];
    public readonly horaInicio = MAPA_AGENDAS_GRILLA_HORA_INICIO;
    public readonly horaFin = MAPA_AGENDAS_GRILLA_HORA_FIN;
    public readonly intervalo = MAPA_AGENDAS_GRILLA_INTERVALO_MIN;
    public readonly filaAlturaPx = MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX;
    public indicesSlots: number[] = [];
    public filasHorarias: Array<{ hora: number; topPx: number }> = [];
    public _fecha;
    public semanaSeleccionada;
    @ViewChild('semanaScroll', { static: true }) private semanaScroll?: ElementRef<HTMLElement>;
    private usuarioScrolleo = false;
    private pendienteScrollAutomatico = true;
    private ignorarEventoScroll = false;
    private scrollListener?: () => void;
    @Output() turnoDetalle = new EventEmitter<{ turno: ITurno; agenda: IAgenda }>();
    @Output() notaDetalle = new EventEmitter<any>();
    @Output() slotSeleccionado = new EventEmitter<SlotSeleccionado>();
    @Input() slotClickeable = false;
    @Input() prestacionesTurnos: string[] = [];
    private _terminoBusquedaPaciente = '';
    private _tokensBusquedaPaciente: string[] = [];
    @Input()
    set terminoBusquedaPaciente(value: string | null | undefined) {
        const siguiente = value ?? '';
        if (siguiente === this._terminoBusquedaPaciente) {
            return;
        }
        this._terminoBusquedaPaciente = siguiente;
        this._tokensBusquedaPaciente = tokensBusquedaPacienteMapa(siguiente);
        if (this.calendario && this._fecha) {
            this.proyectarSemana();
        }
    }
    get busquedaPacienteActiva(): boolean {
        return this._tokensBusquedaPaciente.length > 0;
    }

    get totalSlots(): number {
        return cantidadFilasGrilla(this.horaInicio, this.horaFin, this.intervalo);
    }

    get alturaCuerpoDiaPx(): number {
        return alturaCuerpoDiaPx(this.configGrillaLayout);
    }

    get slotsPorHora(): number {
        return 60 / this.intervalo;
    }

    private get configGrillaLayout() {
        return {
            horaInicio: this.horaInicio,
            horaFin: this.horaFin,
            intervaloMin: this.intervalo,
            filaAlturaPx: this.filaAlturaPx,
        };
    }
    calendario: any;
    @Input()
    set fecha(value: any) {
        if (value && this._fecha) {
            const primerDia = this.preferencias.primerDiaSemana;
            const claveNueva = claveSemana(value, primerDia);
            const claveAnterior = claveSemana(this._fecha, primerDia);
            if (claveNueva !== claveAnterior) {
                this.mapaHoverService.ocultar();
                this.prepararScrollAutomaticoNavegacion();
            }
        }
        this._fecha = value;
        this.proyectarSemana();
    }
    private subscription: Subscription;


    constructor(
        private mapaAgendaService: MapaAgendasService,
        private preferencias: MapaAgendasPreferenciasService,
        private mapaHoverService: MapaHoverService,
    ) { }

    ngOnInit() {
        this.headers = encabezadosSemana(this.preferencias.primerDiaSemana);
        this.subscription = this.mapaAgendaService.calendario$.subscribe(calendario => {
            this.mapaHoverService.ocultar();
            this.calendario = calendario;
            this.proyectarSemana();
        });


    }

    ngAfterViewInit() {
        const elemento = this.semanaScroll?.nativeElement;
        if (!elemento) {
            return;
        }
        this.scrollListener = () => {
            if (this.ignorarEventoScroll) {
                return;
            }
            this.usuarioScrolleo = true;
        };
        elemento.addEventListener('scroll', this.scrollListener, { passive: true });
    }

    ngOnDestroy() {
        const elemento = this.semanaScroll?.nativeElement;
        if (elemento && this.scrollListener) {
            elemento.removeEventListener('scroll', this.scrollListener);
        }
        if (this.subscription) {
            this.subscription.unsubscribe();
        }
        this.mapaHoverService.destruir();
    }

    /** Invocado desde el shell al cambiar servicio intermedio (D4). */
    recentrarScroll() {
        this.prepararScrollAutomaticoNavegacion();
    }

    private prepararScrollAutomaticoNavegacion() {
        this.usuarioScrolleo = false;
        this.pendienteScrollAutomatico = true;
    }

    private cargarSemana() {
        const primerDia = this.preferencias.primerDiaSemana;
        const fechas = diasSemana(this._fecha, primerDia);
        this.semana = this.headers.map((nombre, index) => ({
            nombre,
            fecha: fechas[index],
            turnos: [],
            notas: [],
        }));
        this.cargarTabla();
    }

    private cargarTabla() {
        const totalSlots = this.totalSlots;
        this.indicesSlots = Array.from({ length: totalSlots }, (_, index) => index);
        this.filasHorarias = [];
        for (let index = 0; index < totalSlots; index += this.slotsPorHora) {
            const minutos = index * this.intervalo;
            this.filasHorarias.push({
                hora: this.horaInicio + Math.floor(minutos / 60),
                topPx: index * this.filaAlturaPx,
            });
        }

        const configGrilla = {
            horaInicio: this.horaInicio,
            horaFin: this.horaFin,
            intervalo: this.intervalo,
        };
        const agendas = this.mapaAgendaService.agendas;

        this.semana.forEach(dia => {
            dia.slotsConAgenda = indicesSlotsConAgenda(
                agendas,
                dia.fecha,
                totalSlots,
                configGrilla,
            );

            const turnos = this.turnosDelDia(dia);
            const turnosLayout = asignarSubcolumnasTurnos(turnos, this.filaAlturaPx);
            const notasBase = this.notasDelDia(dia);
            const notas = asignarSubcolumnasNotas(notasBase, this.filaAlturaPx);
            this.marcarTurnosConNotaSolapada(turnosLayout, notas);
            dia.turnos = turnosLayout;
            dia.notas = notas;

            dia.slotsDarTurno = [];
            dia.accionesDarTurnoOcupado = [];
            for (let index = 0; index < totalSlots; index++) {
                const slot = this.slotSeleccionadoDesdeIndice(dia, index);
                const { valido } = validarSlotParaDarTurno(agendas, slot, this.prestacionesTurnos);
                const ocupadoPorTurno = slotIntersectaTurnoAsignado(
                    index,
                    this.filaAlturaPx,
                    turnosLayout,
                );
                dia.slotsDarTurno.push(valido && !ocupadoPorTurno);
                if (valido && ocupadoPorTurno) {
                    dia.accionesDarTurnoOcupado.push({
                        indiceSlot: index,
                        topPx: index * this.filaAlturaPx,
                        heightPx: this.filaAlturaPx,
                    });
                }
            }
        });

        // F8: el refresh automático solo reproyecta datos; no recentra scroll salvo navegación explícita.
        if (this.pendienteScrollAutomatico) {
            this.programarScrollAutomatico();
        }
    }

    private programarScrollAutomatico() {
        if (this.usuarioScrolleo) {
            this.pendienteScrollAutomatico = false;
            return;
        }
        requestAnimationFrame(() => {
            this.aplicarScrollAutomatico();
            this.pendienteScrollAutomatico = false;
        });
    }

    private aplicarScrollAutomatico() {
        const elemento = this.semanaScroll?.nativeElement;
        if (!elemento || !this._fecha || this.usuarioScrolleo) {
            return;
        }
        const primerDia = this.preferencias.primerDiaSemana;
        const incluyeHoy = semanaVisibleIncluyeHoy(this._fecha, primerDia);
        const scrollTop = calcularScrollTopGrillaSemana({
            semanaIncluyeHoy: incluyeHoy,
            horaInicio: this.horaInicio,
            intervaloMin: this.intervalo,
            alturaFilaPx: this.filaAlturaPx,
        });
        this.ignorarEventoScroll = true;
        elemento.scrollTop = scrollTop;
        requestAnimationFrame(() => {
            this.ignorarEventoScroll = false;
        });
    }

    private marcarTurnosConNotaSolapada(
        turnos: Array<{ conNotaSolapada?: boolean; topPx: number; heightPx: number }>,
        notas: Array<{ topPx: number; heightPx: number }>,
    ) {
        turnos.forEach(turno => {
            turno.conNotaSolapada = notas.some(nota => turnoIntersectaNota(turno, nota));
        });
    }

    private turnosDelDia(dia) {
        const vistos = new Set<string>();
        const turnos = [];
        const diaSemana = this.semanaSeleccionada?.find(item =>
            item.fecha && moment(dia.fecha).isSame(item.fecha, 'day')
        );

        diaSemana?.prestaciones?.forEach(prestacion => {
            if (!prestacion.color) {
                return;
            }
            prestacion.turnosPorPrestacion?.forEach(turno => {
                const estadoOk = turno?.estado === 'asignado' || turno?.estado === 'turnoDoble';
                if (!estadoOk || !turno.paciente || !turno.horaInicio) {
                    return;
                }
                const id = turno.id || turno._id;
                const idTurno = id ? String(id) : null;
                if (idTurno && vistos.has(idTurno)) {
                    return;
                }
                if (idTurno) {
                    vistos.add(idTurno);
                }
                const posicion = this.posicionTurno(turno, prestacion.agenda, dia);
                if (!posicion) {
                    return;
                }
                const nombre = this.nombrePaciente(turno.paciente);
                const hora = moment(turno.horaInicio).format('HH:mm');
                const clave = this.mapaAgendaService.conceptoMapaTurno(turno);
                const colorResuelto = clave
                    ? this.mapaAgendaService.colorConcepto(clave.conceptId)
                    : undefined;
                turnos.push({
                    topPx: posicion.topPx,
                    heightPx: posicion.heightPx,
                    turno,
                    agenda: prestacion.agenda,
                    color: colorResuelto || prestacion.color,
                    iniciales: this.iniciales(turno.paciente),
                    ariaLabel: nombre ? `${nombre} ${hora}` : hora,
                    indicadorAsistencia: indicadorAsistenciaGrillaMapa(turno),
                    coincideBusqueda: turnoCoincideBusquedaPacienteMapa(turno, this._tokensBusquedaPaciente),
                });
            });
        });

        return turnos;
    }

    private posicionTurno(turno, agenda, dia) {
        const inicio = moment(turno.horaInicio);
        const duracion = this.duracionMinutos(turno, agenda);
        const fin = moment(inicio).add(duracion, 'minutes');
        return posicionVerticalEvento(inicio, fin, dia.fecha, this.configGrillaLayout);
    }

    private duracionMinutos(turno, agenda) {
        const bloque = bloqueDelTurno(turno, agenda);
        const minutos = bloque ? duracionMinutosTurno(bloque) : 0;
        return minutos > 0 ? minutos : this.intervalo;
    }

    private iniciales(paciente) {
        if (!paciente) {
            return '?';
        }
        const apellido = (paciente.apellido || '').trim();
        const nombre = (paciente.alias || paciente.nombre || '').trim();
        return (apellido.charAt(0) + nombre.charAt(0)).toUpperCase() || '?';
    }

    private nombrePaciente(paciente) {
        if (!paciente) {
            return '';
        }
        if (paciente.alias) {
            return `${paciente.apellido || ''}, ${paciente.alias}`.replace(/^,\s*/, '');
        }
        if (paciente.apellido && paciente.nombre) {
            return `${paciente.apellido}, ${paciente.nombre}`;
        }
        return paciente.apellido || paciente.nombre || '';
    }

    iconoAmbitoOrigen(ambito?: AmbitoOrigen | null): string | null {
        return iconoAmbitoOrigenUtil(ambito);
    }

    etiquetaAmbitoOrigen(ambito?: AmbitoOrigen | null): string | null {
        return etiquetaAmbitoOrigenUtil(ambito);
    }

    claseEstadoPrestacionMapa(turno?: ITurno | null): Record<string, boolean> {
        const estado = turno ? estadoPrestacionParaMapaUtil(turno) : null;
        return {
            'paciente--prestacion-ejecucion': estado === 'ejecucion',
            'paciente--prestacion-validada': estado === 'validada',
            ...clasesIndicadorAsistenciaGrillaMapa(turno),
        };
    }

    private notasDelDia(dia) {
        const diaSemana = this.semanaSeleccionada?.find(item =>
            item.fecha && moment(dia.fecha).isSame(item.fecha, 'day')
        );
        const fuente = Array.isArray(diaSemana?.notas) ? diaSemana.notas : [];
        const notas = [];
        fuente.forEach(nota => {
            const posicion = this.posicionNota(nota, dia);
            if (!posicion) {
                return;
            }
            notas.push({
                topPx: posicion.topPx,
                heightPx: posicion.heightPx,
                nota,
                texto: nota?.texto || '',
                titulo: this.tituloNota(nota)
            });
        });
        return notas;
    }

    private posicionNota(nota, dia) {
        if (!nota?.horaInicio || !nota?.horaFin) {
            return null;
        }
        return posicionVerticalEvento(
            nota.horaInicio,
            nota.horaFin,
            dia.fecha,
            this.configGrillaLayout,
            1,
        );
    }

    private tituloNota(nota) {
        const servicio = nota?.servicioIntermedio?.nombre || '';
        const inicio = moment(nota.horaInicio).format('HH:mm');
        const fin = moment(nota.horaFin).format('HH:mm');
        const texto = nota?.texto || '';
        return [servicio, `${inicio}-${fin}`, texto].filter(parte => !!parte).join(' ');
    }

    private proyectarSemana() {
        if (!this.calendario || !this._fecha) {
            return;
        }
        const primerDia = this.preferencias.primerDiaSemana;
        this.semanaSeleccionada = this.calendario.find(dias =>
            dias.some(
                dia => dia.fecha && esMismaSemana(dia.fecha, this._fecha, primerDia),
            ),
        );
        if (this.semanaSeleccionada) {
            this.cargarSemana();
        }
    }

    detalleTurno(celda) {
        if (!celda?.turno) {
            return;
        }
        this.turnoDetalle.emit({
            turno: celda.turno,
            agenda: celda.agenda,
        });
    }

    detalleNota(celda) {
        if (!celda?.nota) {
            return;
        }
        this.notaDetalle.emit(celda.nota);
    }

    private slotSeleccionadoDesdeIndice(dia: { fecha?: Date }, indiceFila: number): SlotSeleccionado {
        const minutos = indiceFila * this.intervalo;
        const horaInicio = moment(dia.fecha)
            .startOf('day')
            .add(this.horaInicio, 'hours')
            .add(minutos, 'minutes')
            .toDate();
        const horaFin = moment(horaInicio).add(this.intervalo, 'minutes').toDate();
        return {
            fecha: moment(dia.fecha).startOf('day').toDate(),
            horaInicio,
            horaFin
        };
    }

    slotClick(indiceDia: number, indiceFila: number) {
        if (!this.slotClickeable) {
            return;
        }
        const dia = this.semana[indiceDia];
        if (!dia?.fecha) {
            return;
        }
        this.slotSeleccionado.emit(this.slotSeleccionadoDesdeIndice(dia, indiceFila));
    }


}
