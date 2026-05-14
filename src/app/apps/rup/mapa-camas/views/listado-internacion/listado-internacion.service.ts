import { Injectable } from '@angular/core';
import { IPrestacion } from '../../../../../modules/rup/interfaces/prestacion.interface';
import { Observable, BehaviorSubject, combineLatest } from 'rxjs';
import { switchMap, map, auditTime } from 'rxjs/operators';
import { MapaCamasHTTP } from '../../services/mapa-camas.http';
import { cache } from '@andes/shared';
import moment from 'moment';
import { IInformeEstadistica } from 'src/app/modules/rup/interfaces/informe-estadistica.interface';

@Injectable()
export class ListadoInternacionService {

    // Las capas que no son estadística siguen trabajando con prestaciones.
    public listaInternacion$: Observable<IPrestacion[]>;
    public listaInternacionFiltrada$: Observable<IPrestacion[]>;
    // La capa estadística utiliza el nuevo esquema de informes estadísticos.
    public listaInformesEstadistica$: Observable<IInformeEstadistica[]>;
    public listaInformesEstadisticaFiltrada$: Observable<IInformeEstadistica[]>;

    public pacienteText = new BehaviorSubject<string>(null);
    public fechaIngresoDesde = new BehaviorSubject<Date>(moment().subtract(1, 'months').toDate());
    public fechaIngresoHasta = new BehaviorSubject<Date>(moment().toDate());
    public fechaEgresoDesde = new BehaviorSubject<Date>(null);
    public fechaEgresoHasta = new BehaviorSubject<Date>(null);
    public unidadOrganizativa = new BehaviorSubject<any>(null);
    public estado = new BehaviorSubject<any>(null);
    public obraSocial = new BehaviorSubject<any[]>(null);
    public refresh = new BehaviorSubject<any>(null);
    public missingFilters$: Observable<boolean>;
    public fechasIngreso$: Observable<boolean>;
    public fechasEgreso$: Observable<boolean>;

    constructor(
        private mapaHTTP: MapaCamasHTTP,
    ) {
        this.listaInternacion$ = combineLatest([
            this.fechaIngresoDesde,
            this.fechaIngresoHasta,
            this.fechaEgresoDesde,
            this.fechaEgresoHasta
        ]).pipe(
            auditTime(1),
            switchMap(([fechaIngresoDesde, fechaIngresoHasta, fechaEgresoDesde, fechaEgresoHasta]) => {
                const filtros = {
                    fechaIngresoDesde,
                    fechaIngresoHasta,
                    fechaEgresoDesde,
                    fechaEgresoHasta,
                };
                return this.mapaHTTP.getPrestacionesInternacion(filtros);
            }),
            cache()
        );

        this.listaInformesEstadistica$ = combineLatest([
            this.fechaIngresoDesde,
            this.fechaIngresoHasta,
            this.fechaEgresoDesde,
            this.fechaEgresoHasta
        ]).pipe(
            auditTime(1),
            switchMap(([fechaIngresoDesde, fechaIngresoHasta, fechaEgresoDesde, fechaEgresoHasta]) => {
                const filtros = {
                    fechaIngresoDesde,
                    fechaIngresoHasta,
                    fechaEgresoDesde,
                    fechaEgresoHasta,
                };
                return this.mapaHTTP.getInformesEstadistica(filtros);
            }),
            cache()
        );

        this.listaInternacionFiltrada$ = combineLatest([
            this.listaInternacion$,
            this.pacienteText,
            this.estado,
            this.obraSocial,
            this.unidadOrganizativa
        ]).pipe(
            map(([listaInternacion, paciente, estado, obraSocial, unidad]) =>
                this.filtrarListaInternacion(listaInternacion, paciente, estado, obraSocial, unidad)
            )
        );

        this.listaInformesEstadisticaFiltrada$ = combineLatest([
            this.listaInformesEstadistica$,
            this.pacienteText,
            this.estado,
            this.obraSocial,
            this.unidadOrganizativa
        ]).pipe(
            map(([listaInformes, paciente, estado, obraSocial, unidad]) =>
                this.filtrarInformesEstadistica(listaInformes, { paciente, estado, obraSocial, unidad })
            )
        );

        this.missingFilters$ = combineLatest([
            this.fechaIngresoDesde,
            this.fechaIngresoHasta,
            this.fechaEgresoDesde,
            this.fechaEgresoHasta
        ]).pipe(
            map(([ingresoDesde, ingresoHasta, egresoDesde, egresoHasta]) => {
                return !(
                    (moment(ingresoDesde).isValid() && moment(ingresoHasta).isValid()) ||
                    (moment(egresoDesde).isValid() && moment(egresoHasta).isValid())
                );
            })
        ), cache();

        this.fechasIngreso$ = combineLatest([
            this.fechaIngresoDesde,
            this.fechaIngresoHasta,
            this.fechaEgresoDesde,
            this.fechaEgresoHasta
        ]).pipe(
            map(([fechaIngresoDesde, fechaIngresoHasta, fechaEgresoDesde, fechaEgresoHasta]) => {
                const algunaFechaCorrecta = !!fechaIngresoDesde || !!fechaIngresoHasta || !!fechaEgresoDesde || !!fechaEgresoHasta;
                return algunaFechaCorrecta;
            })
        );
    }

