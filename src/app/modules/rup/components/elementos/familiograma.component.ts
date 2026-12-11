import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { SafeHtml } from '@angular/platform-browser';
import { dia, elementTools, highlighters, shapes } from '@joint/core';
import { RUPComponent } from '../core/rup.component';
import { RupElement } from '.';

export type TipoSimbolo =
    | 'cuadrado'
    | 'circulo'
    | 'rombo'
    | 'rombo-desconocido'
    | 'embarazo'
    | 'perdida-espontanea'
    | 'perdida-voluntaria';

export type TipoRelacion =
    | 'matrimonio'
    | 'consanguinidad'
    | 'concubinato'
    | 'noviazgo'
    | 'separacion'
    | 'divorcio'
    | 'filial'
    | 'biologica'
    | 'muy-unida'
    | 'unida'
    | 'distante'
    | 'conflictiva';

export interface PersonaMeta {
    kind: 'persona';
    simbolo: TipoSimbolo;
    nombre: string;
    pronombre: string;
    anios: string;
    padecimiento: string;
    esIndice: boolean;
    fallecido: boolean;
    adoptado: boolean;
    rolEspecial: '' | 'D' | 'S';
}

export interface AgrupamientoMeta {
    kind: 'agrupamiento';
    permeable: boolean;
    etiqueta: string;
    ancho: number;
    alto: number;
}

export interface RelacionMeta {
    kind: 'relacion';
    tipo: TipoRelacion;
    etiqueta: string;
}

@Component({
    selector: 'rup-familiograma',
    templateUrl: 'familiograma.html',
    styleUrls: ['familiograma.scss']
})
@RupElement('FamiliogramaComponent')
export class FamiliogramaComponent extends RUPComponent implements OnInit, AfterViewInit, OnDestroy {
    @ViewChild('paperContainer', { static: false }) paperContainer: ElementRef<HTMLDivElement>;
    @ViewChild('canvasScroll', { static: false }) canvasScroll: ElementRef<HTMLDivElement>;

    private graph: dia.Graph;
    private paper: dia.Paper;
    public zoomLevel = 1;
    private isUpdatingFromInspector = false;
    private celdaResaltada: dia.Cell = null;
    private celdaOrigenResaltada: dia.Cell = null;
    private elementoConTools: dia.Element = null;

    // Estado de arrastre (pan) sobre el fondo del lienzo
    public isPanning = false;
    private panMoved = false;
    private panStartX = 0;
    private panStartY = 0;
    private panStartScrollLeft = 0;
    private panStartScrollTop = 0;
    private contentOriginX = 0;
    private contentOriginY = 0;
    private boundOnPanMove = (e: MouseEvent) => this.onPanMove(e);
    private boundOnPanEnd = () => this.onPanEnd();

    public svgPreview: SafeHtml = null;
    public snapshotPreview: string = null;
    public observaciones = '';

    // Estado de herramienta activa ('mano' por defecto para pan/uso normal, 'seleccion' para selección múltiple)
    public modoHerramienta: 'mano' | 'seleccion' = 'mano';
    public seleccionMultiple: dia.Cell[] = [];
    public marqueeBox: { left: number; top: number; width: number; height: number } = null;
    private isMarqueeSelecting = false;
    private marqueeStartX = 0;
    private marqueeStartY = 0;

    // Historial para Deshacer (Ctrl+Z / botón Deshacer)
    public historialEstados: any[] = [];
    private readonly maxHistorial = 30;

    // Plantillas rápidas
    public plantillaSeleccionada: any = null;
    public opcionesPlantillas = [
        { id: 'persona', nombre: 'Persona individual' },
        { id: 'convivencia', nombre: 'Cuadro de convivencia' },
        { id: 'pareja', nombre: 'Pareja sin hijos' },
        { id: 'nuclear-2hijos', nombre: 'Familia nuclear (2 progenitores + 2 hijos)' },
        { id: 'monoparental', nombre: 'Familia monoparental (1 progenitor + 1 hijo)' },
        { id: 'adopcion', nombre: 'Familia con adopción' },
        { id: 'embarazo', nombre: 'Pareja con embarazo en curso' },
        { id: 'ensamblada', nombre: 'Familia ensamblada (separación + nueva pareja)' },
        { id: 'conflictiva', nombre: 'Pareja con vínculo conflictivo' }
    ];

    public modoConectar = false;
    public origenConexion: dia.Cell = null;
    public tipoRelacionNueva: any = { id: 'matrimonio', nombre: 'Matrimonio (línea continua)' };

    // Selección actual para el inspector lateral
    public elementoSeleccionado: dia.Element = null;
    public enlaceSeleccionado: dia.Link = null;
    public personaForm: PersonaMeta = null;
    public agrupamientoForm: AgrupamientoMeta = null;
    public relacionForm: RelacionMeta = null;

    // Panel rápido "Agregar vínculo" dentro del sidebar
    public readonly nuevaPersonaId = '__NUEVA_PERSONA__';
    public mostrandoAgregarVinculo = false;
    public vinculoRapidoTipo: any = null;
    public vinculoRapidoDestino: any = null;
    public vinculoRapidoEtiqueta = '';
    public nuevaPersonaNombre = '';
    public nuevaPersonaSimbolo: any = { id: 'circulo', nombre: 'Círculo (vulva)' };
    public personasDestinoDisponibles: { id: string; nombre: string }[] = [];
    public opcionesRelacionDisponibles: { id: string; nombre: string }[] = [];

    public opcionesSimbolo = [
        { id: 'cuadrado', nombre: 'Cuadrado (pene / testículos)' },
        { id: 'circulo', nombre: 'Círculo (vulva)' },
        { id: 'rombo', nombre: 'Rombo (intersex)' },
        { id: 'rombo-desconocido', nombre: 'Rombo ? (desconocidos)' },
        { id: 'embarazo', nombre: 'Embarazo en curso' },
        { id: 'perdida-espontanea', nombre: 'Pérdida gestacional espontánea' },
        { id: 'perdida-voluntaria', nombre: 'Pérdida gestacional voluntaria' }
    ];

    public opcionesPronombre = [
        { id: '', nombre: 'Sin especificar' },
        { id: 'él', nombre: '(él)' },
        { id: 'ella', nombre: '(ella)' },
        { id: 'elle', nombre: '(elle)' }
    ];

    public opcionesRolEspecial = [
        { id: '', nombre: 'Ninguno' },
        { id: 'D', nombre: 'D — Ovodonación / Espermodonación' },
        { id: 'S', nombre: 'S — Subrogación uterina' }
    ];

    public opcionesRelacion = [
        { id: 'matrimonio', nombre: 'Matrimonio (continua)' },
        { id: 'consanguinidad', nombre: 'Matrimonio consanguinidad (doble)' },
        { id: 'concubinato', nombre: 'Unión / Concubinato (discontinua)' },
        { id: 'noviazgo', nombre: 'Noviazgo (punteada)' },
        { id: 'separacion', nombre: 'Separación (/)' },
        { id: 'divorcio', nombre: 'Divorcio (//)' },
        { id: 'filial', nombre: 'Filiación / Adopción (progenitor → hijo/a)' },
        { id: 'biologica', nombre: 'Progenitores / Donación (progenitor → hijo/a)' },
        { id: 'muy-unida', nombre: 'Afectiva: Muy unida (triple)' },
        { id: 'unida', nombre: 'Afectiva: Unida (doble)' },
        { id: 'distante', nombre: 'Afectiva: Distante (punteada)' },
        { id: 'conflictiva', nombre: 'Afectiva: Conflictiva (zigzag)' }
    ];

    ngOnInit() {
        if (!this.registro.valor) {
            this.registro.valor = {
                version: 1,
                engine: 'jointjs',
                data: null,
                svg: '',
                observaciones: ''
            };
        }
        this.observaciones = this.registro.valor.observaciones || '';
        if (this.soloValores) {
            if (this.registro.valor.snapshot) {
                this.snapshotPreview = this.registro.valor.snapshot;
            }
            if (this.registro.valor.svg) {
                this.svgPreview = this.sanitazer.bypassSecurityTrustHtml(this.registro.valor.svg);
            }
        }
    }

    ngAfterViewInit() {
        if (this.soloValores) {
            return;
        }
        setTimeout(() => {
            this.initJointPaper();
        }, 0);
    }

    ngOnDestroy() {
        window.removeEventListener('mousemove', this.boundOnPanMove);
        window.removeEventListener('mouseup', this.boundOnPanEnd);
        if (this.paper) {
            this.paper.remove();
            this.paper = null;
        }
    }

