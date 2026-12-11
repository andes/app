import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ContenidoHoverMapa } from './hover-item-mapa.interface';

@Component({
    selector: 'hover-item-mapa',
    templateUrl: './hover-item-mapa.component.html',
    styleUrls: ['./hover-item-mapa.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HoverItemMapaComponent {
    @Input() contenido: ContenidoHoverMapa | null = null;
    @Input() id = '';
}
