import { Unsubscribe } from '@andes/shared';
import { Component, OnChanges, OnInit, ViewChild, SimpleChanges } from '@angular/core';
import { NgForm } from '@angular/forms';
import { RupElement } from '.';
import { IObraSocial } from '../../../../interfaces/IObraSocial';
import { RUPComponent } from '../core/rup.component';
@Component({
    selector: 'rup-prescripcion-insumo',
    templateUrl: 'prescripcionInsumo.html',
    styleUrls: ['recetaMedica.scss']
})

@RupElement('PrescripcionInsumoComponent')

export class PrescripcionInsumoComponent extends RUPComponent implements OnInit, OnChanges {
    @ViewChild('formInsumo') formInsumo: NgForm;

    public insumo: any = {
        diagnostico: null,
        generico: null,
        cantidad: null,
        tratamientoProlongado: false,
        tiempoTratamiento: null,
        notaFarmacia: null
    };
    public collapse = false;
    public unidades = [];
    public genericos = [];
    public registros = [];
    public loading = false;
    public verificandoDuplicado = false;
    public diagnosticos = [];
    public recetasConFiltros = [];
    private eclInsumos;
    public mostrarEspecificacion = false;
    public tiemposTratamiento = [
        { id: '3', nombre: '3 meses' },
        { id: '6', nombre: '6 meses' }
    ];

    public financiadoresPaciente: Partial<IObraSocial>[] = [];
    public datosFinanciadores: Array<{ id: string; label: string }> = [];
    public financiadorSeleccionado: string;
    public otroFinanciadorSeleccionado: any;
    public showSelector = false;
    public showListado = false;
    public opcionesFinanciadores: any[] = [];
    public numeroAfiliado = '';
    public patronNumerico = '^[0-9]*$';
    private timeout: any;


    ngOnInit() {
        if (!this.registro.valor) {
            this.registro.valor = {};
        }
        if (!this.registro.valor.insumos) {
            this.registro.valor.insumos = [];
        } else {
            // Normalizamos insumos ya cargados: "Sin obra social" se guarda como null
            this.registro.valor.insumos.forEach((insumo: any) => {
                if (insumo.obraSocial?.nombre === 'Sin obra social') {
                    insumo.obraSocial = null;
                }
            });
        }
        const conceptosPrescripcion = ['16076005', '33633005', '313047003', '1217195001', '1217196000'];
        this.registros = this.prestacion.ejecucion.registros
            .filter(reg => reg.id !== this.registro.id && !conceptosPrescripcion.includes(reg.concepto.conceptId))
            .map(reg => reg.concepto);
        this.buscarDiagnosticosConTrastornos();

        this.ejecucionService?.hasActualizacion().subscribe(async () => {
            this.loadRegistros();
        });

        this.eclqueriesServicies.search({ key: '^receta' }).subscribe(query => {
            this.eclInsumos = query.filter(q => q.key === 'receta:dispositivos');
        });

        if (this.paciente) {
            this.cargarObrasSocialesPaciente();
        }
    }

    ngOnChanges(changes: SimpleChanges) {
        // En el primer cambio el paciente ya se procesa desde ngOnInit.
        // Si llega más tarde (o cambia), recargamos los financiadores.
        if (changes.paciente && changes.paciente.currentValue && !changes.paciente.firstChange) {
            this.cargarObrasSocialesPaciente();
        }
    }

    @Unsubscribe()
    loadInsumo(event) {
        const input = event.query;

        if (input && input.length > 2) {
            const query = {
                'nombre': '^' + input,
                'tipo': this.params.type || ''
            };

            return this.insumosService.getInsumos(query).subscribe(
                event.callback);

        } else {
            event.callback([]);
        }
    }

    requiereEspecificacion() {
        if (this.insumo?.generico?.requiereEspecificacion) {
            this.mostrarEspecificacion = true;
        } else {
            this.mostrarEspecificacion = false;
        }

    }

