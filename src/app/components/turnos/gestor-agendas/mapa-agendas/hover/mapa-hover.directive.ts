import {
    Directive,
    ElementRef,
    HostListener,
    Input,
    OnDestroy,
} from '@angular/core';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import {
    MAPA_AGENDA_HOVER_DELAY_MS,
    MAPA_AGENDA_HOVER_HIDE_DELAY_MS,
} from '../mapa-agendas.constants';
import { contenidoHoverTurno } from './contenido-hover.util';
import { ContenidoHoverMapa } from './hover-item-mapa.interface';
import { MapaHoverService } from './mapa-hover.service';

@Directive({
    selector: '[mapaHover], [mapaHoverTurno]',
    standalone: false,
})
export class MapaHoverDirective implements OnDestroy {

    @Input() mapaHover: ContenidoHoverMapa | null = null;
    @Input() mapaHoverTurno: ITurno | null = null;
    @Input() mapaHoverAgenda: IAgenda | null = null;
    @Input() mapaHoverDelay = MAPA_AGENDA_HOVER_DELAY_MS;
    @Input() mapaHoverDisabled = false;

    private readonly host: HTMLElement;
    private showTimeoutId: ReturnType<typeof setTimeout> | null = null;
    private hideTimeoutId: ReturnType<typeof setTimeout> | null = null;

    constructor(
        private readonly elementRef: ElementRef<HTMLElement>,
        private readonly mapaHoverService: MapaHoverService,
    ) {
        this.host = this.elementRef.nativeElement;
    }

    ngOnDestroy(): void {
        this.clearTimers();
        this.mapaHoverService.ocultarSiEsDe(this.host);
    }

    @HostListener('mouseenter')
    onMouseEnter(): void {
        this.scheduleShow();
    }

    @HostListener('mouseleave')
    onMouseLeave(): void {
        this.scheduleHide();
    }

    @HostListener('focusin')
    onFocusIn(): void {
        this.scheduleShow();
    }

    @HostListener('focusout')
    onFocusOut(): void {
        this.scheduleHide();
    }

    @HostListener('keydown.escape')
    onEscape(): void {
        this.clearTimers();
        this.mapaHoverService.ocultarSiEsDe(this.host);
    }

    @HostListener('click')
    onClick(): void {
        this.clearTimers();
        this.mapaHoverService.ocultar();
    }

    private scheduleShow(): void {
        if (this.mapaHoverDisabled || !this.contenidoHover()) {
            return;
        }
        this.clearHideTimer();
        this.clearShowTimer();
        this.mapaHoverService.ocultarSiEsDeOtroHost(this.host);
        this.showTimeoutId = setTimeout(() => {
            this.showTimeoutId = null;
            const contenido = this.contenidoHover();
            if (this.mapaHoverDisabled || !contenido) {
                return;
            }
            this.mapaHoverService.mostrar(this.host, contenido);
        }, this.mapaHoverDelay);
    }

    /** Misma fuente que el detalle: `procedimientoDetalleTurno` vía `contenidoHoverTurno`. */
    private contenidoHover(): ContenidoHoverMapa | null {
        if (this.mapaHover) {
            return this.mapaHover;
        }
        if (this.mapaHoverTurno && this.mapaHoverAgenda) {
            return contenidoHoverTurno(this.mapaHoverTurno, this.mapaHoverAgenda);
        }
        return null;
    }

    private scheduleHide(): void {
        this.clearShowTimer();
        this.clearHideTimer();
        this.hideTimeoutId = setTimeout(() => {
            this.hideTimeoutId = null;
            this.mapaHoverService.ocultarSiEsDe(this.host);
        }, MAPA_AGENDA_HOVER_HIDE_DELAY_MS);
    }

    private clearTimers(): void {
        this.clearShowTimer();
        this.clearHideTimer();
    }

    private clearShowTimer(): void {
        if (this.showTimeoutId !== null) {
            clearTimeout(this.showTimeoutId);
            this.showTimeoutId = null;
        }
    }

    private clearHideTimer(): void {
        if (this.hideTimeoutId !== null) {
            clearTimeout(this.hideTimeoutId);
            this.hideTimeoutId = null;
        }
    }
}
