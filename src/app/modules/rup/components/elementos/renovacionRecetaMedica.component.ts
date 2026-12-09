import { Component, OnInit, ViewChild } from '@angular/core';
import { RUPComponent } from '../core/rup.component';
import { RupElement } from '.';
import { Observable } from 'rxjs';
import { NgForm } from '@angular/forms';
import moment from 'moment';
import { IObraSocial } from '../../../../interfaces/IObraSocial';
@Component({
    selector: 'rup-renovacionRecetaMedica',
    templateUrl: 'renovacionRecetaMedica.html',
    styleUrls: ['recetaMedica.scss']
})


@RupElement('RenovacionRecetaMedicaComponent')
export class RenovacionRecetaMedicaComponent extends RUPComponent implements OnInit {

    @ViewChild('formMedicamento') formMedicamento: NgForm;
    intervalos$: Observable<any>;


    public readonly sinRecetasId = '__SIN_RECETAS__';
    public recetasFiltradas = [];
    public medicamentoCargados;
    public medicamentoSeleccionado: any = {
        conceptId: null,
        fsn: null,
        semanticTag: null,
        term: null
    };

    public medicamentoEliminado: any = {
        id: null,
        nombre: null
    };

    // Propiedades para manejo de obras sociales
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
        if (!this.registro.valor) {
            this.registro.valor = {};
        }
        if (!this.registro.valor.medicamentos) {
            this.registro.valor.medicamentos = [];
        }
        this.registro.valor.esRenovacion = true;
        this.medicamentoCargados = [{ id: this.sinRecetasId, nombre: 'Sin recetas disponibles para renovar' }];
        this.intervalos$ = this.constantesService.search({ source: 'plan-indicaciones:frecuencia' });
        this.cargarObrasSocialesPaciente();
        this.buscarHistorialReceta();
    }

    getMedicamentos() {
        return this.medicamentoCargados; // Genera una nueva referencia del array
    }

    getNombreMedicamento(receta: any): string {
        const med = receta?.medicamento;
        if (!med) {
            return '';
        }
        if (med.esMagistralManual) {
            return med.formulacionMagistral || med.magistral?.nombre || '';
        }
        if (med.esMagistral) {
            return med.magistral?.nombre || '';
        }
        return med.concepto?.term || med.generico?.term || med.nombre || '';
    }

    private getKeyMedicamento(receta: any): string {
        const med = receta?.medicamento;
        if (med?.esMagistral) {
            return `magistral:${med.formulacionMagistral || med.magistral?.nombre || med.nombre}`;
        }
        return med?.concepto?.conceptId || med?.generico?.conceptId || this.getNombreMedicamento(receta);
    }

    buscarHistorialReceta() {
        this.recetasService.getRecetas({ pacienteId: this.paciente.id }).subscribe((recetas: any[] = []) => {
            // Agrupamos todas las recetas por medicamento primero (igual que HUDS)
            const gruposPorMedicamento = new Map<string, any[]>();
            for (const receta of recetas) {
                const key = this.getKeyMedicamento(receta);
                if (!key) {
                    continue;
                }
                if (!gruposPorMedicamento.has(key)) {
                    gruposPorMedicamento.set(key, []);
                }
                gruposPorMedicamento.get(key).push(receta);
            }

            // Tomamos la receta principal de cada medicamento (prioriza vigente) y luego validamos si es renovable
            this.recetasFiltradas = [];
            for (const grupo of gruposPorMedicamento.values()) {
                const recetaPrincipal = this.recetasService.getRecetaPrincipal(grupo);
                if (recetaPrincipal && this.recetasService.esRecetaRenovable(recetaPrincipal, recetas, true)) {
                    this.recetasFiltradas.push(recetaPrincipal);
                }
            }

            const opciones = this.recetasFiltradas.map(receta => {
                const nombre = this.getNombreMedicamento(receta);
                const fecha = receta.fechaRegistro ? moment(receta.fechaRegistro).format('DD/MM/YYYY') : '';
                const prolongado = receta.medicamento?.tratamientoProlongado ? ' - Prolongado' : '';
                return {
                    id: receta.id || receta._id,
                    nombre: `${nombre}${fecha ? ` (${fecha})` : ''}${prolongado}`
                };
            });
            this.medicamentoCargados = opciones.length > 0
                ? opciones
                : [{ id: this.sinRecetasId, nombre: 'Sin recetas disponibles para renovar' }];
        });
    }

    cargarObrasSocialesPaciente() {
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

        agregarObraSocial(this.registro?.valor?.obraSocial);
        agregarObraSocial(this.prestacion?.paciente?.obraSocial);

        const financiadoresMPI = this.paciente?.financiador || (this.prestacion?.paciente as any)?.financiador || [];
        if (Array.isArray(financiadoresMPI)) {
            financiadoresMPI.forEach(agregarObraSocial);
        }
        agregarObraSocial((this.paciente as any)?.obraSocial);

        this.showSelector = true;

        const osGuardadaEsNula = this.registro?.valor && Object.prototype.hasOwnProperty.call(this.registro.valor, 'obraSocial') && this.registro.valor.obraSocial === null;
        if (this.financiadoresPaciente.length > 0 && !osGuardadaEsNula) {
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

        this.sincronizarObraSocial();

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

    private sincronizarObraSocial() {
        const valorOS = this.financiadorSeleccionado === 'Sin obra social' ? null : (this.obraSocialSeleccionada ? { ...this.obraSocialSeleccionada } : null);
        this.registro.valor.obraSocial = valorOS;
        if (Array.isArray(this.registro.valor.medicamentos)) {
            this.registro.valor.medicamentos.forEach(med => {
                med.obraSocial = valorOS ? { ...valorOS } : null;
            });
        }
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
        this.sincronizarObraSocial();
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
            this.sincronizarObraSocial();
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
            this.sincronizarObraSocial();
        }
    }

    agregarMedicamento() {
        const recetaSeleccionada = this.recetasFiltradas.find(receta =>
            (receta.id || receta._id) === this.medicamentoSeleccionado?.id
        );

        if (recetaSeleccionada) {
            const obraSocialActual = this.financiadorSeleccionado === 'Sin obra social'
                ? null
                : (this.obraSocialSeleccionada ? { ...this.obraSocialSeleccionada } : (recetaSeleccionada.paciente?.obraSocial || null));
            const medSeleccionado = {
                ...recetaSeleccionada.medicamento,
                generico: recetaSeleccionada.medicamento?.concepto || recetaSeleccionada.medicamento?.generico,
                diagnostico: recetaSeleccionada.diagnostico,
                obraSocial: obraSocialActual,
                idRecetaARenovar: recetaSeleccionada.id || recetaSeleccionada._id,
                esRenovacion: true
            };
            this.medicamentoEliminado = recetaSeleccionada;
            this.registro.valor.medicamentos.push(medSeleccionado);

            this.medicamentoSeleccionado = {
                id: null,
                nombre: null
            };
            this.plex.toast('success', 'Medicamento agregado exitosamente');
        }
    }

    onSelectMedicamento(event) {
        if (event?.value?.id === this.sinRecetasId) {
            setTimeout(() => {
                this.medicamentoSeleccionado = null;
            });
        }
    }

    deshabilitarAgregar() {
        const medicamentoExistente = this.registro.valor.medicamentos.findIndex(med =>
            (med.idRecetaARenovar || med.generico?.conceptId) === this.medicamentoSeleccionado?.id
        );
        return (
            this.medicamentoCargados?.length < 1 ||
            !this.medicamentoSeleccionado?.id ||
            this.medicamentoSeleccionado.id === this.sinRecetasId ||
            medicamentoExistente !== -1
        );
    }

    borrarMedicamento(medicamento) {
        this.plex.confirm('¿Está seguro que desea eliminar el medicamento de la receta?').then((resultado) => {
            if (resultado) {
                const index = this.registro.valor.medicamentos.indexOf(medicamento);

                if (index !== -1) {
                    this.registro.valor.medicamentos.splice(index, 1);

                    this.medicamentoSeleccionado = {
                        id: null,
                        nombre: null
                    };
                    this.plex.toast('success', 'Medicamento eliminado exitosamente');
                }
            }
        });
    }

}