    private initJointPaper() {
        if (!this.paperContainer?.nativeElement) {
            return;
        }

        const namespace = shapes;
        this.graph = new dia.Graph({}, { cellNamespace: namespace });

        const initialWidth = this.canvasScroll?.nativeElement?.clientWidth || 700;
        const initialHeight = this.canvasScroll?.nativeElement?.clientHeight || 520;

        this.paper = new dia.Paper({
            el: this.paperContainer.nativeElement,
            model: this.graph,
            width: initialWidth,
            height: initialHeight,
            gridSize: 10,
            drawGrid: {
                name: 'dot',
                args: { color: '#cbd5e1', thickness: 1.5 }
            },
            background: { color: '#ffffff' },
            cellViewNamespace: namespace,
            interactive: { linkMove: true, labelMove: true },
            defaultConnectionPoint: { name: 'boundary', args: { selector: 'body' } }
        });

        // Cargar grafo existente o inicializar con paciente índice
        if (this.registro.valor?.data?.cells?.length) {
            this.restaurarGrafoDesdeDatos(this.registro.valor.data);
            this.resetZoom();
            this.syncSvgAndPersist(false);
        } else {
            this.agregarPacienteIndiceInicial();
            this.actualizarDimensionesCanvas();
        }

        // Eventos de interacción
        this.paper.on('element:pointerclick', (elementView: dia.ElementView) => {
            const element = elementView.model;
            const meta = element.get('familiogramaMeta');

            if (this.mostrandoAgregarVinculo && meta?.kind === 'persona') {
                this.completarVinculoRapidoEnCanvas(element);
                return;
            }

            if (this.modoHerramienta === 'seleccion') {
                this.toggleSeleccionMultiple(element);
                return;
            }

            if (this.modoConectar && meta?.kind === 'persona') {
                this.manejarClickConexion(element);
                return;
            }
            if (this.elementoSeleccionado?.id !== element.id || (!this.personaForm && !this.agrupamientoForm)) {
                this.seleccionarElemento(element);
            }
        });

        this.paper.on('link:pointerclick', (linkView: dia.LinkView) => {
            if (this.modoHerramienta === 'seleccion') {
                this.toggleSeleccionMultiple(linkView.model);
                return;
            }
            if (this.modoConectar) {
                this.manejarClickConexionEnlace(linkView.model);
                return;
            }
            this.seleccionarEnlace(linkView.model);
        });

        this.paper.on('element:pointerdown', (elementView: dia.ElementView) => {
            if (this.modoHerramienta === 'mano') {
                this.guardarEstadoUndo();
                if (!this.mostrandoAgregarVinculo && !this.modoConectar) {
                    const element = elementView.model;
                    if (this.elementoSeleccionado?.id !== element.id) {
                        this.seleccionarElemento(element);
                    }
                }
            }
        });

        this.paper.on('blank:pointerdown', (evt: any) => {
            const scrollEl = this.canvasScroll?.nativeElement;
            if (!scrollEl || !evt) {
                return;
            }
            if (this.modoHerramienta === 'seleccion') {
                const rect = scrollEl.getBoundingClientRect();
                this.isMarqueeSelecting = true;
                this.panMoved = false;
                this.marqueeStartX = evt.clientX - rect.left + scrollEl.scrollLeft;
                this.marqueeStartY = evt.clientY - rect.top + scrollEl.scrollTop;
                this.marqueeBox = {
                    left: this.marqueeStartX,
                    top: this.marqueeStartY,
                    width: 0,
                    height: 0
                };
                window.addEventListener('mousemove', this.boundOnPanMove);
                window.addEventListener('mouseup', this.boundOnPanEnd);
                return;
            }
            this.isPanning = true;
            this.panMoved = false;
            this.panStartX = evt.clientX;
            this.panStartY = evt.clientY;
            this.panStartScrollLeft = scrollEl.scrollLeft;
            this.panStartScrollTop = scrollEl.scrollTop;
            window.addEventListener('mousemove', this.boundOnPanMove);
            window.addEventListener('mouseup', this.boundOnPanEnd);
        });

        this.paper.on('blank:pointerclick', () => {
            if (this.panMoved) {
                this.panMoved = false;
                return;
            }
            this.limpiarSeleccion();
            this.limpiarSeleccionMultiple();
        });

        this.graph.on('change:position add remove', () => {
            if (!this.isUpdatingFromInspector) {
                this.actualizarDimensionesCanvas();
                this.syncSvgAndPersist(true);
            }
        });
    }

    private agregarPacienteIndiceInicial() {
        const nombrePaciente = this.paciente
            ? `${this.paciente.alias || this.paciente.nombre || ''} ${this.paciente.apellido || ''}`.trim()
            : 'Paciente índice';
        const anioNac = this.paciente?.fechaNacimiento
            ? `${new Date(this.paciente.fechaNacimiento).getFullYear()} -`
            : '';
        let simboloInicial: TipoSimbolo = 'rombo';
        if (this.paciente?.sexo === 'masculino') {
            simboloInicial = 'cuadrado';
        } else if (this.paciente?.sexo === 'femenino') {
            simboloInicial = 'circulo';
        }

        this.crearNodoPersona(280, 220, {
            kind: 'persona',
            simbolo: simboloInicial,
            nombre: nombrePaciente || 'Paciente índice',
            pronombre: '',
            anios: anioNac,
            padecimiento: '',
            esIndice: true,
            fallecido: false,
            adoptado: false,
            rolEspecial: ''
        });
    }

    public agregarPersona(simbolo: TipoSimbolo) {
        const offset = (this.graph.getElements().length % 6) * 30;
        const el = this.crearNodoPersona(120 + offset, 120 + offset, {
            kind: 'persona',
            simbolo,
            nombre: '',
            pronombre: '',
            anios: '',
            padecimiento: '',
            esIndice: false,
            fallecido: false,
            adoptado: false,
            rolEspecial: ''
        });
        this.seleccionarElemento(el);
    }

    public agregarAgrupamiento(permeable: boolean) {
        const meta: AgrupamientoMeta = {
            kind: 'agrupamiento',
            permeable,
            etiqueta: permeable ? 'Convivientes (+ permeable)' : 'Convivientes (- permeable)',
            ancho: 260,
            alto: 170
        };

        const rect = new shapes.standard.Rectangle({
            position: { x: 160, y: 140 },
            size: { width: meta.ancho, height: meta.alto },
            attrs: {
                body: {
                    fill: 'rgba(14, 165, 233, 0.04)',
                    stroke: '#334155',
                    strokeWidth: 1.8,
                    rx: 12,
                    ry: 12,
                    strokeDasharray: permeable ? '8 5' : 'none'
                },
                label: {
                    text: meta.etiqueta,
                    fill: '#475569',
                    fontSize: 11,
                    x: 'calc(0.5*w)',
                    y: 'calc(h+6)',
                    textAnchor: 'middle',
                    textVerticalAnchor: 'top'
                }
            }
        });
        rect.set('familiogramaMeta', meta);
        rect.addTo(this.graph);
        rect.toBack();
        this.seleccionarElemento(rect);
        this.syncSvgAndPersist(true);
    }

    private crearNodoPersona(x: number, y: number, meta: PersonaMeta, id?: string): dia.Element {
        const config: any = {
            position: { x, y },
            size: { width: 54, height: 54 },
            markup: [
                { tagName: 'path', selector: 'brackets' },
                { tagName: 'path', selector: 'body' },
                { tagName: 'path', selector: 'innerRing' },
                { tagName: 'path', selector: 'deceasedLine' },
                { tagName: 'text', selector: 'centerSymbol' },
                { tagName: 'text', selector: 'nameLabel' },
                { tagName: 'text', selector: 'yearsLabel' },
                { tagName: 'text', selector: 'healthLabel' }
            ]
        };
        if (id) {
            config.id = id;
        }
        const node = new shapes.standard.Path(config);

        node.set('familiogramaMeta', meta);
        this.aplicarEstiloPersona(node, meta);
        node.addTo(this.graph);
        if (!this.isUpdatingFromInspector) {
            this.syncSvgAndPersist(true);
        }
        return node;
    }

    private restaurarGrafoDesdeDatos(data: any) {
        const cells: any[] = data?.cells || [];
        const tieneMeta = cells.some(c => c?.familiogramaMeta?.kind);
        if (!tieneMeta) {
            this.graph.fromJSON(data);
            return;
        }

        this.isUpdatingFromInspector = true;
        this.graph.clear();
        const celdasPorId = new Map<string, dia.Cell>();

        // 1. Restaurar agrupamientos (al fondo)
        for (const cell of cells) {
            if (cell?.familiogramaMeta?.kind === 'agrupamiento') {
                const meta: AgrupamientoMeta = { ...cell.familiogramaMeta };
                const pos = cell.position || { x: 160, y: 140 };
                const size = cell.size || { width: meta.ancho || 260, height: meta.alto || 170 };
                const rect = new shapes.standard.Rectangle({
                    id: cell.id,
                    position: { x: pos.x, y: pos.y },
                    size: { width: size.width, height: size.height },
                    attrs: {
                        body: {
                            fill: 'rgba(14, 165, 233, 0.04)',
                            stroke: '#334155',
                            strokeWidth: 1.8,
                            rx: 12,
                            ry: 12,
                            strokeDasharray: meta.permeable ? '8 5' : 'none'
                        },
                        label: {
                            text: meta.etiqueta || '',
                            fill: '#475569',
                            fontSize: 11,
                            x: 'calc(0.5*w)',
                            y: 'calc(h+6)',
                            textAnchor: 'middle',
                            textVerticalAnchor: 'top'
                        }
                    }
                });
                rect.set('familiogramaMeta', meta);
                rect.addTo(this.graph);
                rect.toBack();
                celdasPorId.set(String(cell.id), rect);
            }
        }

        // 2. Restaurar personas
        for (const cell of cells) {
            if (cell?.familiogramaMeta?.kind === 'persona') {
                const meta: PersonaMeta = { ...cell.familiogramaMeta };
                const pos = cell.position || { x: 120, y: 120 };
                const node = this.crearNodoPersona(pos.x, pos.y, meta, cell.id);
                celdasPorId.set(String(cell.id), node);
            }
        }

        // 3a. Restaurar vínculos entre personas (parejas, afectivas, persona -> hijo)
        const enlacesPendientes: any[] = [];
        for (const cell of cells) {
            if (cell?.familiogramaMeta?.kind === 'relacion') {
                const source = celdasPorId.get(String(cell.source?.id));
                const target = celdasPorId.get(String(cell.target?.id));
                if (source && target && source.isElement() && target.isElement()) {
                    const meta: RelacionMeta = { ...cell.familiogramaMeta };
                    const link = this.crearEnlace(source, target, meta, cell.id, false);
                    celdasPorId.set(String(cell.id), link);
                } else {
                    enlacesPendientes.push(cell);
                }
            }
        }

        // 3b. Restaurar vínculos que nacen desde otra línea (ej: línea de pareja -> hijo/a)
        for (const cell of enlacesPendientes) {
            const source = celdasPorId.get(String(cell.source?.id));
            const target = celdasPorId.get(String(cell.target?.id));
            if (source && target && target.isElement()) {
                const meta: RelacionMeta = { ...cell.familiogramaMeta };
                const link = this.crearEnlace(source, target, meta, cell.id, false);
                celdasPorId.set(String(cell.id), link);
            }
        }

        this.isUpdatingFromInspector = false;
    }

