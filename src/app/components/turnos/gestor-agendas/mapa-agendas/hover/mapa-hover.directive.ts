import {
    Directive,
    ElementRef,
    HostListener,
    Input,
    OnDestroy,
} from '@angular/core';
import {
    MAPA_AGENDA_HOVER_DELAY_MS,
    MAPA_AGENDA_HOVER_HIDE_DELAY_MS,
} from '../mapa-agendas.constants';
import { ContenidoHoverMapa } from './hover-item-mapa.interface';
import { MapaHoverService } from './mapa-hover.service';

@Directive({
    selector: '[mapaHover]',
    standalone: false,
})
export class MapaHoverDirective implements OnDestroy {

    @Input() mapaHover: ContenidoHoverMapa | null = null;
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
        if (this.mapaHoverDisabled || !this.mapaHover) {
            return;
        }
        this.clearHideTimer();
        this.clearShowTimer();
        this.showTimeoutId = setTimeout(() => {
            this.showTimeoutId = null;
            if (this.mapaHoverDisabled || !this.mapaHover) {
                return;
            }
            this.mapaHoverService.mostrar(this.host, this.mapaHover);
        }, this.mapaHoverDelay);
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
