import { Auth } from '@andes/auth';
import { Injectable } from '@angular/core';
import moment from 'moment';
import { BehaviorSubject, forkJoin, of, Subscription } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { ITipoPrestacion } from 'src/app/interfaces/ITipoPrestacion';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import { ConceptosTurneablesService } from '../../../../services/conceptos-turneables.service';
import { AgendaService } from '../../../../services/turnos/agenda.service';
import { MapaAgendaColoresService, MapaAgendaColorResuelto, MapaAgendaColoresResolverParams } from './mapa-agenda-colores.service';
import { NotaAgendaService } from './nota-agenda.service';

export type AlcanceCalendario = 'semana' | 'mes';

@Injectable({ providedIn: 'root' })
export class MapaAgendasService {
    public calendario$ = new BehaviorSubject<any[]>(null);
    conceptosTurneables;
    fecha;
    agendas;
    public calendario;
    tiposPrestacion = new Map<string, ITipoPrestacion>();
    prestacionesPermisos;
    servicioIntermedio;
    requiereServicioIntermedio = false;
    modoRup = false;
    notas = [];
    alcanceActual: AlcanceCalendario = 'semana';
    /** True mientras hay un GET de agendas (carga completa o refresh) en vuelo. */
    cargando = false;

    private cargaSub?: Subscription;
    private rangoDesde: Date;
    private rangoHasta: Date;
    /** Conceptos + colores ya fusionados para el servicio intermedio actual (o sin SI en citas). */
    private metadataColoresLista = false;
    private servicioIntermedioIdColores: string | null = null;

    constructor(
        private agendaService: AgendaService,
        private conceptoTurneablesService: ConceptosTurneablesService,
        private notaAgendaService: NotaAgendaService,
        private mapaAgendaColoresService: MapaAgendaColoresService,
        private auth: Auth
    ) { }

    public setPermisos(permisos: string) {
        this.modoRup = permisos.startsWith('rup:');
        this.prestacionesPermisos = this.auth.getPermissions(permisos);
    }

    public setServicioIntermedio(servicio) {
        this.servicioIntermedio = servicio || null;
    }

    public setRequiereServicioIntermedio(requiere: boolean) {
        this.requiereServicioIntermedio = requiere;
    }

    /** Limpia datos de una visita anterior (servicio root — D5). */
    public resetParaNuevaVisita() {
        this.cargaSub?.unsubscribe();
        this.cargaSub = undefined;
        this.cargando = false;
        this.calendario$.next(null);
        this.calendario = null;
        this.agendas = null;
        this.notas = [];
        this.tiposPrestacion.clear();
        this.conceptosTurneables = undefined;
        this.metadataColoresLista = false;
        this.servicioIntermedioIdColores = null;
    }

    public cargarAgendasMes(fecha) {
        return this.cargarCalendario(fecha, 'mes');
    }

    public cargarCalendario(fecha, alcance: AlcanceCalendario) {
        if (this.requiereServicioIntermedio && !this.servicioIntermedio?.id) {
            return;
        }
        if (this.cargando) {
            return;
        }
        this.fecha = fecha;
        this.alcanceActual = alcance;
        this.aplicarRango(fecha, alcance);

        const servicioId = this.servicioIntermedio?.id || null;
        const necesitaMetadataColores =
            !this.metadataColoresLista || this.servicioIntermedioIdColores !== servicioId;

        if (!necesitaMetadataColores) {
            this.cargarAgendasYNotas();
            return;
        }

        const parametros = this.parametrosAgendas();

        const notas$ = this.notasCalendario$();

        const colores$ = servicioId
            ? this.mapaAgendaColoresService
                .resolver(this.parametrosColores())
                .pipe(catchError(() => of([] as MapaAgendaColorResuelto[])))
            : of([] as MapaAgendaColorResuelto[]);

        this.cargaSub?.unsubscribe();
        this.cargando = true;

        this.cargaSub = forkJoin([
            this.conceptoTurneablesService.getAll(),
            this.agendaService.get(parametros),
            notas$,
            colores$
        ]).pipe(
            finalize(() => {
                this.cargando = false;
            })
        ).subscribe(([conceptosTurneables, agendas, notas, coloresResueltos]) => {
            this.tipoPrestacionesColor(conceptosTurneables, coloresResueltos || []);
            this.metadataColoresLista = true;
            this.servicioIntermedioIdColores = servicioId;
            this.agendas = agendas;
            this.notas = notas || [];
            this.armarCalendario();
        });
    }