    private aplicarEstiloPersona(element: dia.Element, meta: PersonaMeta) {
        const isSolidBlack = meta.simbolo === 'perdida-espontanea';
        const isDashed = meta.simbolo === 'embarazo';
        const isCross = meta.simbolo === 'perdida-voluntaria';

        const outerPath = this.getPathPorSimbolo(meta.simbolo, false);
        const innerPath = meta.esIndice ? this.getPathPorSimbolo(meta.simbolo, true) : '';
        const deceasedPath = meta.fallecido ? 'M -6 60 L 60 -6' : '';
        const bracketsPath = meta.adoptado ? 'M -4 -4 L -12 -4 L -12 58 L -4 58 M 58 -4 L 66 -4 L 66 58 L 58 58' : '';

        let centerText = meta.rolEspecial || '';
        if (!centerText && meta.simbolo === 'rombo-desconocido') {
            centerText = '?';
        }

        const nombreConPronombre = meta.nombre
            ? (meta.pronombre ? `${meta.nombre} (${meta.pronombre})` : meta.nombre)
            : (meta.pronombre ? `(${meta.pronombre})` : '');

        element.attr({
            body: {
                d: outerPath,
                fill: isSolidBlack ? '#1e293b' : (isCross ? 'none' : '#ffffff'),
                stroke: '#1e293b',
                strokeWidth: isCross ? 3 : 2,
                strokeDasharray: isDashed ? '5 4' : 'none'
            },
            innerRing: {
                d: innerPath,
                fill: 'none',
                stroke: '#1e293b',
                strokeWidth: 1.5,
                display: meta.esIndice && !isSolidBlack && !isCross ? 'block' : 'none'
            },
            deceasedLine: {
                d: deceasedPath,
                fill: 'none',
                stroke: '#1e293b',
                strokeWidth: 2,
                display: meta.fallecido ? 'block' : 'none'
            },
            brackets: {
                d: bracketsPath,
                fill: 'none',
                stroke: '#1e293b',
                strokeWidth: 1.8,
                display: meta.adoptado ? 'block' : 'none'
            },
            centerSymbol: {
                text: centerText,
                fill: '#0f172a',
                fontSize: 16,
                fontWeight: 'bold',
                x: 27,
                y: 27,
                textAnchor: 'middle',
                textVerticalAnchor: 'middle'
            },
            nameLabel: {
                text: nombreConPronombre,
                fill: '#0f172a',
                fontSize: 12,
                fontWeight: 600,
                x: 27,
                y: -10,
                textAnchor: 'middle',
                textVerticalAnchor: 'bottom'
            },
            yearsLabel: {
                text: meta.anios || '',
                fill: '#475569',
                fontSize: 11,
                x: 62,
                y: 16,
                textAnchor: 'start',
                textVerticalAnchor: 'middle'
            },
            healthLabel: {
                text: meta.padecimiento || '',
                fill: '#0369a1',
                fontSize: 11,
                fontStyle: 'italic',
                x: 62,
                y: meta.anios ? 34 : 27,
                textAnchor: 'start',
                textVerticalAnchor: 'middle'
            }
        });
    }

    private getPathPorSimbolo(simbolo: TipoSimbolo, inner: boolean): string {
        if (!inner) {
            switch (simbolo) {
                case 'cuadrado':
                    return 'M 0 0 L 54 0 L 54 54 L 0 54 Z';
                case 'circulo':
                    return 'M 27 0 A 27 27 0 1 0 27 54 A 27 27 0 1 0 27 0 Z';
                case 'rombo':
                case 'rombo-desconocido':
                case 'embarazo':
                    return 'M 27 0 L 54 27 L 27 54 L 0 27 Z';
                case 'perdida-espontanea':
                    return 'M 27 10 L 46 44 L 8 44 Z';
                case 'perdida-voluntaria':
                    return 'M 14 14 L 40 40 M 40 14 L 14 40';
            }
        } else {
            switch (simbolo) {
                case 'cuadrado':
                    return 'M 6 6 L 48 6 L 48 48 L 6 48 Z';
                case 'circulo':
                    return 'M 27 6 A 21 21 0 1 0 27 48 A 21 21 0 1 0 27 6 Z';
                case 'rombo':
                case 'rombo-desconocido':
                case 'embarazo':
                    return 'M 27 7 L 47 27 L 27 47 L 7 27 Z';
                default:
                    return '';
            }
        }
    }

    // --- Conexiones / Vínculos ---

    public toggleModoConectar() {
        this.modoConectar = !this.modoConectar;
        this.origenConexion = null;
        this.limpiarResaltadoOrigen();
        if (this.modoConectar) {
            this.limpiarSeleccion();
        }
    }

    private manejarClickConexionEnlace(enlace: dia.Link) {
        const tipo: TipoRelacion = this.tipoRelacionNueva?.id || 'matrimonio';
        const esFiliacion = ['filial', 'biologica'].includes(tipo);
        if (!esFiliacion || this.origenConexion) {
            return;
        }
        // Permite seleccionar una línea de pareja como origen de un vínculo filial/biológico
        this.origenConexion = enlace;
        this.aplicarResaltadoOrigen(enlace);
    }

    private manejarClickConexion(elemento: dia.Element) {
        if (!this.origenConexion) {
            this.origenConexion = elemento;
            this.aplicarResaltadoOrigen(elemento);
            return;
        }
        if (this.origenConexion.id === elemento.id) {
            this.origenConexion = null;
            this.limpiarResaltadoOrigen();
            return;
        }
        const tipo: TipoRelacion = this.tipoRelacionNueva?.id || 'matrimonio';
        const link = this.crearEnlace(this.origenConexion, elemento, {
            kind: 'relacion',
            tipo,
            etiqueta: ''
        });
        this.origenConexion = null;
        this.limpiarResaltadoOrigen();
        this.modoConectar = false;
        this.seleccionarEnlace(link);
    }

    private crearEnlace(source: dia.Cell, target: dia.Element, meta: RelacionMeta, id?: string, persist = true): dia.Link {
        const config: any = {
            source: { id: source.id },
            target: { id: target.id }
        };
        if (id) {
            config.id = id;
        }
        const link = new shapes.standard.Link(config);
        link.set('familiogramaMeta', meta);
        this.aplicarEstiloEnlace(link, meta);
        link.addTo(this.graph);
        if (persist) {
            this.syncSvgAndPersist(true);
        }
        return link;
    }

    private aplicarEstiloEnlace(link: dia.Link, meta: RelacionMeta) {
        const esPareja = ['matrimonio', 'consanguinidad', 'concubinato', 'noviazgo', 'separacion', 'divorcio'].includes(meta.tipo);
        const esFiliacion = ['filial', 'biologica'].includes(meta.tipo);

        const sourceId = link.source().id;
        const targetId = link.target().id;
        const sourceCell = sourceId ? this.graph?.getCell(sourceId) : null;
        const origenEsEnlace = !!sourceCell && sourceCell.isLink();

        if (esPareja) {
            // Según Anexo (pág. 25): trazos horizontales que nacen desde el centro inferior de ambos símbolos
            link.source({
                id: sourceId,
                anchor: { name: 'bottom', args: { useModelGeometry: true } },
                connectionPoint: { name: 'anchor' }
            });
            link.target({
                id: targetId,
                anchor: { name: 'bottom', args: { useModelGeometry: true } },
                connectionPoint: { name: 'anchor' }
            });
            link.router('manhattan', {
                step: 10,
                padding: 24,
                startDirections: ['bottom'],
                endDirections: ['bottom'],
                excludeTypes: ['standard.Rectangle']
            });
            link.connector('rounded', { radius: 2 });
        } else if (esFiliacion) {
            // Filiación: nace desde el punto medio de la línea de pareja o desde el centro inferior de la figura hacia el centro superior del hijo/a
            if (origenEsEnlace) {
                link.source({
                    id: sourceId,
                    anchor: { name: 'connectionRatio', args: { ratio: 0.5 } },
                    connectionPoint: { name: 'anchor' }
                });
            } else {
                link.source({
                    id: sourceId,
                    anchor: { name: 'bottom', args: { useModelGeometry: true } },
                    connectionPoint: { name: 'anchor' }
                });
            }
            link.target({
                id: targetId,
                anchor: { name: 'top', args: { useModelGeometry: true } },
                connectionPoint: { name: 'anchor' }
            });
            link.router('manhattan', {
                step: 10,
                padding: 14,
                startDirections: ['bottom'],
                endDirections: ['top'],
                excludeTypes: ['standard.Rectangle']
            });
            link.connector('rounded', { radius: 2 });
        } else {
            // Relaciones afectivas: trazos directos entre el borde del cuerpo de ambos símbolos
            link.source({
                id: sourceId,
                anchor: { name: 'center', args: { useModelGeometry: true } },
                connectionPoint: { name: 'boundary', args: { selector: 'body' } }
            });
            link.target({
                id: targetId,
                anchor: { name: 'center', args: { useModelGeometry: true } },
                connectionPoint: { name: 'boundary', args: { selector: 'body' } }
            });
            link.router('normal');
            link.connector(meta.tipo === 'conflictiva' ? 'jumpover' : 'normal');
        }

        let stroke = '#1e293b';
        let strokeWidth = 2;
        let strokeDasharray = 'none';
        let doubleLine = false;
        let markText = '';

        switch (meta.tipo) {
            case 'consanguinidad':
            case 'unida':
                doubleLine = true;
                strokeWidth = 6;
                break;
            case 'muy-unida':
                doubleLine = true;
                strokeWidth = 8;
                stroke = '#0f766e';
                break;
            case 'concubinato':
            case 'biologica':
                strokeDasharray = '7 5';
                break;
            case 'noviazgo':
            case 'distante':
                strokeDasharray = '3 4';
                stroke = '#475569';
                break;
            case 'separacion':
                markText = '/';
                break;
            case 'divorcio':
                markText = '//';
                break;
            case 'conflictiva':
                stroke = '#dc2626';
                strokeWidth = 2.5;
                strokeDasharray = '6 3 2 3';
                markText = '⚡';
                break;
        }

        link.attr({
            line: {
                stroke,
                strokeWidth,
                strokeDasharray,
                targetMarker: { type: 'none' }
            },
            wrapper: {
                stroke: doubleLine ? '#ffffff' : 'transparent',
                strokeWidth: doubleLine ? 2 : 10
            }
        });

        const labels: dia.Link.Label[] = [];
        if (markText) {
            labels.push({
                position: 0.5,
                attrs: {
                    text: {
                        text: markText,
                        fill: meta.tipo === 'conflictiva' ? '#dc2626' : '#0f172a',
                        fontSize: 15,
                        fontWeight: 'bold'
                    },
                    rect: {
                        fill: '#ffffff',
                        stroke: 'none',
                        refWidth: '120%',
                        refHeight: '110%'
                    }
                }
            });
        }
        if (meta.etiqueta) {
            labels.push({
                position: { distance: 0.5, offset: markText ? -18 : -12 },
                attrs: {
                    text: {
                        text: meta.etiqueta,
                        fill: '#334155',
                        fontSize: 11
                    },
                    rect: {
                        fill: '#ffffff',
                        fillOpacity: 0.85,
                        stroke: 'none'
                    }
                }
            });
        }
        link.labels(labels);
    }

