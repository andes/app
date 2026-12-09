import { Server } from '@andes/shared';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { IProfesional } from 'src/app/interfaces/IProfesional';
import { PrestacionesService } from 'src/app/modules/rup/services/prestaciones.service';
import moment from 'moment';

@Injectable({
    providedIn: 'root',
})

export class RecetaService {
    private url = '/modules/recetas';

    constructor(
        private server: Server,
        private prestacionesService: PrestacionesService
    ) { }


    getRecetas(params: { [key: string]: string }): Observable<any[]> {
        return this.server.get(this.url, { params });
    }

    getRecetasInsumos(params: { [key: string]: string }): Observable<any[]> {
        return this.server.get('/modules/recetasInsumos', { params });
    }

    getInsumos(params: { [key: string]: string }): Observable<any[]> {
        return this.server.get('/modules/insumos', { params });
    }

    getMotivosSuspension() {
        return this.server.get(`${this.url}/motivos`);
    }

    suspenderReceta(recetaId: string, profesional: IProfesional, motivo: string, observacion: string, esInsumo = false) {
        const url = esInsumo ? '/modules/recetasInsumos' : this.url;
        return this.server.patch(url, { op: 'suspender', recetaId, motivo, observacion, profesional });
    }

    renovar(recetasIds: string[], profesional: any, organizacion: any, esInsumo = false, obraSocial?: any) {
        const url = esInsumo ? '/modules/recetasInsumos' : this.url;
        const body: any = { recetasIds, profesional, organizacion };
        if (obraSocial !== undefined) {
            body.obraSocial = obraSocial;
        }
        return this.server.post(`${url}/renovar`, body);
    }

    getRecetaPrincipal(recetas) {
        if (recetas.length === 1) {
            return recetas[0];
        }
        const recetaVigente = recetas.find(receta =>
            receta.estadoActual.tipo === 'vigente'
        );
        const recetasDispensadaYPendiente = recetas.filter(receta =>
            receta.estadoDispensaActual?.tipo !== 'sin-dispensa' &&
            receta.estadoActual.tipo === 'pendiente'
        );
        if (recetasDispensadaYPendiente.length > 0) {
            return recetasDispensadaYPendiente.reduce((max, receta) =>
                receta.medicamento.ordenTratamiento > max.medicamento.ordenTratamiento ? receta : max, recetasDispensadaYPendiente[0]
            );
        }

        if (!recetaVigente) {
            const recetasCandidatas = recetas.filter(receta =>
                receta.estadoDispensaActual?.tipo !== 'sin-dispensa' ||
                receta.estadoActual.tipo !== 'pendiente'
            );
            return recetasCandidatas.reduce((max, receta) => {
                if (receta.fechaPrestacion?.valueOf() === max.fechaPrestacion?.valueOf()) {
                    return receta.fechaRegistro > max.fechaRegistro ? receta : max;
                }
                return receta.fechaPrestacion > max.fechaPrestacion ? receta : max;
            }, recetasCandidatas[0]);
        }
        return recetaVigente;
    }

    getUltimaReceta(recetas) {
        return recetas?.reduce((mostRecent, receta) => {
            const recetaDate = moment(receta.fechaRegistro);
            const mostRecentDate = moment(mostRecent.fechaRegistro);

            return recetaDate.isAfter(mostRecentDate) ? receta : mostRecent;
        });
    }

    getLabel(recetas: any[]) {
        const receta = this.getUltimaReceta(recetas);

        let label = receta.medicamento.nombre || receta.medicamento.concepto?.term || '';
        if (label.length > 30) {
            label = label.substring(0, 30) + '...';
        }

        return label;
    }
    // -------------- NO HTTP ---------------------------

    esRecetaRenovable(receta: any, todasLasRecetas: any[] = [], profesionalValido = true): boolean {
        if (!receta || !profesionalValido) {
            return false;
        }

        // 1. Suspendidas (actual o históricamente) no se pueden renovar
        if (receta.estadoActual?.tipo === 'suspendida' || receta.estados?.some((e: any) => e.tipo === 'suspendida')) {
            return false;
        }

        // 2. Solo recetas del último año
        const dentroDelAnio = moment().subtract(1, 'year').isSameOrBefore(moment(receta.fechaRegistro));
        if (!dentroDelAnio) {
            return false;
        }

        // 3. No superar el máximo de 12 renovaciones
        if ((receta.numeroRenovacion || 0) >= 12) {
            return false;
        }

        // 4. Solo se pueden renovar si el grupo no tiene recetas pendientes
        const recKey = receta.medicamento?.concepto?.conceptId || receta.medicamento?.nombre;
        const recetasDelGrupo = (todasLasRecetas || []).filter(r => {
            const rKey = r.medicamento?.concepto?.conceptId || r.medicamento?.nombre;
            return r.idRegistro === receta.idRegistro && rKey === recKey;
        });
        if (recetasDelGrupo.some(r => r.estadoActual?.tipo === 'pendiente')) {
            return false;
        }

        // 5. Solo se pueden renovar recetas finalizadas o vencidas
        return ['finalizada', 'vencida'].includes(receta.estadoActual?.tipo);
    }

    buscarDiagnosticosConTrastornos(paciente): Observable<any[]> {
        const recetasConFiltros = [];
        const fechaLimite = moment().subtract(6, 'months');
        return this.prestacionesService.getByPacienteTrastorno(paciente.id).pipe(
            map(trastornos => {
                trastornos.forEach(trastorno => {
                    const fechaCreacion = trastorno.fechaEjecucion ? moment(trastorno.fechaEjecucion) : null;
                    const esActivo = trastorno.evoluciones[trastorno.evoluciones.length - 1].estado === 'activo';
                    if (fechaCreacion?.isAfter(fechaLimite) && esActivo) {
                        recetasConFiltros.push(trastorno.concepto);
                    }
                });
                return recetasConFiltros;
            })
        );
    }
}