    loadRegistros() {
        const conceptosPrescripcion = ['16076005', '33633005', '313047003', '1217195001', '1217196000'];
        this.registros = [
            ...this.prestacion.ejecucion.registros
                .filter(reg => reg.id !== this.registro.id && !conceptosPrescripcion.includes(reg.concepto.conceptId) && (reg.concepto.semanticTag === 'procedimiento'
                    || reg.concepto.semanticTag === 'hallazgo' || reg.concepto.semanticTag === 'trastorno'))
                .map(reg => reg.concepto),
            ...this.recetasConFiltros
        ];
    }

    buscarDiagnosticosConTrastornos() {
        this.recetaService.buscarDiagnosticosConTrastornos(this.paciente).subscribe(diagnosticos => {
            this.recetasConFiltros = diagnosticos;
        });
    }

    preAgregarInsumo(form) {
        if (form.formValid && !this.verificandoDuplicado) {
            this.verificandoDuplicado = true;
            this.checkDuplicado();
        }
    }

    checkDuplicado() {
        const estadoDispensa = ['sin-dispensa', 'dispensa-parcial'].toString();
        const options = { pacienteId: this.paciente.id, estadoDispensa };
        const insumoAgregando = JSON.parse(JSON.stringify(this.insumo));

        this.recetasService.getRecetasInsumos(options).subscribe((data) => {
            this.verificandoDuplicado = false;

            const duplicado = data.find(receta =>
                insumoAgregando.generico.nombre === receta.insumo?.nombre &&
                (receta.estadoActual.tipo === 'vigente' || receta.estadoActual.tipo === 'pendiente') &&
                (receta.estadoDispensaActual.tipo === 'sin-dispensa' || receta.estadoDispensaActual.tipo === 'dispensa-parcial')
            );

            const cargadoActual = this.registro.valor.insumos.find(insumoCargado =>
                insumoAgregando.generico.nombre === insumoCargado.generico.nombre
            );

            if (!duplicado && !cargadoActual) {
                return this.agregarInsumo();
            } else {
                if (duplicado) {
                    const fechaRegistro = new Date(duplicado.fechaRegistro).toLocaleString();
                    this.plex.info('danger', `El insumo "<b>${duplicado.insumo.nombre}</b>" se encuentra vigente en otra receta.<br><small>Fecha de registro: ${fechaRegistro}</small>`);
                } else {
                    this.plex.info('danger', `El insumo "<b>${insumoAgregando.generico.nombre}</b>" se encuentra cargado en la receta actual.`);
                }
            }
        }, () => {
            this.verificandoDuplicado = false;
        });
    }

    agregarInsumo() {
        // Cada insumo guarda una copia de la obra social seleccionada en ese momento.
        // Así se pueden cargar insumos con distintas obras sociales en una misma receta.
        if (this.prestacion?.paciente?.obraSocial && this.prestacion.paciente.obraSocial.nombre !== 'Sin obra social') {
            this.prestacion.paciente.obraSocial.numeroAfiliado = this.numeroAfiliado || '';
            this.insumo.obraSocial = JSON.parse(JSON.stringify(this.prestacion.paciente.obraSocial));
        } else {
            this.insumo.obraSocial = null;
            if (this.prestacion?.paciente) {
                this.prestacion.paciente.obraSocial = null;
            }
        }

        this.registro.valor.insumos.push(this.insumo);
        this.unidades = [];

        const numeroAfiliadoTemporal = this.numeroAfiliado;
        const financiadorSeleccionadoTemporal = this.financiadorSeleccionado;
        const otroFinanciadorSeleccionadoTemporal = this.otroFinanciadorSeleccionado;
        const showListadoTemporal = this.showListado;
        const obraSocialTemporal = (this.prestacion?.paciente?.obraSocial && this.prestacion.paciente.obraSocial.nombre !== 'Sin obra social')
            ? JSON.parse(JSON.stringify(this.prestacion.paciente.obraSocial))
            : null;

        this.insumo = {
            diagnostico: null,
            generico: null,
            cantidad: null,
            tratamientoProlongado: false,
            tiempoTratamiento: null,
            obraSocial: null,
            notaFarmacia: null
        };
        this.formInsumo.reset();
        this.formInsumo.form.markAsPristine();
        this.formInsumo.form.markAsUntouched();

        // El reset del formulario también limpia los ngModel de obra social.
        // Restauramos la selección para poder seguir cargando insumos.
        setTimeout(() => {
            this.numeroAfiliado = numeroAfiliadoTemporal;
            this.financiadorSeleccionado = financiadorSeleccionadoTemporal;
            this.otroFinanciadorSeleccionado = otroFinanciadorSeleccionadoTemporal;
            this.showListado = showListadoTemporal;
            if (this.prestacion?.paciente) {
                this.prestacion.paciente.obraSocial = obraSocialTemporal;
            }
        });
    }