    // --- Inspector / Selección y Contorno visual ---

    private aplicarResaltadoSeleccion(cell: dia.Cell) {
        this.limpiarResaltadoSeleccion();
        if (!this.paper || !cell) {
            return;
        }
        const view = this.paper.findViewByModel(cell);
        if (!view) {
            return;
        }
        const selector = cell.isLink() ? 'line' : 'body';
        highlighters.mask.add(view, selector, 'familiograma-selection', {
            padding: cell.isLink() ? 4 : 6,
            deep: false,
            attrs: {
                stroke: '#0284c7',
                'stroke-width': cell.isLink() ? 3 : 2.5,
                'stroke-dasharray': '5 3',
                'stroke-linejoin': 'round',
                'stroke-linecap': 'round'
            }
        });
        this.celdaResaltada = cell;
    }

    private limpiarResaltadoSeleccion() {
        if (this.paper && this.celdaResaltada) {
            const view = this.paper.findViewByModel(this.celdaResaltada);
            if (view) {
                highlighters.mask.remove(view, 'familiograma-selection');
            }
        }
        this.celdaResaltada = null;
    }

    private aplicarResaltadoOrigen(cell: dia.Cell) {
        this.limpiarResaltadoOrigen();
        if (!this.paper || !cell) {
            return;
        }
        const view = this.paper.findViewByModel(cell);
        if (!view) {
            return;
        }
        const selector = cell.isLink() ? 'line' : 'body';
        highlighters.mask.add(view, selector, 'familiograma-origin', {
            padding: cell.isLink() ? 5 : 8,
            deep: false,
            attrs: {
                stroke: '#f59e0b',
                'stroke-width': 3,
                'stroke-dasharray': '6 3',
                'stroke-linejoin': 'round',
                'stroke-linecap': 'round'
            }
        });
        this.celdaOrigenResaltada = cell;
    }

    private limpiarResaltadoOrigen() {
        if (this.paper && this.celdaOrigenResaltada) {
            const view = this.paper.findViewByModel(this.celdaOrigenResaltada);
            if (view) {
                highlighters.mask.remove(view, 'familiograma-origin');
            }
        }
        this.celdaOrigenResaltada = null;
    }

    private adjuntarResizeAgrupamiento(element: dia.Element) {
        this.quitarResizeAgrupamiento();
        if (!this.paper || !element) {
            return;
        }
        const view = this.paper.findViewByModel(element);
        if (!view) {
            return;
        }
        const onResize = (model: dia.Element, width: number, height: number) => {
            this.isUpdatingFromInspector = true;
            model.resize(width, height);
            const meta: AgrupamientoMeta = {
                ...(model.get('familiogramaMeta') || {}),
                ancho: width,
                alto: height
            };
            model.set('familiogramaMeta', meta);
            if (this.agrupamientoForm && this.elementoSeleccionado?.id === model.id) {
                this.agrupamientoForm.ancho = width;
                this.agrupamientoForm.alto = height;
            }
            this.isUpdatingFromInspector = false;
        };

        const onResizeEnd = () => {
            if (this.elementoSeleccionado) {
                this.aplicarResaltadoSeleccion(this.elementoSeleccionado);
            }
            this.syncSvgAndPersist(true);
        };

        const ResizeControl = elementTools.Control.extend({
            children: [
                {
                    tagName: 'rect',
                    selector: 'handle',
                    attributes: {
                        width: 14,
                        height: 14,
                        x: -7,
                        y: -7,
                        rx: 3,
                        ry: 3,
                        fill: '#0284c7',
                        stroke: '#ffffff',
                        'stroke-width': 2,
                        cursor: 'nwse-resize'
                    }
                }
            ],
            getPosition(elementView: dia.ElementView) {
                const { width, height } = elementView.model.size();
                return { x: width, y: height };
            },
            setPosition(elementView: dia.ElementView, coordinates: { x: number; y: number }) {
                const width = Math.max(120, Math.round(coordinates.x));
                const height = Math.max(90, Math.round(coordinates.y));
                onResize(elementView.model, width, height);
            },
            onPointerUp(...args: any[]) {
                (elementTools.Control.prototype as any).onPointerUp.apply(this, args);
                onResizeEnd();
            }
        });

        const toolsView = new dia.ToolsView({
            tools: [new ResizeControl()]
        });
        view.addTools(toolsView);
        this.elementoConTools = element;
    }

    private quitarResizeAgrupamiento() {
        if (this.paper && this.elementoConTools) {
            const view = this.paper.findViewByModel(this.elementoConTools);
            if (view) {
                view.removeTools();
            }
        }
        this.elementoConTools = null;
    }

    private getEtiquetaPersona(el: dia.Element): string {
        const meta: PersonaMeta = el.get('familiogramaMeta');
        if (!meta) {
            return 'Persona';
        }
        const partes: string[] = [];
        if (meta.nombre) {
            partes.push(meta.pronombre ? `${meta.nombre} (${meta.pronombre})` : meta.nombre);
        } else {
            const simboloLabel = this.opcionesSimbolo.find(s => s.id === meta.simbolo)?.nombre || meta.simbolo;
            partes.push(`Sin nombre — ${simboloLabel}`);
        }
        if (meta.anios) {
            partes.push(meta.anios);
        }
        return partes.join(' · ');
    }

    public puedeAgregarVinculo(): boolean {
        if (this.personaForm && this.elementoSeleccionado) {
            return true;
        }
        if (this.relacionForm && this.enlaceSeleccionado) {
            const tipo = (this.relacionForm.tipo as any)?.id || this.relacionForm.tipo;
            return ['matrimonio', 'consanguinidad', 'concubinato', 'noviazgo', 'separacion', 'divorcio'].includes(tipo);
        }
        return false;
    }

    public abrirAgregarVinculo() {
        const origen: dia.Cell = this.elementoSeleccionado || this.enlaceSeleccionado;
        if (!origen || !this.graph) {
            return;
        }

        const idsExcluidos = new Set<string>([String(origen.id)]);
        if (origen.isLink()) {
            const srcId = origen.source()?.id;
            const tgtId = origen.target()?.id;
            if (srcId) {
                idsExcluidos.add(String(srcId));
            }
            if (tgtId) {
                idsExcluidos.add(String(tgtId));
            }
            this.opcionesRelacionDisponibles = this.opcionesRelacion.filter(op => ['filial', 'biologica'].includes(op.id));
            this.vinculoRapidoTipo = this.opcionesRelacionDisponibles[0];
        } else {
            this.opcionesRelacionDisponibles = [...this.opcionesRelacion];
            this.vinculoRapidoTipo = this.opcionesRelacion[0];
        }

        const personasExistentes = this.graph.getElements()
            .filter(el => el.get('familiogramaMeta')?.kind === 'persona' && !idsExcluidos.has(String(el.id)))
            .map(el => ({
                id: String(el.id),
                nombre: this.getEtiquetaPersona(el)
            }));

        this.personasDestinoDisponibles = [
            { id: this.nuevaPersonaId, nombre: '+ Nueva persona...' },
            ...personasExistentes
        ];

        this.vinculoRapidoDestino = null;
        this.vinculoRapidoEtiqueta = '';
        this.nuevaPersonaNombre = '';
        this.nuevaPersonaSimbolo = this.opcionesSimbolo[1];
        this.mostrandoAgregarVinculo = true;
        this.modoConectar = false;
        this.origenConexion = origen;
        this.aplicarResaltadoOrigen(origen);
    }

    public cancelarAgregarVinculo() {
        this.mostrandoAgregarVinculo = false;
        this.vinculoRapidoDestino = null;
        this.vinculoRapidoEtiqueta = '';
        this.nuevaPersonaNombre = '';
        this.origenConexion = null;
        this.limpiarResaltadoOrigen();
    }

    public get esDestinoNuevaPersona(): boolean {
        const destinoId = this.vinculoRapidoDestino?.id || this.vinculoRapidoDestino;
        return destinoId === this.nuevaPersonaId;
    }

    public get esVinculoRapidoFiliacion(): boolean {
        const tipo = (this.vinculoRapidoTipo as any)?.id || this.vinculoRapidoTipo;
        return ['filial', 'biologica'].includes(tipo);
    }

