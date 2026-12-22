import {
    ConnectionPositionPair,
    FlexibleConnectedPositionStrategy,
    Overlay,
    OverlayRef,
} from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import {
    ComponentRef,
    Injectable,
    Injector,
} from '@angular/core';
import {
    MAPA_AGENDA_HOVER_ANCHO_MAX_PX,
    MAPA_AGENDA_HOVER_MARGEN_VIEWPORT_PX,
} from '../mapa-agendas.constants';
import { HoverItemMapaComponent } from './hover-item-mapa.component';
import { ContenidoHoverMapa } from './hover-item-mapa.interface';

const TOOLTIP_ELEMENT_ID = 'mapa-agenda-hover-tooltip';
const SELECTOR_COLUMNA_DIA = '.semana-dia-cuerpo';

@Injectable()
export class MapaHoverService {
    private overlayRef: OverlayRef | null = null;
    private positionStrategy: FlexibleConnectedPositionStrategy | null = null;
    private componentRef: ComponentRef<HoverItemMapaComponent> | null = null;
    private hostActual: HTMLElement | null = null;

    constructor(
        private overlay: Overlay,
        private injector: Injector,
    ) {}

    mostrar(host: HTMLElement, contenido: ContenidoHoverMapa): void {
        if (this.hostActual && this.hostActual !== host) {
            this.quitarAriaDelHost(this.hostActual);
        }

        this.ensureOverlay(host);

        const componentRef = this.componentRef;
        const overlayRef = this.overlayRef;
        const positionStrategy = this.positionStrategy;
        if (!componentRef || !overlayRef || !positionStrategy) {
            return;
        }

        this.aplicarContenidoAlComponente(componentRef, contenido);
        this.aplicarAnchoColumna(host, componentRef);

        positionStrategy.withPositions(this.posicionesAlineadasAColumna(host));
        positionStrategy.setOrigin(host);
        overlayRef.updatePosition();
        overlayRef.overlayElement.style.display = '';

        this.asignarAriaAlHost(host);
        this.hostActual = host;
    }

    ocultar(): void {
        if (this.hostActual) {
            this.quitarAriaDelHost(this.hostActual);
        }
        this.hostActual = null;

        if (this.overlayRef?.hasAttached()) {
            this.overlayRef.overlayElement.style.display = 'none';
        }
    }

    ocultarSiEsDe(host: HTMLElement): void {
        if (this.hostActual === host) {
            this.ocultar();
        }
    }

    /** Al pasar a otro turno, cierra el panel del host anterior sin esperar el delay de salida. */
    ocultarSiEsDeOtroHost(host: HTMLElement): void {
        if (this.hostActual && this.hostActual !== host) {
            this.ocultar();
        }
    }

    destruir(): void {
        if (this.hostActual) {
            this.quitarAriaDelHost(this.hostActual);
        }
        this.hostActual = null;

        if (this.overlayRef) {
            this.overlayRef.dispose();
            this.overlayRef = null;
        }
        this.positionStrategy = null;
        this.componentRef = null;
    }

    private ensureOverlay(host: HTMLElement): void {
        if (!this.overlayRef) {
            this.positionStrategy = this.crearEstrategiaPosicion(host);
            this.overlayRef = this.overlay.create({
                positionStrategy: this.positionStrategy,
                scrollStrategy: this.overlay.scrollStrategies.close(),
            });
            this.aplicarPointerEventsNone(this.overlayRef.overlayElement);
            this.overlayRef.detachments().subscribe(() => {
                this.onOverlayDetachedPorCdk();
            });
        } else if (this.positionStrategy) {
            this.positionStrategy.setOrigin(host);
        }

        if (!this.overlayRef.hasAttached() || !this.componentRef) {
            if (this.overlayRef.hasAttached()) {
                this.overlayRef.detach();
            }
            const portal = new ComponentPortal(HoverItemMapaComponent, null, this.injector);
            this.componentRef = this.overlayRef.attach(portal);
            this.aplicarPointerEventsNone(this.componentRef.location.nativeElement);
        }
    }