    colapsar() {
        this.collapse = !this.collapse;
    }

    borrar(insumo) {
        this.plex.confirm('¿Está seguro que desea eliminar este insumo de la receta?').then((resultado) => {
            if (resultado) {
                const index = this.registro.valor.insumos.indexOf(insumo);
                this.registro.valor.insumos.splice(index, 1);
            }
        });
    }

    public onValidate() {
        if (this.prestacion?.paciente) {
            const obraSocial = this.prestacion.paciente.obraSocial;
            if (obraSocial && obraSocial.nombre !== 'Sin obra social') {
                obraSocial.numeroAfiliado = this.numeroAfiliado || '';
            } else {
                this.prestacion.paciente.obraSocial = null;
            }
        }
        return this.registro.valor.insumos && this.registro.valor.insumos.length > 0;
    }

    cargarObrasSocialesPaciente() {
        this.financiadoresPaciente = [];

        const esValido = (nombreFinanciador: any) => {
            const nomStr = String(nombreFinanciador || '');
            return !!nomStr && nomStr !== 'Sin obra social' && nomStr !== 'otras';
        };

        // 1. Si la prestación ya tiene obraSocial asignada (y no es 'Sin obra social' / 'otras')
        if (this.prestacion?.paciente?.obraSocial) {
            const os = this.prestacion.paciente.obraSocial;
            const nom = os.nombre || os.financiador || '';
            if (esValido(nom)) {
                this.financiadoresPaciente.push({
                    nombre: nom,
                    codigoFinanciador: os.codigoFinanciador || 0,
                    version: new Date(),
                    numeroAfiliado: os.numeroAfiliado || '',
                    financiador: os.financiador || os.nombre || null,
                    codigoPuco: os.codigoPuco || null,
                    id: os.id || null,
                    transmite: os.transmite || '',
                    prepaga: os.prepaga || false,
                    origen: os.origen || 'ANDES'
                });
            }
        }

        // 2. Si el paciente (MPI) o prestacion.paciente tiene el arreglo de financiadores
        const financiadoresMPI = this.paciente?.financiador || (this.prestacion?.paciente as any)?.financiador || [];
        if (Array.isArray(financiadoresMPI)) {
            financiadoresMPI.forEach((f: any) => {
                const nom = f.nombre || f.financiador || '';
                if (esValido(nom)) {
                    const yaExiste = this.financiadoresPaciente.some(os =>
                        (os.nombre && (os.nombre === f.nombre || os.nombre === f.financiador)) ||
                        (os.financiador && (os.financiador === f.nombre || os.financiador === f.financiador))
                    );
                    if (!yaExiste) {
                        this.financiadoresPaciente.push({
                            nombre: nom,
                            codigoFinanciador: f.codigoFinanciador || 0,
                            version: new Date(),
                            numeroAfiliado: f.numeroAfiliado || '',
                            financiador: f.financiador || f.nombre || null,
                            codigoPuco: f.codigoPuco || null,
                            id: f.id || null,
                            transmite: f.transmite || '',
                            prepaga: f.prepaga || false,
                            origen: f.origen || 'ANDES'
                        });
                    }
                }
            });
        }

        // 3. Si el paciente en MPI tiene propiedad obraSocial directa
        if ((this.paciente as any)?.obraSocial) {
            const os = (this.paciente as any).obraSocial;
            const nom = os.nombre || os.financiador || '';
            if (esValido(nom)) {
                const yaExiste = this.financiadoresPaciente.some(f =>
                    (f.nombre && (f.nombre === os.nombre || f.nombre === os.financiador))
                );
                if (!yaExiste) {
                    this.financiadoresPaciente.push({
                        nombre: nom,
                        codigoFinanciador: os.codigoFinanciador || 0,
                        version: new Date(),
                        numeroAfiliado: os.numeroAfiliado || '',
                        financiador: os.financiador || os.nombre || null,
                        codigoPuco: os.codigoPuco || null,
                        id: os.id || null,
                        transmite: os.transmite || '',
                        prepaga: os.prepaga || false,
                        origen: os.origen || 'ANDES'
                    });
                }
            }
        }

        if (this.prestacion?.paciente) {
            this.showSelector = true;

            const obraSocialActual = this.prestacion.paciente.obraSocial;

            if (this.financiadoresPaciente.length > 0 && (!obraSocialActual || (obraSocialActual.nombre !== 'Sin obra social' && obraSocialActual.nombre !== 'otras'))) {
                // Si la prestación no tenía obraSocial asignada previamente, asignamos la primera encontrada a la prestación
                if (!this.prestacion.paciente.obraSocial) {
                    const primerFinanciador = this.financiadoresPaciente[0];
                    this.prestacion.paciente.obraSocial = <IObraSocial>{
                        id: primerFinanciador.id || null,
                        nombre: primerFinanciador.nombre,
                        financiador: primerFinanciador.financiador,
                        codigoPuco: primerFinanciador.codigoPuco,
                        numeroAfiliado: primerFinanciador.numeroAfiliado || '',
                        prepaga: primerFinanciador.prepaga || false,
                        origen: primerFinanciador.origen || 'ANDES'
                    };
                }

                const { financiador, nombre, numeroAfiliado } = this.prestacion.paciente.obraSocial;
                this.financiadorSeleccionado = nombre || financiador;

                const numeroAfiliadoActual = this.numeroAfiliado;
                const numeroAfiliadoPrestacion = (numeroAfiliado as string) || '';
                this.numeroAfiliado = numeroAfiliadoActual || numeroAfiliadoPrestacion;
            } else {
                // Si el paciente no tiene financiadores válidos o ya tiene seleccionado 'Sin obra social'
                this.financiadorSeleccionado = 'Sin obra social';
                this.numeroAfiliado = '';
                this.prestacion.paciente.obraSocial = null;
            }

            this.datosFinanciadores = [
                ...this.financiadoresPaciente.map((os: IObraSocial) => ({
                    id: (os.nombre || os.financiador) as string,
                    label: (os.nombre || os.financiador) as string
                })),
                { id: 'otras', label: 'Otras' },
                { id: 'Sin obra social', label: 'Sin obra social' }
            ];
        } else {
            this.showSelector = false;
            this.financiadorSeleccionado = undefined;
        }
        this.cargarOpcionesFinanciadores();
    }