    private calcularPosicionNuevaPersona(origen: dia.Cell, tipo: TipoRelacion): { x: number; y: number } {
        const esPareja = ['matrimonio', 'consanguinidad', 'concubinato', 'noviazgo', 'separacion', 'divorcio'].includes(tipo);
        const esFiliacion = ['filial', 'biologica'].includes(tipo);

        let baseX = 280;
        let baseY = 220;

        if (origen.isElement()) {
            const pos = origen.position();
            baseX = pos.x;
            baseY = pos.y;
        } else if (origen.isLink()) {
            const src = this.graph.getCell(origen.source()?.id);
            const tgt = this.graph.getCell(origen.target()?.id);
            if (src?.isElement() && tgt?.isElement()) {
                const p1 = src.position();
                const p2 = tgt.position();
                baseX = Math.round((p1.x + p2.x) / 2);
                baseY = Math.max(p1.y, p2.y);
            }
        }

        let targetX = baseX + 180;
        let targetY = baseY;

        if (esFiliacion) {
            targetX = baseX;
            targetY = baseY + 150;
        } else if (esPareja) {
            targetX = baseX + 200;
            targetY = baseY;
        }

        // Evitar superposición con nodos existentes
        const existentes = this.graph.getElements()
            .filter(el => el.get('familiogramaMeta')?.kind === 'persona')
            .map(el => el.position());

        let intentos = 0;
        while (existentes.some(p => Math.abs(p.x - targetX) < 110 && Math.abs(p.y - targetY) < 70) && intentos < 8) {
            targetX += 150;
            intentos++;
        }

        return { x: targetX, y: targetY };
    }

    public confirmarVinculoRapido() {
        const origen: dia.Cell = this.elementoSeleccionado || this.enlaceSeleccionado;
        const destinoId = this.vinculoRapidoDestino?.id || this.vinculoRapidoDestino;
        if (!origen || !destinoId || !this.graph) {
            return;
        }

        if (destinoId === this.nuevaPersonaId) {
            this.guardarEstadoUndo();
            const tipo: TipoRelacion = (this.vinculoRapidoTipo as any)?.id || this.vinculoRapidoTipo || (origen.isLink() ? 'filial' : 'matrimonio');
            const simbolo: TipoSimbolo = (this.nuevaPersonaSimbolo as any)?.id || this.nuevaPersonaSimbolo || 'circulo';
            const etiqueta = (this.vinculoRapidoEtiqueta || '').trim();
            const pos = this.calcularPosicionNuevaPersona(origen, tipo);

            this.isUpdatingFromInspector = true;
            const nuevaPersona = this.crearNodoPersona(pos.x, pos.y, {
                kind: 'persona',
                simbolo,
                nombre: (this.nuevaPersonaNombre || '').trim(),
                pronombre: '',
                anios: '',
                padecimiento: '',
                esIndice: false,
                fallecido: false,
                adoptado: false,
                rolEspecial: ''
            });
            this.crearEnlace(origen, nuevaPersona, {
                kind: 'relacion',
                tipo,
                etiqueta
            }, undefined, false);
            this.isUpdatingFromInspector = false;

            this.cancelarAgregarVinculo();
            this.seleccionarElemento(nuevaPersona);
            this.syncSvgAndPersist(true);
            return;
        }

        const destino = this.graph.getCell(destinoId);
        if (!destino || !destino.isElement()) {
            return;
        }
        this.crearVinculoDesdeSidebar(origen, destino);
    }

    private completarVinculoRapidoEnCanvas(destino: dia.Element) {
        const origen: dia.Cell = this.elementoSeleccionado || this.enlaceSeleccionado;
        if (!origen || String(origen.id) === String(destino.id)) {
            return;
        }
        if (origen.isLink()) {
            const srcId = String(origen.source()?.id || '');
            const tgtId = String(origen.target()?.id || '');
            if (String(destino.id) === srcId || String(destino.id) === tgtId) {
                return;
            }
        }
        this.crearVinculoDesdeSidebar(origen, destino);
    }

    private crearVinculoDesdeSidebar(origen: dia.Cell, destino: dia.Element) {
        this.guardarEstadoUndo();
        const tipo: TipoRelacion = (this.vinculoRapidoTipo as any)?.id || this.vinculoRapidoTipo || (origen.isLink() ? 'filial' : 'matrimonio');
        const etiqueta = (this.vinculoRapidoEtiqueta || '').trim();
        this.cancelarAgregarVinculo();
        const link = this.crearEnlace(origen, destino, {
            kind: 'relacion',
            tipo,
            etiqueta
        });
        this.seleccionarEnlace(link);
    }

    private seleccionarElemento(element: dia.Element) {
        this.limpiarSeleccion();
        this.elementoSeleccionado = element;
        const meta = element.get('familiogramaMeta');
        if (meta?.kind === 'persona') {
            this.personaForm = { ...meta };
        } else if (meta?.kind === 'agrupamiento') {
            this.agrupamientoForm = { ...meta };
            this.adjuntarResizeAgrupamiento(element);
        }
        this.aplicarResaltadoSeleccion(element);
    }

    private seleccionarEnlace(link: dia.Link) {
        this.limpiarSeleccion();
        this.enlaceSeleccionado = link;
        const meta = link.get('familiogramaMeta');
        if (meta?.kind === 'relacion') {
            this.relacionForm = { ...meta };
        }
        this.aplicarResaltadoSeleccion(link);
    }

    public limpiarSeleccion() {
        this.limpiarResaltadoSeleccion();
        this.quitarResizeAgrupamiento();
        this.cancelarAgregarVinculo();
        this.elementoSeleccionado = null;
        this.enlaceSeleccionado = null;
        this.personaForm = null;
        this.agrupamientoForm = null;
        this.relacionForm = null;
    }

    // --- Modos Mano / Selección múltiple, Deshacer y Limpiar todo ---

    public setModoHerramienta(modo: 'mano' | 'seleccion') {
        this.modoHerramienta = modo;
        if (modo === 'mano') {
            this.limpiarSeleccionMultiple();
        } else {
            this.limpiarSeleccion();
        }
    }

    private toggleSeleccionMultiple(cell: dia.Cell, sincronizarInspector = true) {
        if (!this.paper || !cell) {
            return;
        }
        const idx = this.seleccionMultiple.findIndex(c => c.id === cell.id);
        const view = this.paper.findViewByModel(cell);
        if (idx >= 0) {
            this.seleccionMultiple.splice(idx, 1);
            if (view) {
                highlighters.mask.remove(view, 'familiograma-multi');
            }
        } else {
            this.seleccionMultiple.push(cell);
            if (view) {
                const selector = cell.isLink() ? 'line' : 'body';
                highlighters.mask.add(view, selector, 'familiograma-multi', {
                    padding: cell.isLink() ? 4 : 6,
                    deep: false,
                    attrs: {
                        stroke: '#0284c7',
                        'stroke-width': 2.5,
                        'stroke-dasharray': '5 3',
                        'stroke-linejoin': 'round'
                    }
                });
            }
        }
        if (sincronizarInspector) {
            this.sincronizarInspectorConSeleccionMultiple();
        }
    }

    private sincronizarInspectorConSeleccionMultiple() {
        if (this.seleccionMultiple.length === 1) {
            const unica = this.seleccionMultiple[0];
            if (unica.isElement()) {
                this.seleccionarElemento(unica);
            } else if (unica.isLink()) {
                this.seleccionarEnlace(unica);
            }
        } else {
            this.limpiarSeleccion();
        }
    }

    public limpiarSeleccionMultiple() {
        if (this.paper && this.seleccionMultiple.length) {
            for (const cell of this.seleccionMultiple) {
                const view = this.paper.findViewByModel(cell);
                if (view) {
                    highlighters.mask.remove(view, 'familiograma-multi');
                }
            }
        }
        this.seleccionMultiple = [];
    }

    public eliminarSeleccionMultiple() {
        if (!this.seleccionMultiple.length || !this.graph) {
            return;
        }
        this.guardarEstadoUndo();
        this.isUpdatingFromInspector = true;
        const aEliminar = [...this.seleccionMultiple];
        this.limpiarSeleccionMultiple();
        for (const cell of aEliminar) {
            if (this.graph.getCell(cell.id)) {
                cell.remove();
            }
        }
        this.isUpdatingFromInspector = false;
        this.actualizarDimensionesCanvas();
        this.syncSvgAndPersist(true);
    }

    public guardarEstadoUndo() {
        if (!this.graph) {
            return;
        }
        const snapshot = JSON.parse(JSON.stringify(this.graph.toJSON()));
        const ultimo = this.historialEstados[this.historialEstados.length - 1];
        if (ultimo && JSON.stringify(ultimo) === JSON.stringify(snapshot)) {
            return;
        }
        this.historialEstados.push(snapshot);
        if (this.historialEstados.length > this.maxHistorial) {
            this.historialEstados.shift();
        }
    }

    public deshacer() {
        if (!this.historialEstados.length || !this.graph) {
            return;
        }
        const estadoAnterior = this.historialEstados.pop();
        this.limpiarSeleccion();
        this.limpiarSeleccionMultiple();
        this.restaurarGrafoDesdeDatos(estadoAnterior);
        this.actualizarDimensionesCanvas();
        this.syncSvgAndPersist(true);
    }

    public limpiarTodo() {
        if (!this.graph || this.graph.getCells().length === 0) {
            return;
        }
        this.plex.confirm('¿Está seguro que desea eliminar todos los elementos del familiograma?', 'Limpiar todo').then(confirmado => {
            if (!confirmado) {
                return;
            }
            this.guardarEstadoUndo();
            this.isUpdatingFromInspector = true;
            this.limpiarSeleccion();
            this.limpiarSeleccionMultiple();
            this.graph.clear();
            this.isUpdatingFromInspector = false;
            this.resetZoom();
            this.syncSvgAndPersist(true);
        });
    }

    private existeIndividuoIndice(excluirId?: string): boolean {
        if (!this.graph) {
            return false;
        }
        return this.graph.getElements().some(el => {
            if (excluirId && String(el.id) === String(excluirId)) {
                return false;
            }
            const meta: PersonaMeta = el.get('familiogramaMeta');
            return meta?.kind === 'persona' && !!meta.esIndice;
        });
    }

    private desmarcarOtrosIndices(exceptId?: string) {
        if (!this.graph) {
            return;
        }
        for (const el of this.graph.getElements()) {
            if (exceptId && String(el.id) === String(exceptId)) {
                continue;
            }
            const meta: PersonaMeta = el.get('familiogramaMeta');
            if (meta?.kind === 'persona' && meta.esIndice) {
                const actualizado: PersonaMeta = { ...meta, esIndice: false };
                el.set('familiogramaMeta', actualizado);
                this.aplicarEstiloPersona(el, actualizado);
            }
        }
    }

