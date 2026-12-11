import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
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

    private graph: dia.Graph;
    private paper: dia.Paper;
    private zoomLevel = 1;
    private isUpdatingFromInspector = false;
    private celdaResaltada: dia.Cell = null;
    private celdaOrigenResaltada: dia.Cell = null;
    private elementoConTools: dia.Element = null;

    public svgPreview: SafeHtml = null;
    public snapshotPreview: string = null;
    public observaciones = '';

    // Estado de herramienta activa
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
        { id: 'filial', nombre: 'Filiación / Adopción (continua)' },
        { id: 'biologica', nombre: 'Progenitores / Donación (discontinua)' },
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

        this.paper = new dia.Paper({
            el: this.paperContainer.nativeElement,
            model: this.graph,
            width: '100%',
            height: 520,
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
        }

        // Eventos de interacción
        this.paper.on('element:pointerclick', (elementView: dia.ElementView) => {
            const element = elementView.model;
            const meta = element.get('familiogramaMeta');

            if (this.mostrandoAgregarVinculo && meta?.kind === 'persona') {
                this.completarVinculoRapidoEnCanvas(element);
                return;
            }

            if (this.modoConectar && meta?.kind === 'persona') {
                this.manejarClickConexion(element);
                return;
            }
            this.seleccionarElemento(element);
        });

        this.paper.on('link:pointerclick', (linkView: dia.LinkView) => {
            if (this.modoConectar) {
                this.manejarClickConexionEnlace(linkView.model);
                return;
            }
            this.seleccionarEnlace(linkView.model);
        });

        this.paper.on('blank:pointerclick', () => {
            this.limpiarSeleccion();
        });

        this.graph.on('change:position add remove', () => {
            if (!this.isUpdatingFromInspector) {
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
                    refY: '100%',
                    refY2: 14,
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
                            refY: '100%',
                            refY2: 14,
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

    public actualizarPersonaSeleccionada() {
        if (!this.elementoSeleccionado || !this.personaForm) {
            return;
        }
        this.isUpdatingFromInspector = true;
        const meta: PersonaMeta = {
            ...this.personaForm,
            simbolo: (this.personaForm.simbolo as any)?.id || this.personaForm.simbolo,
            pronombre: (this.personaForm.pronombre as any)?.id ?? this.personaForm.pronombre,
            rolEspecial: (this.personaForm.rolEspecial as any)?.id ?? this.personaForm.rolEspecial
        };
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
            this.elementoSeleccionado.remove();
            this.limpiarSeleccion();
            this.syncSvgAndPersist(true);
        } else if (this.enlaceSeleccionado) {
            this.enlaceSeleccionado.remove();
            this.limpiarSeleccion();
            this.syncSvgAndPersist(true);
        }
    }

    // --- Zoom & Plantilla de ejemplo ---

    public zoom(delta: number) {
        if (!this.paper) {
            return;
        }
        this.zoomLevel = Math.min(1.8, Math.max(0.5, this.zoomLevel + delta));
        this.paper.scale(this.zoomLevel, this.zoomLevel);
    }

    public resetZoom() {
        if (!this.paper || !this.graph) {
            return;
        }
        if (this.graph.getCells().length > 0) {
            this.paper.scaleContentToFit({
                padding: 35,
                minScale: 0.5,
                maxScale: 1.1,
                preserveAspectRatio: true
            });
            this.zoomLevel = this.paper.scale().sx;
        } else {
            this.zoomLevel = 1;
            this.paper.scale(1, 1);
            this.paper.translate(0, 0);
        }
    }

    public cargarEjemploAnexo() {
        this.isUpdatingFromInspector = true;
        this.limpiarSeleccion();
        this.graph.clear();

        const casa = new shapes.standard.Rectangle({
            position: { x: 40, y: 30 },
            size: { width: 660, height: 360 },
            attrs: {
                body: {
                    fill: 'rgba(14, 165, 233, 0.04)',
                    stroke: '#334155',
                    strokeWidth: 1.8,
                    rx: 14,
                    ry: 14,
                    strokeDasharray: '8 5'
                },
                label: {
                    text: 'Convivientes (+ permeable)',
                    fill: '#475569',
                    fontSize: 11,
                    refY: '100%',
                    refY2: 14,
                    textVerticalAnchor: 'top'
                }
            }
        });
        casa.set('familiogramaMeta', {
            kind: 'agrupamiento',
            permeable: true,
            etiqueta: 'Convivientes (+ permeable)',
            ancho: 660,
            alto: 360
        } as AgrupamientoMeta);
        casa.addTo(this.graph);

        const p1 = this.crearNodoPersona(110, 80, {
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

        const p2 = this.crearNodoPersona(450, 80, {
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

        const hijo = this.crearNodoPersona(140, 260, {
            kind: 'persona',
            simbolo: 'rombo',
            nombre: 'Lihuen',
            pronombre: 'elle',
            anios: '2018 -',
            padecimiento: 'Control niño sano',
            esIndice: true,
            fallecido: false,
            adoptado: true,
            rolEspecial: ''
        });

        const embarazo = this.crearNodoPersona(440, 260, {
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
