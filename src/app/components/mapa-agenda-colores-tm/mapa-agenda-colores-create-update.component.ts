import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { finalize } from 'rxjs/operators';

import { IMapaAgendaColor } from '../../interfaces/IMapaAgendaColor';
import { normalizeSnomedConcept } from '../../interfaces/servicio-intermedio.normalize';
import { ISnomedConcept } from '../../modules/rup/interfaces/snomed-concept.interface';
import { MapaAgendaColoresService } from '../turnos/gestor-agendas/mapa-agendas/mapa-agenda-colores.service';
import { puedeEscribirMapaAgendaColores } from './mapa-agenda-colores-permisos.util';

/** ECL raíz «Procedimiento» para búsqueda SNOMED (mismo patrón TM servicios intermedio). */
const SNOMED_PROCEDURE_ROOT_ECL = '<<71388002';
const DEFAULT_COLOR = '#2196f3';

@Component({
    selector: 'mapa-agenda-colores-tm-create-update',
    templateUrl: './mapa-agenda-colores-create-update.component.html',
    styleUrls: ['./mapa-agenda-colores-create-update.component.scss']
})
export class MapaAgendaColoresCreateUpdateComponent implements OnInit, OnDestroy {

    readonly conceptoSnomedExpression = SNOMED_PROCEDURE_ROOT_ECL;

    model: IMapaAgendaColor = this.emptyModel();

    reglaId: string | null = null;
    loading = false;
    saving = false;

    private routeSub: Subscription;

    constructor(
        private auth: Auth,
        private router: Router,
        private route: ActivatedRoute,
        private plex: Plex,
        private mapaAgendaColoresService: MapaAgendaColoresService
    ) { }

    ngOnInit() {
        if (!puedeEscribirMapaAgendaColores(this.auth)) {
            this.router.navigate(['inicio']);
            return;
        }

        this.routeSub = this.route.params.subscribe((params) => {
            const id = params['id'] as string | undefined;
            this.reglaId = id ?? null;
            if (this.reglaId) {
                this.cargar(this.reglaId);
            } else {
                this.model = this.emptyModel();
                this.actualizarTitulo(false);
            }
        });
    }

    ngOnDestroy() {
        this.routeSub?.unsubscribe();
    }

    get isEdit(): boolean {
        return !!this.reglaId;
    }

    volver() {
        this.router.navigate(['/tm/mapa-agenda-colores']);
    }

    guardar(event: { formValid?: boolean }) {
        if (!event?.formValid) {
            this.plex.toast('danger', 'Revise los campos obligatorios.');
            return;
        }
        if (!this.isEdit) {
            const concepto = normalizeSnomedConcept(this.model.concepto as ISnomedConcept);
            if (!concepto?.conceptId || !concepto.term) {
                this.plex.toast('danger', 'Seleccione un concepto SNOMED válido.');
                return;
            }
        }
        const body = this.buildPayload();
        this.saving = true;
        const req = this.isEdit && this.reglaId
            ? this.mapaAgendaColoresService.update(this.reglaId, body)
            : this.mapaAgendaColoresService.create(body);

        req.pipe(
            finalize(() => { this.saving = false; })
        ).subscribe(
            () => {
                this.plex.toast('success', this.isEdit ? 'Regla de color actualizada.' : 'Regla de color creada.');
                this.router.navigate(['/tm/mapa-agenda-colores']);
            },
            () => {
                this.plex.toast('danger', 'No se pudo guardar la regla de color.');
            }
        );
    }

    private cargar(id: string) {
        this.loading = true;
        this.mapaAgendaColoresService.get(id).pipe(
            finalize(() => { this.loading = false; })
        ).subscribe(
            (doc: IMapaAgendaColor) => {
                this.model = {
                    ...this.emptyModel(),
                    ...doc,
                    concepto: doc.concepto ? normalizeSnomedConcept(doc.concepto) : undefined,
                    color: doc.color || DEFAULT_COLOR,
                    activo: doc.activo !== false
                };
                this.actualizarTitulo(true);
            },
            () => {
                this.plex.toast('danger', 'No se pudo cargar la regla de color.');
                this.volver();
            }
        );
    }

    private actualizarTitulo(edita: boolean) {
        this.plex.updateTitle(
            edita ? 'Tablas maestras / Editar color mapa de agendas' : 'Tablas maestras / Nueva regla de color'
        );
    }

    private emptyModel(): IMapaAgendaColor {
        return {
            concepto: undefined,
            color: DEFAULT_COLOR,
            activo: true
        };
    }

    private buildPayload(): Partial<IMapaAgendaColor> {
        if (this.isEdit) {
            return {
                color: (this.model.color || '').trim(),
                activo: this.model.activo !== false
            };
        }

        return {
            concepto: normalizeSnomedConcept(this.model.concepto as ISnomedConcept) ?? undefined,
            color: (this.model.color || '').trim(),
            activo: this.model.activo !== false
        };
    }
}