    filtrarListaInternacion(listaInternacion: IPrestacion[], paciente: string, estado: string, obraSocial: any, unidad: any) {
        let listaInternacionFiltrada = listaInternacion;

        if (paciente) {
            const esNumero = Number.isInteger(Number(paciente));
            if (esNumero) {
                listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) =>
                    (internacion.paciente.documento?.includes(paciente) || internacion.paciente?.numeroIdentificacion?.includes(paciente)));
            } else {
                listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) => (internacion.paciente.nombre.toLowerCase().includes(paciente.toLowerCase()) ||
                    internacion.paciente.alias?.toLowerCase().includes(paciente.toLowerCase()) ||
                    internacion.paciente.apellido.toLowerCase().includes(paciente.toLowerCase()))
                );
            }
        }
        if (estado) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) =>
                internacion.estados[internacion.estados.length - 1].tipo === estado
            );
        } else {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IInformeEstadistica) =>
                internacion.estados[internacion.estados.length - 1].tipo !== 'anulada'
            );
        }
        if (obraSocial) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter(
                (internacion: IPrestacion) => {
                    if (obraSocial._id === 'sin-obra-social') {
                        return !internacion.paciente.obraSocial;
                    }
                    return internacion.paciente.obraSocial?.nombre === obraSocial.nombre;
                }
            );
        }

        if (unidad) {
            listaInternacionFiltrada = listaInternacionFiltrada.filter((internacion: IPrestacion) =>
                internacion.unidadOrganizativa?.term === unidad.term
            );
        }

        return listaInternacionFiltrada;
    }

    filtrarInformesEstadistica(informes: IInformeEstadistica[], filtros: any) {
        const { paciente, estado, obraSocial, unidad } = filtros || {};

        let listaFiltrada = informes || [];

        if (paciente) {
            const esNumero = Number.isInteger(Number(paciente));
            if (esNumero) {
                listaFiltrada = listaFiltrada.filter((i) =>
                    i.paciente?.documento?.includes(paciente) ||
                    i.paciente?.numeroIdentificacion?.includes(paciente)
                );
            } else {
                const valor = paciente.toLowerCase();
                listaFiltrada = listaFiltrada.filter((i) =>
                    i.paciente?.nombre?.toLowerCase().includes(valor) ||
                    i.paciente?.apellido?.toLowerCase().includes(valor) ||
                    i.paciente?.alias?.toLowerCase().includes(valor)
                );
            }
        }

        if (estado) {
            listaFiltrada = listaFiltrada.filter((i) =>
                (i.estadoActual?.tipo || i.estados?.[i.estados.length - 1]?.tipo) === estado
            );
        } else {
            listaFiltrada = listaFiltrada.filter((i) =>
                (i.estadoActual?.tipo || i.estados?.[i.estados.length - 1]?.tipo) !== 'anulada'
            );
        }

        if (obraSocial) {
            listaFiltrada = listaFiltrada.filter((i) => {
                if (obraSocial._id === 'sin-obra-social') {
                    return !i.informeIngreso?.cobertura?.obraSocial;
                }
                return i.informeIngreso?.cobertura?.obraSocial?.nombre === obraSocial.nombre;
            });
        }
        if (unidad) {
            listaFiltrada = listaFiltrada.filter((i) =>
                i.unidadOrganizativa?.term === unidad.term
            );
        }
        return listaFiltrada;
    }

    setFechaHasta(fecha: Date) {
        this.fechaIngresoHasta.next(fecha);
    }
}