    public actualizarPersonaSeleccionada() {
        if (!this.elementoSeleccionado || !this.personaForm) {
            return;
        }
        this.guardarEstadoUndo();
        this.isUpdatingFromInspector = true;
        const meta: PersonaMeta = {
            ...this.personaForm,
            simbolo: (this.personaForm.simbolo as any)?.id || this.personaForm.simbolo,
            pronombre: (this.personaForm.pronombre as any)?.id ?? this.personaForm.pronombre,
            rolEspecial: (this.personaForm.rolEspecial as any)?.id ?? this.personaForm.rolEspecial
        };
        if (meta.esIndice) {
            this.desmarcarOtrosIndices(String(this.elementoSeleccionado.id));
        }
        this.elementoSeleccionado.set('familiogramaMeta', meta);
        this.aplicarEstiloPersona(this.elementoSeleccionado, meta);
        this.aplicarResaltadoSeleccion(this.elementoSeleccionado);
        this.isUpdatingFromInspector = false;
        this.syncSvgAndPersist(true);
    }

    public actualizarAgrupamientoSeleccionado() {
        if (!this.elementoSeleccionado || !this.agrupamientoForm) {
            return;
        }
        this.isUpdatingFromInspector = true;
        const ancho = Math.max(120, Number(this.agrupamientoForm.ancho) || 240);
        const alto = Math.max(90, Number(this.agrupamientoForm.alto) || 160);
        const meta: AgrupamientoMeta = {
            ...this.agrupamientoForm,
            ancho,
            alto
        };
        this.elementoSeleccionado.set('familiogramaMeta', meta);
        this.elementoSeleccionado.resize(ancho, alto);
        this.elementoSeleccionado.attr({
            body: {
                strokeDasharray: meta.permeable ? '8 5' : 'none'
            },
            label: {
                text: meta.etiqueta || ''
            }
        });
        this.elementoSeleccionado.toBack();
        this.isUpdatingFromInspector = false;
        this.syncSvgAndPersist(true);
    }

    public actualizarEnlaceSeleccionado() {
        if (!this.enlaceSeleccionado || !this.relacionForm) {
            return;
        }
        this.isUpdatingFromInspector = true;
        const meta: RelacionMeta = {
            ...this.relacionForm,
            tipo: (this.relacionForm.tipo as any)?.id || this.relacionForm.tipo
        };
        this.enlaceSeleccionado.set('familiogramaMeta', meta);
        this.aplicarEstiloEnlace(this.enlaceSeleccionado, meta);
        this.aplicarResaltadoSeleccion(this.enlaceSeleccionado);
        this.isUpdatingFromInspector = false;
        this.syncSvgAndPersist(true);
    }

    public eliminarSeleccionado() {
        if (this.elementoSeleccionado) {
            this.guardarEstadoUndo();
            this.elementoSeleccionado.remove();
            this.limpiarSeleccion();
            this.limpiarSeleccionMultiple();
            this.syncSvgAndPersist(true);
        } else if (this.enlaceSeleccionado) {
            this.guardarEstadoUndo();
            this.enlaceSeleccionado.remove();
            this.limpiarSeleccion();
            this.limpiarSeleccionMultiple();
            this.syncSvgAndPersist(true);
        }
    }

    // --- Zoom, Pan y Scrollbars ---