    private aplicarContenidoAlComponente(
        componentRef: ComponentRef<HoverItemMapaComponent>,
        contenido: ContenidoHoverMapa,
    ): void {
        const ref = componentRef as ComponentRef<HoverItemMapaComponent> & {
            setInput?(name: string, value: unknown): void;
        };
        if (ref.setInput) {
            ref.setInput('contenido', contenido);
            ref.setInput('id', TOOLTIP_ELEMENT_ID);
        } else {
            componentRef.instance.contenido = contenido;
            componentRef.instance.id = TOOLTIP_ELEMENT_ID;
        }
        componentRef.changeDetectorRef.markForCheck();
        componentRef.changeDetectorRef.detectChanges();
    }

    /** El scroll strategy `close()` u otros cierres del CDK detachan el portal. */
    private onOverlayDetachedPorCdk(): void {
        if (this.hostActual) {
            this.quitarAriaDelHost(this.hostActual);
            this.hostActual = null;
        }
        this.componentRef = null;
    }

    private crearEstrategiaPosicion(host: HTMLElement): FlexibleConnectedPositionStrategy {
        return this.overlay
            .position()
            .flexibleConnectedTo(host)
            .withPositions(this.posicionesAlineadasAColumna(host))
            .withFlexibleDimensions(false)
            .withPush(true)
            .withViewportMargin(MAPA_AGENDA_HOVER_MARGEN_VIEWPORT_PX);
    }

    /** Ancla horizontal al borde izquierdo del día; la vertical sigue el bloque del turno. */
    private posicionesAlineadasAColumna(host: HTMLElement): ConnectionPositionPair[] {
        const offsetX = this.offsetXInicioColumna(host);
        return [
            {
                originX: 'start',
                originY: 'bottom',
                overlayX: 'start',
                overlayY: 'top',
                offsetX,
            },
            {
                originX: 'start',
                originY: 'top',
                overlayX: 'start',
                overlayY: 'bottom',
                offsetX,
            },
        ];
    }

    private offsetXInicioColumna(host: HTMLElement): number {
        const columna = host.closest(SELECTOR_COLUMNA_DIA) as HTMLElement | null;
        if (!columna) {
            return 0;
        }
        const hostRect = host.getBoundingClientRect();
        const columnaRect = columna.getBoundingClientRect();
        return columnaRect.left - hostRect.left;
    }

    private aplicarAnchoColumna(
        host: HTMLElement,
        componentRef: ComponentRef<HoverItemMapaComponent>,
    ): void {
        const columna = host.closest(SELECTOR_COLUMNA_DIA) as HTMLElement | null;
        const panel = componentRef.location.nativeElement.querySelector(
            '.hover-item-mapa',
        ) as HTMLElement | null;
        if (!panel) {
            return;
        }
        if (!columna) {
            panel.style.removeProperty('width');
            panel.style.removeProperty('min-width');
            panel.style.removeProperty('max-width');
            return;
        }
        const ancho = Math.min(columna.getBoundingClientRect().width, MAPA_AGENDA_HOVER_ANCHO_MAX_PX);
        panel.style.width = `${ancho}px`;
        panel.style.minWidth = `${ancho}px`;
        panel.style.maxWidth = `${ancho}px`;
    }

    private aplicarPointerEventsNone(elemento: HTMLElement): void {
        elemento.style.pointerEvents = 'none';
    }

    private asignarAriaAlHost(host: HTMLElement): void {
        host.setAttribute('aria-describedby', TOOLTIP_ELEMENT_ID);
    }

    private quitarAriaDelHost(host: HTMLElement): void {
        if (host.getAttribute('aria-describedby') === TOOLTIP_ELEMENT_ID) {
            host.removeAttribute('aria-describedby');
        }
    }
}