    /**
     * Refresh silencioso: solo agendas y notas; reutiliza colores y conceptos en memoria (D6).
     */
    public refrescarCalendario() {
        if (this.requiereServicioIntermedio && !this.servicioIntermedio?.id) {
            return;
        }
        if (this.cargando || !this.fecha) {
            return;
        }
        this.cargarAgendasYNotas();
    }

    private notasCalendario$() {
        return this.modoRup
            ? this.notaAgendaService.search(this.parametrosNotas()).pipe(catchError(() => of([])))
            : of([]);
    }

    /** Solo agendas y notas del rango actual; tipos/color ya en memoria. */
    private cargarAgendasYNotas() {
        const parametros = this.parametrosAgendas();

        this.cargaSub?.unsubscribe();
        this.cargando = true;

        this.cargaSub = forkJoin([
            this.agendaService.get(parametros),
            this.notasCalendario$()
        ]).pipe(
            catchError(() => of(null)),
            finalize(() => {
                this.cargando = false;
            })
        ).subscribe(resultado => {
            if (!resultado) {
                return;
            }
            const [agendas, notas] = resultado;
            this.agendas = agendas;
            this.notas = notas || [];
            this.armarCalendario();
        });
    }

    private aplicarRango(fecha, alcance: AlcanceCalendario) {
        if (alcance === 'semana') {
            const inicioSemana = moment(fecha).startOf('week');
            this.rangoDesde = inicioSemana.clone().startOf('day').toDate();
            this.rangoHasta = inicioSemana.clone().add(6, 'days').endOf('day').toDate();
        } else {
            this.rangoDesde = moment(fecha).startOf('month').startOf('day').toDate();
            this.rangoHasta = moment(fecha).endOf('month').endOf('day').toDate();
        }
    }

    private parametrosAgendas() {
        const parametros: any = {
            fechaDesde: this.rangoDesde,
            fechaHasta: this.rangoHasta,
            organizacion: this.auth.organizacion.id,
            populate: 'prestaciones',
        };
        if (this.servicioIntermedio?.id) {
            parametros.servicioIntermedio = this.servicioIntermedio.id;
        }
        return parametros;
    }

    private parametrosNotas() {
        const desde = moment(this.rangoDesde).format('YYYY-MM-DD');
        const hasta = moment(this.rangoHasta).format('YYYY-MM-DD');
        const params: any = {
            fecha: `${desde}|${hasta}`
        };
        if (this.servicioIntermedio?.id) {
            params.servicioIntermedio = this.servicioIntermedio.id;
        }
        return params;
    }

    private parametrosColores(): MapaAgendaColoresResolverParams {
        const params: MapaAgendaColoresResolverParams = {};
        if (this.servicioIntermedio?.id) {
            params.servicioIntermedio = this.servicioIntermedio.id;
        }
        return params;
    }

    private armarCalendario() {
        if (this.alcanceActual === 'semana') {
            this.cargarSemanaEnCalendario();
        } else {
            this.cargarMes();
        }
    }

    private cargarSemanaEnCalendario() {
        const inicioSemana = moment(this.fecha).startOf('week');
        const week = [];
        for (let c = 0; c < 7; c++) {
            const dia = inicioSemana.clone().weekday(c).toDate();
            week.push({
                fecha: dia,
                prestaciones: [],
                totalPorPrestacion: [],
                notas: this.notasDelDia(dia)
            });
        }
        this.calendario = [week];
        this.cargarTabla();
    }