    private onPanMove(evt: MouseEvent) {
        const scrollEl = this.canvasScroll?.nativeElement;
        if (!scrollEl) {
            return;
        }
        if (this.isMarqueeSelecting) {
            const rect = scrollEl.getBoundingClientRect();
            const curX = evt.clientX - rect.left + scrollEl.scrollLeft;
            const curY = evt.clientY - rect.top + scrollEl.scrollTop;
            const dx = curX - this.marqueeStartX;
            const dy = curY - this.marqueeStartY;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
                this.panMoved = true;
            }
            this.marqueeBox = {
                left: Math.min(this.marqueeStartX, curX),
                top: Math.min(this.marqueeStartY, curY),
                width: Math.abs(dx),
                height: Math.abs(dy)
            };
            return;
        }
        if (!this.isPanning) {
            return;
        }
        const dx = evt.clientX - this.panStartX;
        const dy = evt.clientY - this.panStartY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
            this.panMoved = true;
        }
        scrollEl.scrollLeft = this.panStartScrollLeft - dx;
        scrollEl.scrollTop = this.panStartScrollTop - dy;
    }

    private onPanEnd() {
        if (this.isMarqueeSelecting) {
            this.isMarqueeSelecting = false;
            window.removeEventListener('mousemove', this.boundOnPanMove);
            window.removeEventListener('mouseup', this.boundOnPanEnd);
            if (this.marqueeBox && (this.marqueeBox.width > 5 || this.marqueeBox.height > 5) && this.graph && this.paper) {
                const { left, top, width, height } = this.marqueeBox;
                const gx1 = left / this.zoomLevel + this.contentOriginX;
                const gy1 = top / this.zoomLevel + this.contentOriginY;
                const gx2 = (left + width) / this.zoomLevel + this.contentOriginX;
                const gy2 = (top + height) / this.zoomLevel + this.contentOriginY;

                this.limpiarSeleccionMultiple();
                for (const el of this.graph.getElements()) {
                    const b = el.getBBox();
                    const intersecta = b.x <= gx2 && (b.x + b.width) >= gx1 && b.y <= gy2 && (b.y + b.height) >= gy1;
                    if (intersecta) {
                        this.toggleSeleccionMultiple(el, false);
                    }
                }
                this.sincronizarInspectorConSeleccionMultiple();
            }
            this.marqueeBox = null;
            return;
        }
        if (!this.isPanning) {
            return;
        }
        this.isPanning = false;
        window.removeEventListener('mousemove', this.boundOnPanMove);
        window.removeEventListener('mouseup', this.boundOnPanEnd);
    }

    public onCanvasWheel(evt: WheelEvent) {
        if (!this.paper || !(evt.ctrlKey || evt.metaKey)) {
            return;
        }
        evt.preventDefault();
        const delta = evt.deltaY < 0 ? 0.12 : -0.12;
        this.aplicarZoom(this.zoomLevel + delta, evt.clientX, evt.clientY);
    }

    @HostListener('window:keydown', ['$event'])
    public onKeyDown(evt: KeyboardEvent) {
        if (this.soloValores) {
            return;
        }
        const target = evt.target as HTMLElement;
        if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
            return;
        }

        if ((evt.ctrlKey || evt.metaKey) && evt.key.toLowerCase() === 'z') {
            evt.preventDefault();
            this.deshacer();
            return;
        }

        if ((evt.key === 'Delete' || evt.key === 'Backspace') && this.seleccionMultiple.length > 0) {
            evt.preventDefault();
            this.eliminarSeleccionMultiple();
            return;
        }

        if (!this.elementoSeleccionado) {
            return;
        }

        const step = evt.shiftKey ? 20 : 10;
        let dx = 0;
        let dy = 0;

        switch (evt.key) {
            case 'ArrowUp':
                dy = -step;
                break;
            case 'ArrowDown':
                dy = step;
                break;
            case 'ArrowLeft':
                dx = -step;
                break;
            case 'ArrowRight':
                dx = step;
                break;
            default:
                return;
        }

        evt.preventDefault();
        this.elementoSeleccionado.translate(dx, dy);
    }

    public zoom(delta: number) {
        if (!this.paper) {
            return;
        }
        this.aplicarZoom(this.zoomLevel + delta);
    }

    private aplicarZoom(nuevoZoom: number, focalClientX?: number, focalClientY?: number) {
        if (!this.paper) {
            return;
        }
        const clamped = Math.min(2, Math.max(0.35, Number(nuevoZoom.toFixed(2))));
        const prevZoom = this.zoomLevel;
        if (clamped === prevZoom) {
            return;
        }

        const scrollEl = this.canvasScroll?.nativeElement;
        let offsetX = 0;
        let offsetY = 0;
        let graphX = 0;
        let graphY = 0;

        if (scrollEl) {
            const rect = scrollEl.getBoundingClientRect();
            offsetX = focalClientX !== undefined ? (focalClientX - rect.left) : (scrollEl.clientWidth / 2);
            offsetY = focalClientY !== undefined ? (focalClientY - rect.top) : (scrollEl.clientHeight / 2);
            graphX = (scrollEl.scrollLeft + offsetX) / prevZoom + this.contentOriginX;
            graphY = (scrollEl.scrollTop + offsetY) / prevZoom + this.contentOriginY;
        }

        this.zoomLevel = clamped;
        this.paper.scale(this.zoomLevel, this.zoomLevel);
        this.actualizarDimensionesCanvas();

        if (scrollEl) {
            scrollEl.scrollLeft = Math.max(0, (graphX - this.contentOriginX) * this.zoomLevel - offsetX);
            scrollEl.scrollTop = Math.max(0, (graphY - this.contentOriginY) * this.zoomLevel - offsetY);
        }
    }

    private actualizarDimensionesCanvas() {
        if (!this.paper || !this.graph) {
            return;
        }
        const scrollEl = this.canvasScroll?.nativeElement;
        const minW = scrollEl ? scrollEl.clientWidth : 700;
        const minH = scrollEl ? scrollEl.clientHeight : 520;

        const area = this.paper.getContentArea();
        const modelBBox = this.graph.getBBox();
        let bbox: { x: number; y: number; width: number; height: number } =
            (area && area.width > 0 && area.height > 0) ? area : modelBBox;
        if (bbox && modelBBox && modelBBox.width > 0 && modelBBox.height > 0) {
            const minX = Math.min(bbox.x, modelBBox.x);
            const minY = Math.min(bbox.y, modelBBox.y);
            const maxX = Math.max(bbox.x + bbox.width, modelBBox.x + modelBBox.width);
            const maxY = Math.max(bbox.y + bbox.height, modelBBox.y + modelBBox.height);
            bbox = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
        }

        if (bbox && bbox.width > 0 && bbox.height > 0) {
            const pad = 120;
            this.contentOriginX = Math.min(0, Math.floor(bbox.x - pad));
            this.contentOriginY = Math.min(0, Math.floor(bbox.y - pad));
            const contentW = Math.ceil((bbox.x + bbox.width + pad - this.contentOriginX) * this.zoomLevel);
            const contentH = Math.ceil((bbox.y + bbox.height + pad - this.contentOriginY) * this.zoomLevel);
            const paperW = Math.max(minW, contentW);
            const paperH = Math.max(minH, contentH);
            this.paper.setDimensions(paperW, paperH);
            this.paper.translate(-this.contentOriginX * this.zoomLevel, -this.contentOriginY * this.zoomLevel);
        } else {
            this.contentOriginX = 0;
            this.contentOriginY = 0;
            this.paper.setDimensions(minW, minH);
            this.paper.translate(0, 0);
        }
    }

    public get zoomPorcentaje(): number {
        return Math.round(this.zoomLevel * 100);
    }

    public resetZoom() {
        if (!this.paper || !this.graph) {
            return;
        }
        const scrollEl = this.canvasScroll?.nativeElement;
        const viewW = scrollEl?.clientWidth || 700;
        const viewH = scrollEl?.clientHeight || 520;

        this.paper.setDimensions(viewW, viewH);
        this.contentOriginX = 0;
        this.contentOriginY = 0;

        if (this.graph.getCells().length > 0) {
            this.paper.scaleContentToFit({
                padding: 35,
                minScale: 0.35,
                maxScale: 1.1,
                preserveAspectRatio: true
            });
            this.zoomLevel = Number(this.paper.scale().sx.toFixed(2));
            const tx = this.paper.translate().tx;
            const ty = this.paper.translate().ty;
            this.contentOriginX = -tx / this.zoomLevel;
            this.contentOriginY = -ty / this.zoomLevel;
        } else {
            this.zoomLevel = 1;
            this.paper.scale(1, 1);
            this.paper.translate(0, 0);
        }

        if (scrollEl) {
            scrollEl.scrollLeft = 0;
            scrollEl.scrollTop = 0;
        }
    }

    private calcularOffsetNuevoBloque(): number {
        if (!this.graph || this.graph.getCells().length === 0) {
            return 0;
        }
        const bbox = this.graph.getBBox();
        if (!bbox || bbox.width <= 0) {
            return 0;
        }
        return Math.ceil(bbox.x + bbox.width + 120);
    }

    private crearAgrupamientoEnPosicion(x: number, y: number, ancho: number, alto: number, etiqueta: string, permeable = true): dia.Element {
        const rect = new shapes.standard.Rectangle({
            position: { x, y },
            size: { width: ancho, height: alto },
            attrs: {
                body: {
                    fill: 'rgba(14, 165, 233, 0.04)',
                    stroke: '#334155',
                    strokeWidth: 1.8,
                    rx: 14,
                    ry: 14,
                    strokeDasharray: permeable ? '8 5' : 'none'
                },
                label: {
                    text: etiqueta,
                    fill: '#475569',
                    fontSize: 11,
                    x: 'calc(0.5*w)',
                    y: 'calc(h+6)',
                    textAnchor: 'middle',
                    textVerticalAnchor: 'top'
                }
            }
        });
        rect.set('familiogramaMeta', {
            kind: 'agrupamiento',
            permeable,
            etiqueta,
            ancho,
            alto
        } as AgrupamientoMeta);
        rect.addTo(this.graph);
        rect.toBack();
        return rect;
    }

    private enfocarElementos(elementos: dia.Element[]) {
        const scrollEl = this.canvasScroll?.nativeElement;
        if (!scrollEl || !elementos?.length) {
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of elementos) {
            const b = el.getBBox();
            minX = Math.min(minX, b.x);
            minY = Math.min(minY, b.y);
            maxX = Math.max(maxX, b.x + b.width);
            maxY = Math.max(maxY, b.y + b.height);
        }
        if (!isFinite(minX) || !isFinite(minY)) {
            return;
        }
        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const targetScrollLeft = (centerX - this.contentOriginX) * this.zoomLevel - scrollEl.clientWidth / 2;
        const targetScrollTop = (centerY - this.contentOriginY) * this.zoomLevel - scrollEl.clientHeight / 2;
        scrollEl.scrollTo({
            left: Math.max(0, targetScrollLeft),
            top: Math.max(0, targetScrollTop),
            behavior: 'smooth'
        });
    }

    public aplicarPlantilla(event: any) {
        const tipo = event?.value?.id || event?.value;
        if (!tipo || !this.graph) {
            return;
        }
        this.guardarEstadoUndo();
        this.isUpdatingFromInspector = true;
        this.limpiarSeleccion();
        this.limpiarSeleccionMultiple();

        const ox = this.calcularOffsetNuevoBloque();
        const nuevosElementos: dia.Element[] = [];
        const crearP = (x: number, y: number, simbolo: TipoSimbolo, nombre: string, extras: Partial<PersonaMeta> = {}) => {
            const nodo = this.crearNodoPersona(ox + x, y, {
                kind: 'persona',
                simbolo,
                nombre,
                pronombre: '',
                anios: '',
                padecimiento: '',
                esIndice: false,
                fallecido: false,
                adoptado: false,
                rolEspecial: '',
                ...extras
            });
            nuevosElementos.push(nodo);
            return nodo;
        };

        let primerElemento: dia.Element = null;

        switch (tipo) {
            case 'persona': {
                primerElemento = crearP(100, 120, 'circulo', '');
                break;
            }
            case 'convivencia': {
                primerElemento = this.crearAgrupamientoEnPosicion(ox + 60, 60, 320, 220, 'Convivientes (+ permeable)', true);
                nuevosElementos.push(primerElemento);
                break;
            }
            case 'pareja': {
                const p1 = crearP(80, 100, 'cuadrado', 'Progenitor/a 1');
                const p2 = crearP(320, 100, 'circulo', 'Progenitor/a 2');
                this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'matrimonio', etiqueta: '' }, undefined, false);
                primerElemento = p1;
                break;
            }
            case 'nuclear-2hijos': {
                const casa = this.crearAgrupamientoEnPosicion(ox + 40, 30, 520, 340, 'Convivientes (+ permeable)', true);
                nuevosElementos.push(casa);
                const p1 = crearP(100, 80, 'cuadrado', 'Padre / Madre 1');
                const p2 = crearP(380, 80, 'circulo', 'Padre / Madre 2');
                const h1 = crearP(130, 250, 'circulo', 'Hijo/a 1');
                const h2 = crearP(350, 250, 'cuadrado', 'Hijo/a 2');
                const pareja = this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'matrimonio', etiqueta: '' }, undefined, false);
                this.crearEnlace(pareja, h1, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
                this.crearEnlace(pareja, h2, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
                casa.toBack();
                primerElemento = p1;
                break;
            }
            case 'monoparental': {
                const casa = this.crearAgrupamientoEnPosicion(ox + 40, 30, 320, 340, 'Convivientes (+ permeable)', true);
                nuevosElementos.push(casa);
                const p1 = crearP(160, 80, 'circulo', 'Progenitor/a');
                const h1 = crearP(160, 250, 'rombo', 'Hijo/a');
                this.crearEnlace(p1, h1, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
                casa.toBack();
                primerElemento = p1;
                break;
            }
            case 'adopcion': {
                const casa = this.crearAgrupamientoEnPosicion(ox + 40, 30, 480, 340, 'Convivientes (+ permeable)', true);
                nuevosElementos.push(casa);
                const p1 = crearP(100, 80, 'cuadrado', 'Progenitor/a 1');
                const p2 = crearP(340, 80, 'circulo', 'Progenitor/a 2');
                const h1 = crearP(220, 250, 'rombo', 'Hijo/a adoptado/a', { adoptado: true });
                const pareja = this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'matrimonio', etiqueta: '' }, undefined, false);
                this.crearEnlace(pareja, h1, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
                casa.toBack();
                primerElemento = h1;
                break;
            }
            case 'embarazo': {
                const casa = this.crearAgrupamientoEnPosicion(ox + 40, 30, 480, 340, 'Convivientes (+ permeable)', true);
                nuevosElementos.push(casa);
                const p1 = crearP(100, 80, 'cuadrado', 'Pareja 1');
                const p2 = crearP(340, 80, 'circulo', 'Pareja 2');
                const emb = crearP(220, 250, 'embarazo', 'Embarazo', { padecimiento: 'En curso' });
                const pareja = this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'concubinato', etiqueta: '' }, undefined, false);
                this.crearEnlace(pareja, emb, { kind: 'relacion', tipo: 'biologica', etiqueta: '' }, undefined, false);
                casa.toBack();
                primerElemento = emb;
                break;
            }
            case 'ensamblada': {
                const p1 = crearP(80, 80, 'cuadrado', 'Expareja');
                const p2 = crearP(320, 80, 'circulo', 'Referente');
                const p3 = crearP(560, 80, 'cuadrado', 'Pareja actual');
                const h1 = crearP(200, 250, 'circulo', 'Hijo/a');
                const exPareja = this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'separacion', etiqueta: '' }, undefined, false);
                this.crearEnlace(p2, p3, { kind: 'relacion', tipo: 'concubinato', etiqueta: '' }, undefined, false);
                this.crearEnlace(exPareja, h1, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
                primerElemento = p2;
                break;
            }
            case 'conflictiva': {
                const p1 = crearP(80, 120, 'cuadrado', 'Persona 1');
                const p2 = crearP(340, 120, 'circulo', 'Persona 2');
                this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'conflictiva', etiqueta: '' }, undefined, false);
                primerElemento = p1;
                break;
            }
        }

        this.isUpdatingFromInspector = false;
        this.actualizarDimensionesCanvas();
        if (primerElemento) {
            if (this.modoHerramienta === 'seleccion') {
                this.toggleSeleccionMultiple(primerElemento);
            } else {
                this.seleccionarElemento(primerElemento);
            }
        }
        setTimeout(() => {
            this.plantillaSeleccionada = null;
            this.actualizarDimensionesCanvas();
            this.enfocarElementos(nuevosElementos);
        });
        this.syncSvgAndPersist(true);
    }

    public cargarEjemploAnexo() {
        this.guardarEstadoUndo();
        this.isUpdatingFromInspector = true;
        this.limpiarSeleccion();
        this.limpiarSeleccionMultiple();

        const ox = this.calcularOffsetNuevoBloque();
        const yaTieneIndice = this.existeIndividuoIndice();
        const casa = this.crearAgrupamientoEnPosicion(ox + 40, 30, 660, 360, 'Convivientes (+ permeable)', true);

        const p1 = this.crearNodoPersona(ox + 110, 80, {
            kind: 'persona',
            simbolo: 'cuadrado',
            nombre: 'Claudia',
            pronombre: 'ella',
            anios: '1976 -',
            padecimiento: 'Mujer trans',
            esIndice: false,
            fallecido: false,
            adoptado: false,
            rolEspecial: ''
        });

        const p2 = this.crearNodoPersona(ox + 450, 80, {
            kind: 'persona',
            simbolo: 'circulo',
            nombre: 'Julián',
            pronombre: 'él',
            anios: '1980 -',
            padecimiento: 'Tabaquismo',
            esIndice: false,
            fallecido: false,
            adoptado: false,
            rolEspecial: ''
        });

        const hijo = this.crearNodoPersona(ox + 140, 260, {
            kind: 'persona',
            simbolo: 'rombo',
            nombre: 'Lihuen',
            pronombre: 'elle',
            anios: '2018 -',
            padecimiento: 'Control niño sano',
            esIndice: !yaTieneIndice,
            fallecido: false,
            adoptado: true,
            rolEspecial: ''
        });

        const embarazo = this.crearNodoPersona(ox + 440, 260, {
            kind: 'persona',
            simbolo: 'embarazo',
            nombre: 'Embarazo',
            pronombre: '',
            anios: '2° trim.',
            padecimiento: 'En curso',
            esIndice: false,
            fallecido: false,
            adoptado: false,
            rolEspecial: ''
        });

        const pareja = this.crearEnlace(p1, p2, { kind: 'relacion', tipo: 'concubinato', etiqueta: 'u. 2014' }, undefined, false);
        this.crearEnlace(pareja, hijo, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
        this.crearEnlace(pareja, embarazo, { kind: 'relacion', tipo: 'biologica', etiqueta: '' }, undefined, false);
        casa.toBack();
        this.isUpdatingFromInspector = false;
        this.resetZoom();
        this.syncSvgAndPersist(true);
    }

    public cargarEjemploCelebridades() {
        this.guardarEstadoUndo();
        this.isUpdatingFromInspector = true;
        this.limpiarSeleccion();
        this.limpiarSeleccionMultiple();

        const ox = this.calcularOffsetNuevoBloque();
        const yaTieneIndice = this.existeIndividuoIndice();

        const crearPersona = (x: number, y: number, simbolo: TipoSimbolo, nombre: string, pronombre: string, anios: string, esIndice = false) =>
            this.crearNodoPersona(ox + x, y, {
                kind: 'persona',
                simbolo,
                nombre,
                pronombre,
                anios,
                padecimiento: '',
                esIndice: esIndice && !yaTieneIndice,
                fallecido: false,
                adoptado: false,
                rolEspecial: ''
            });

        // Agrupamiento de convivencia actual
        const convivenciaActual = this.crearAgrupamientoEnPosicion(ox + 590, 30, 410, 155, 'Convivencia actual', true);

        // Generación 1: adultos
        const maxi = crearPersona(80, 80, 'cuadrado', 'Maxi López', 'él', '1984 -');
        const wanda = crearPersona(340, 80, 'circulo', 'Wanda Nara', 'ella', '1986 -', true);
        const icardi = crearPersona(620, 80, 'cuadrado', 'Mauro Icardi', 'él', '1993 -');
        const china = crearPersona(890, 80, 'circulo', 'China Suárez', 'ella', '1992 -');
        const vicuna = crearPersona(1160, 80, 'cuadrado', 'Benjamín Vicuña', 'él', '1978 -');

        // Generación 2: hijos
        const valentino = crearPersona(40, 280, 'cuadrado', 'Valentino', 'él', '2009 -');
        const constantino = crearPersona(190, 280, 'cuadrado', 'Constantino', 'él', '2010 -');
        const benedicto = crearPersona(340, 280, 'cuadrado', 'Benedicto', 'él', '2012 -');

        const francesca = crearPersona(500, 280, 'circulo', 'Francesca', 'ella', '2015 -');
        const isabella = crearPersona(660, 280, 'circulo', 'Isabella', 'ella', '2016 -');

        const magnolia = crearPersona(940, 280, 'circulo', 'Magnolia', 'ella', '2018 -');
        const amancio = crearPersona(1100, 280, 'cuadrado', 'Amancio', 'él', '2020 -');

        // Vínculos de pareja
        const parejaMaxiWanda = this.crearEnlace(maxi, wanda, { kind: 'relacion', tipo: 'divorcio', etiqueta: 'm. 2008 / d. 2013' }, undefined, false);
        const parejaWandaIcardi = this.crearEnlace(wanda, icardi, { kind: 'relacion', tipo: 'separacion', etiqueta: 'm. 2014 / s. 2024' }, undefined, false);
        this.crearEnlace(icardi, china, { kind: 'relacion', tipo: 'noviazgo', etiqueta: '2025' }, undefined, false);
        const parejaChinaVicuna = this.crearEnlace(china, vicuna, { kind: 'relacion', tipo: 'separacion', etiqueta: 'u. 2015 / s. 2021' }, undefined, false);

        // Vínculos filiales
        this.crearEnlace(parejaMaxiWanda, valentino, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
        this.crearEnlace(parejaMaxiWanda, constantino, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
        this.crearEnlace(parejaMaxiWanda, benedicto, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);

        this.crearEnlace(parejaWandaIcardi, francesca, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
        this.crearEnlace(parejaWandaIcardi, isabella, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);

        this.crearEnlace(parejaChinaVicuna, magnolia, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);
        this.crearEnlace(parejaChinaVicuna, amancio, { kind: 'relacion', tipo: 'filial', etiqueta: '' }, undefined, false);

        // Relación afectiva conflictiva
        this.crearEnlace(wanda, china, { kind: 'relacion', tipo: 'conflictiva', etiqueta: '' }, undefined, false);

        convivenciaActual.toBack();
        this.isUpdatingFromInspector = false;
        this.resetZoom();
        this.syncSvgAndPersist(true);
    }

    public onObservacionesChange() {
        this.registro.valor.observaciones = this.observaciones;
        this.emitChange();
    }

    private syncSvgAndPersist(emit: boolean) {
        if (!this.graph || !this.paper) {
            return;
        }
        // Construimos un SVG limpio solo con el .joint-viewport (sin grilla, sin masks ni tools)
        const svgElement = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svgElement.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        svgElement.setAttribute('overflow', 'visible');

        const viewportOrig = this.paper.svg.querySelector('.joint-viewport');
        if (viewportOrig) {
            const viewportClone = viewportOrig.cloneNode(true) as SVGGElement;
            viewportClone.removeAttribute('transform');
            viewportClone.querySelectorAll('.joint-highlight-mask, .joint-tools').forEach(el => el.remove());
            svgElement.appendChild(viewportClone);
        }

        // Unimos el área visual (incluye textos/vínculos) con el bbox del modelo (incluye agrupamientos recién redimensionados)
        const area = this.paper.getContentArea();
        const modelBBox = this.graph.getBBox();
        let bbox: { x: number; y: number; width: number; height: number } =
            (area && area.width > 0 && area.height > 0) ? area : modelBBox;
        if (bbox && modelBBox && modelBBox.width > 0 && modelBBox.height > 0) {
            const minX = Math.min(bbox.x, modelBBox.x);
            const minY = Math.min(bbox.y, modelBBox.y);
            const maxX = Math.max(bbox.x + bbox.width, modelBBox.x + modelBBox.width);
            const maxY = Math.max(bbox.y + bbox.height, modelBBox.y + modelBBox.height);
            bbox = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
        }

        let imgWidth = 800;
        let imgHeight = 420;
        if (bbox && bbox.width > 0 && bbox.height > 0) {
            const pad = 50;
            const vbX = Math.floor(bbox.x - pad);
            const vbY = Math.floor(bbox.y - pad);
            imgWidth = Math.ceil(bbox.width + pad * 2);
            imgHeight = Math.ceil(bbox.height + pad * 2);
            svgElement.setAttribute('viewBox', `${vbX} ${vbY} ${imgWidth} ${imgHeight}`);
            svgElement.setAttribute('width', `${imgWidth}`);
            svgElement.setAttribute('height', `${imgHeight}`);
            svgElement.setAttribute('preserveAspectRatio', 'xMidYMid meet');
        }
        const serializer = new XMLSerializer();
        const svgString = serializer.serializeToString(svgElement);

        this.registro.valor = {
            version: 1,
            engine: 'jointjs',
            data: this.graph.toJSON(),
            svg: svgString,
            snapshot: this.registro.valor?.snapshot || null,
            observaciones: this.observaciones
        };

        this.generarPngSnapshot(svgString, imgWidth, imgHeight, emit);

        if (emit) {
            this.emitChange();
        }
    }

    private generarPngSnapshot(svgString: string, width: number, height: number, emit: boolean) {
        const img = new Image();
        const svgBase64 = btoa(unescape(encodeURIComponent(svgString)));
        img.onload = () => {
            const scale = 2;
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(width, 200) * scale;
            canvas.height = Math.max(height, 150) * scale;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.scale(scale, scale);
                ctx.drawImage(img, 0, 0, width, height);
                this.registro.valor.snapshot = canvas.toDataURL('image/png');
                if (emit) {
                    this.emitChange();
                }
            }
        };
        img.src = `data:image/svg+xml;base64,${svgBase64}`;
    }
}
