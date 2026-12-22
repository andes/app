import { Auth } from '@andes/auth';
import { Plex } from '@andes/plex';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { forkJoin } from 'rxjs';
import { IObraSocial } from 'src/app/interfaces/IObraSocial';
import { ObraSocialService } from 'src/app/services/obraSocial.service';
import { RecetaService } from 'src/app/services/receta.service';

@Component({
    selector: 'renovar-medicacion',
    templateUrl: 'renovarMedicacion.html',
})

export class RenovarMedicacionComponent implements OnInit {
    constructor(
        public plex: Plex,
        private recetasService: RecetaService,
        private obraSocialService: ObraSocialService,
        private auth: Auth,
    ) { }

    @Input() seleccionRecetas: any[];
    @Input() profesional: any;
    @Input() paciente: any;

    @Output() reseted: EventEmitter<any> = new EventEmitter<any>();
    @Output() cerrar: EventEmitter<any> = new EventEmitter<any>();

    public financiadoresPaciente: IObraSocial[] = [];
    public datosFinanciadores: { id: string; label: string }[] = [];
    public financiadorSeleccionado: string;
    public otroFinanciadorSeleccionado: any;
    public opcionesFinanciadores: any[] = [];
    public showSelector = false;
    public showListado = false;
    public numeroAfiliado = '';
    public patronNumerico = '^[0-9]*$';
    public obraSocialSeleccionada: any = null;

    ngOnInit() {
        this.cargarObrasSocialesPaciente();
    }

    private cargarObrasSocialesPaciente() {
        this.financiadoresPaciente = [];

        const esValido = (nombreFinanciador: any) => {
            const nomStr = String(nombreFinanciador || '');
            return nomStr && nomStr !== 'Sin obra social' && nomStr !== 'otras';
        };

        const agregarObraSocial = (source: any) => {
            if (!source) {
                return;
            }
            const nom = source.nombre || source.financiador || '';
            if (!esValido(nom)) {
                return;
            }
            const existente = this.financiadoresPaciente.find(os =>
                (os.nombre && (os.nombre === source.nombre || os.nombre === source.financiador)) ||
                (os.financiador && (os.financiador === source.nombre || os.financiador === source.financiador))
            );
            if (!existente) {
                this.financiadoresPaciente.push({
                    id: source.id || null,
                    tipoDocumento: source.tipoDocumento || '',
                    dni: source.dni || 0,
                    transmite: source.transmite || '',
                    nombre: nom,
                    codigoFinanciador: source.codigoFinanciador || 0,
                    financiador: source.financiador || source.nombre || null,
                    version: new Date(),
                    numeroAfiliado: source.numeroAfiliado || '',
                    codigoPuco: source.codigoPuco || null,
                    prepaga: source.prepaga || false,
                    origen: source.origen || 'ANDES'
                });
            } else if (!existente.numeroAfiliado && source.numeroAfiliado) {
                existente.numeroAfiliado = source.numeroAfiliado;
            }
        };

        const primeraReceta = (this.seleccionRecetas || []).find(r => r !== null);
        agregarObraSocial(primeraReceta?.paciente?.obraSocial);

        const financiadoresMPI = this.paciente?.financiador || [];
        if (Array.isArray(financiadoresMPI)) {
            financiadoresMPI.forEach(agregarObraSocial);
        }
        agregarObraSocial(this.paciente?.obraSocial);

        this.showSelector = true;

        if (this.financiadoresPaciente.length > 0) {
            const inicial = this.financiadoresPaciente[0];
            this.financiadorSeleccionado = inicial.nombre || inicial.financiador;
            this.numeroAfiliado = (inicial.numeroAfiliado as string) || '';
            this.obraSocialSeleccionada = {
                id: inicial.id || null,
                nombre: inicial.nombre,
                financiador: inicial.financiador,
                codigoPuco: inicial.codigoPuco,
                numeroAfiliado: this.numeroAfiliado,
                prepaga: inicial.prepaga || false,
                origen: inicial.origen || 'ANDES'
            };
        } else {
            this.financiadorSeleccionado = 'Sin obra social';
            this.numeroAfiliado = '';
            this.obraSocialSeleccionada = null;
        }

        this.datosFinanciadores = [
            ...this.financiadoresPaciente.map((os: IObraSocial) => ({
                id: os.nombre || os.financiador,
                label: os.nombre || os.financiador
            })),
            { id: 'otras', label: 'Otras' },
            { id: 'Sin obra social', label: 'Sin obra social' }
        ];

        this.cargarOpcionesFinanciadores();
    }

    private cargarOpcionesFinanciadores() {
        this.obraSocialService.getListado({}).subscribe((financiadores: any[]) => {
            const financiadoresExistentes = this.financiadoresPaciente.map(f => f.nombre);
            this.opcionesFinanciadores = financiadores.filter(
                financiador => !financiadoresExistentes.includes(financiador.nombre)
            );
        });
    }