    private tipoPrestacionesColor(conceptosTurneables: ITipoPrestacion[], coloresResueltos: MapaAgendaColorResuelto[]) {
        this.tiposPrestacion.clear();
        const conceptosServicio = this.servicioIntermedio?.conceptosTurneables || [];
        if (this.servicioIntermedio) {
            const conceptIds = conceptosServicio.map(tipo => tipo.conceptId);
            this.conceptosTurneables = conceptosTurneables.filter(x => conceptIds.indexOf(x.conceptId) >= 0);
        } else if (this.prestacionesPermisos && this.prestacionesPermisos[0] === '*') {
            this.conceptosTurneables = conceptosTurneables;
        } else {
            this.conceptosTurneables = conceptosTurneables.filter((x) => this.prestacionesPermisos?.indexOf(x.id) >= 0);
        }

        const colorResuelto = new Map<string, string>();
        (coloresResueltos || []).forEach(regla => colorResuelto.set(regla.conceptId, regla.color));

        this.conceptosTurneables.forEach(tipoPrestacion => {
            const color = colorResuelto.get(tipoPrestacion.conceptId) ?? tipoPrestacion.color;
            if (color) {
                this.tiposPrestacion.set(tipoPrestacion.conceptId, { ...tipoPrestacion, color });
            }
        });

        (coloresResueltos || []).forEach(regla => {
            if (!this.tiposPrestacion.has(regla.conceptId)) {
                this.tiposPrestacion.set(regla.conceptId, {
                    conceptId: regla.conceptId,
                    color: regla.color
                } as ITipoPrestacion);
            }
        });
    }


    private cargarMes() {
        this.calendario = [];
        const inicio = moment(this.fecha).startOf('month').startOf('week');
        const ultimoDiaMes = moment(this.fecha).endOf('month');
        const primerDiaMes = moment(this.fecha).startOf('month');
        const cantidadSemanas = Math.ceil(moment(this.fecha).endOf('month').endOf('week').diff(moment(this.fecha).startOf('month').startOf('week'), 'weeks', true));

        for (let r = 1; r <= cantidadSemanas; r++) {
            const week = [];
            this.calendario.push(week);

            for (let c = 1; c <= 7; c++) {
                const dia = inicio.toDate();
                const isThisMonth = inicio.isSameOrBefore(ultimoDiaMes) && inicio.isSameOrAfter(primerDiaMes);
                if (isThisMonth) {
                    week.push({
                        fecha: dia,
                        prestaciones: [],
                        totalPorPrestacion: [],
                        notas: this.notasDelDia(dia)
                    });
                } else {
                    week.push({ estado: 'vacio' });
                }
                inicio.add(1, 'day');
            }

        }

        this.cargarTabla();
    }

    private notasDelDia(fecha) {
        return (this.notas || []).filter(nota =>
            moment(nota.fecha).isSame(fecha, 'day') || moment(nota.horaInicio).isSame(fecha, 'day')
        );
    }


    private cargarTabla() {
        this.calendario.forEach(semana => {
            semana.forEach(dia => {
                if (dia.estado !== 'vacio') {
                    let turnosAgenda = [];
                    this.agendas.forEach(agenda => {
                        const turnosAgendaBloques = [];
                        let disponible = 0;
                        if (moment(dia.fecha).isSame(agenda.horaInicio, 'day')) {
                            agenda.bloques?.forEach((bloque) => {
                                const asignado = bloque.turnos.filter(turno => turno.estado === 'asignado');
                                disponible = disponible + bloque.turnos.filter(turno => turno.estado === 'disponible').length;

                                asignado.forEach(turnoBloque => {
                                    turnosAgendaBloques.push(turnoBloque);
                                });
                            });
                            turnosAgenda = [...agenda.sobreturnos, ...turnosAgendaBloques];
                            this.ordenarPrestacionesAgendas(dia, turnosAgenda, agenda, disponible);
                        }

                    });
                    this.getColor(dia.prestaciones);
                    dia.prestaciones = dia.prestaciones.filter(p => p.color);
                    this.ordenarInformacionCalendario(dia);
                }

            });

        });
        this.calendario$.next(this.calendario);
    }