    @Unsubscribe()
    private cargarOpcionesFinanciadores() {
        return this.obraSocialService.getListado({}).subscribe((financiadores: any[]) => {
            const financiadoresExistentes = [
                ...this.financiadoresPaciente.map((f) => f.nombre)
            ];

            this.opcionesFinanciadores = financiadores.filter(
                (financiador) => !financiadoresExistentes.includes(financiador.nombre)
            );
        });
    }

    public seleccionarFinanciador(event) {
        this.showListado = false;
        this.otroFinanciadorSeleccionado = null;

        if (event.value === 'otras') {
            this.showListado = true;
            this.numeroAfiliado = '';
            if (this.prestacion?.paciente) {
                this.prestacion.paciente.obraSocial = null;
            }
        } else if (event.value === 'Sin obra social') {
            this.numeroAfiliado = '';
            if (this.prestacion?.paciente) {
                this.prestacion.paciente.obraSocial = null;
            }
        } else {
            const nombre = event.value;
            const obraSocialSeleccionada = this.financiadoresPaciente.find(
                os => os.nombre === nombre || os.financiador === nombre
            );

            if (obraSocialSeleccionada && this.prestacion?.paciente) {
                this.numeroAfiliado = (obraSocialSeleccionada.numeroAfiliado as string) || '';
                this.prestacion.paciente.obraSocial = <IObraSocial>{
                    id: obraSocialSeleccionada.id || null,
                    nombre: obraSocialSeleccionada.nombre,
                    financiador: obraSocialSeleccionada.financiador,
                    codigoPuco: obraSocialSeleccionada.codigoPuco,
                    numeroAfiliado: this.numeroAfiliado,
                    prepaga: obraSocialSeleccionada.prepaga || false,
                    origen: obraSocialSeleccionada.origen || 'ANDES'
                };
            }
        }
    }