    public seleccionarFinanciador(event) {
        this.showListado = false;
        this.otroFinanciadorSeleccionado = null;

        if (event.value === 'otras') {
            this.showListado = true;
            this.numeroAfiliado = '';
            this.obraSocialSeleccionada = null;
        } else if (event.value === 'Sin obra social') {
            this.numeroAfiliado = '';
            this.obraSocialSeleccionada = null;
        } else {
            const nombre = event.value;
            const osElegida = this.financiadoresPaciente.find(
                os => os.nombre === nombre || os.financiador === nombre
            );
            if (osElegida) {
                this.numeroAfiliado = (osElegida.numeroAfiliado as string) || '';
                this.obraSocialSeleccionada = {
                    id: osElegida.id || null,
                    nombre: osElegida.nombre,
                    financiador: osElegida.financiador,
                    codigoPuco: osElegida.codigoPuco,
                    numeroAfiliado: this.numeroAfiliado,
                    prepaga: osElegida.prepaga || false,
                    origen: osElegida.origen || 'ANDES'
                };
            }
        }
    }

    public seleccionarOtroFinanciador(event) {
        if (event.value) {
            const { prepaga, nombre, financiador, codigoPuco } = event.value;
            this.numeroAfiliado = '';
            this.obraSocialSeleccionada = {
                id: null,
                nombre,
                financiador: financiador || nombre,
                codigoPuco,
                numeroAfiliado: '',
                prepaga: prepaga || false,
                origen: 'ANDES'
            };

            const yaExiste = this.financiadoresPaciente.some(os =>
                (os.nombre && (os.nombre === nombre || os.nombre === financiador)) ||
                (os.financiador && (os.financiador === nombre || os.financiador === financiador))
            );
            if (!yaExiste) {
                this.financiadoresPaciente = [
                    ...this.financiadoresPaciente,
                    {
                        id: null,
                        tipoDocumento: '',
                        dni: 0,
                        transmite: '',
                        nombre,
                        codigoFinanciador: 0,
                        financiador: financiador || nombre,
                        version: new Date(),
                        numeroAfiliado: '',
                        codigoPuco,
                        prepaga: prepaga || false,
                        origen: 'ANDES'
                    }
                ];
            }
            this.financiadorSeleccionado = nombre || financiador;
            this.datosFinanciadores = [
                ...this.financiadoresPaciente.map((os: IObraSocial) => ({
                    id: os.nombre || os.financiador,
                    label: os.nombre || os.financiador
                })),
                { id: 'otras', label: 'Otras' },
                { id: 'Sin obra social', label: 'Sin obra social' }
            ];
            this.showListado = false;
            this.otroFinanciadorSeleccionado = null;
        }
    }

    public actualizarNumeroAfiliado() {
        const numVal = String(this.numeroAfiliado || '');
        if (this.obraSocialSeleccionada) {
            this.obraSocialSeleccionada.numeroAfiliado = numVal;
            const osActual = this.financiadoresPaciente.find(os =>
                os.nombre === this.obraSocialSeleccionada.nombre ||
                os.financiador === this.obraSocialSeleccionada.financiador
            );
            if (osActual) {
                osActual.numeroAfiliado = numVal;
            }
        }
    }

    public renovarMedicacion() {
        const organizacion = { id: this.auth.organizacion.id, nombre: this.auth.organizacion.nombre };
        const recetasValidas = (this.seleccionRecetas || []).filter(receta => receta !== null);
        const medicamentosIds = recetasValidas
            .filter(receta => !(receta.insumo || receta.esInsumo))
            .map(receta => receta.id);
        const insumosIds = recetasValidas
            .filter(receta => !!(receta.insumo || receta.esInsumo))
            .map(receta => receta.id);

        const obraSocialEnviar = this.financiadorSeleccionado === 'Sin obra social' ? null : this.obraSocialSeleccionada;

        const requests = [];
        if (medicamentosIds.length > 0) {
            requests.push(this.recetasService.renovar(medicamentosIds, this.profesional, organizacion, false, obraSocialEnviar));
        }
        if (insumosIds.length > 0) {
            requests.push(this.recetasService.renovar(insumosIds, this.profesional, organizacion, true, obraSocialEnviar));
        }

        if (!requests.length) {
            return;
        }

        forkJoin(requests).subscribe({
            next: () => {
                this.reseted.emit();
                this.cerrar.emit();
                this.plex.toast('success', 'Medicaciones renovadas correctamente');
            },
            error: () => {
                this.plex.toast('danger', 'Error al renovar las medicaciones');
            }
        });
    }
}