    public colorConcepto(conceptId: string): string | undefined {
        return this.tiposPrestacion.get(conceptId)?.color;
    }

    private getColor(prestacionesDia) {
        prestacionesDia.forEach(prestacionDia => {
            const color = this.colorConcepto(prestacionDia.tipoPrestacion_id);
            if (color) {
                prestacionDia['color'] = color;
            }
        });

    }

    private ordenarInformacionCalendario(dia) {
        const prestacionesDelDia = dia.prestaciones;
        let prestacionesTipo;
        const totalesDiaPrestacion = [];
        if (prestacionesDelDia.length > 0) {

            this.tiposPrestacion.forEach(prestacion => {
                let asignado = 0;
                let disponible = 0;
                prestacionesTipo = prestacionesDelDia.filter(p => prestacion.conceptId === p.tipoPrestacion_id);
                if (prestacionesTipo.length > 0) {
                    prestacionesTipo.forEach(prestaciontipo => {
                        asignado = asignado + prestaciontipo.turnosPorPrestacion.length;
                        disponible = disponible + prestaciontipo.disponible;
                    });

                    const cantidadTotalDiaPrestacion = {
                        nombrePrestacion: prestacionesTipo[0].nombre,
                        asignado: asignado,
                        disponible: disponible,
                        color: prestacion.color,
                        id_tipo_prestacion: prestacionesTipo[0].tipoPrestacion_id,
                        porcentajeAsignado: asignado * 100 / (asignado + disponible),
                        porcentajeDisponible: disponible * 100 / (asignado + disponible)
                    };

                    totalesDiaPrestacion.push(cantidadTotalDiaPrestacion);

                }
                dia.totalPorPrestacion = totalesDiaPrestacion;


            });

        }


    }


    /**
     * Clave de color y agrupación del mapa: procedimiento del turno si existe; si no, tipoPrestacion.
     */
    public conceptoMapaTurno(turno: ITurno): { conceptId: string; nombre: string } | null {
        const proc = turno.procedimiento;
        if (proc?.conceptId) {
            return {
                conceptId: proc.conceptId,
                nombre: proc.term || proc.fsn || proc.conceptId
            };
        }
        const tipo = turno.tipoPrestacion;
        if (tipo?.conceptId) {
            return {
                conceptId: tipo.conceptId,
                nombre: tipo.term || tipo.conceptId
            };
        }
        return null;
    }

    public etiquetaPrestacionTurno(turno: ITurno): string {
        return this.conceptoMapaTurno(turno)?.nombre ?? '';
    }

    private ordenarPrestacionesAgendas(dia, turnosAgenda, agenda, disponible) {
        const turnosPrestacion = {};
        const aux = [];
        if (turnosAgenda.length === 0 && disponible > 0) {
            const turnoPrestacion = {
                turnosPorPrestacion: [],
                tipoPrestacion_id: agenda.tipoPrestaciones[0].conceptId,
                nombre: agenda.tipoPrestaciones[0].term,
                agenda: agenda,
                disponible: disponible

            };
            dia.prestaciones.push(turnoPrestacion);
        }


        turnosAgenda.forEach(turno => {
            const clave = this.conceptoMapaTurno(turno);
            if (!clave) {
                return;
            }

            if (!turnosPrestacion[clave.conceptId]) {
                turnosPrestacion[clave.conceptId] = {
                    turnosPorPrestacion: [],
                    tipoPrestacion_id: clave.conceptId,
                    nombre: clave.nombre,
                    agenda: agenda,
                    disponible: 0
                };
            }

            turnosPrestacion[clave.conceptId].turnosPorPrestacion.push(turno);
        });


        for (const property in turnosPrestacion) {

            aux.push(turnosPrestacion[property]);

        }
        if (aux.length > 0) {
            aux[0].disponible = disponible;
            aux.forEach(a => dia.prestaciones.push(a));

        }

    }

}