    public seleccionarOtroFinanciador(event) {
        if (event.value && this.prestacion?.paciente) {
            const { prepaga, nombre, financiador, codigoPuco, id, codigoFinanciador, transmite } = event.value;

            const nuevaObraSocial: Partial<IObraSocial> = {
                id: id || null,
                nombre,
                numeroAfiliado: this.numeroAfiliado || '',
                financiador,
                codigoPuco,
                codigoFinanciador: codigoFinanciador || 0,
                transmite: transmite || '',
                prepaga: prepaga || false,
                origen: 'ANDES'
            };

            this.prestacion.paciente.obraSocial = <IObraSocial>{
                ...nuevaObraSocial
            };

            const yaExiste = this.financiadoresPaciente.find(os =>
                (os.nombre === nombre || os.financiador === financiador)
            );

            if (!yaExiste) {
                this.financiadoresPaciente.push(nuevaObraSocial);
            }

            this.financiadorSeleccionado = nombre || financiador;
            this.datosFinanciadores = [
                ...this.financiadoresPaciente.map((os: IObraSocial) => ({
                    id: (os.nombre || os.financiador) as string,
                    label: (os.nombre || os.financiador) as string
                })),
                { id: 'otras', label: 'Otras' },
                { id: 'Sin obra social', label: 'Sin obra social' }
            ];

            this.showListado = false;
        }
    }

    public actualizarNumeroAfiliado() {
        if (!this.prestacion?.paciente?.obraSocial) {
            return;
        }

        // Persistimos el número en el modelo compartido para que sobreviva a la
        // destrucción del componente (ej: al cambiar de pestaña en la ejecución).
        this.prestacion.paciente.obraSocial.numeroAfiliado = this.numeroAfiliado || '';

        if (!this.numeroAfiliado || this.numeroAfiliado.toString().trim() === '') {
            return;
        }

        clearTimeout(this.timeout);
        this.timeout = setTimeout(() => {
            if (this.prestacion?.paciente?.obraSocial && this.numeroAfiliado && this.numeroAfiliado.toString().trim() !== '') {
                const obraSocialActual = this.financiadoresPaciente.find(os =>
                    os.nombre === this.prestacion.paciente.obraSocial.nombre ||
                    os.financiador === this.prestacion.paciente.obraSocial.financiador
                );

                if (obraSocialActual) {
                    obraSocialActual.numeroAfiliado = this.numeroAfiliado;
                }
            }
        }, 500);
    }
}
