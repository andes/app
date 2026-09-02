import { Component, Input, OnInit, OnChanges } from '@angular/core';
import { IPaciente } from '../../../core/mpi/interfaces/IPaciente';
import { IObraSocial } from '../../../interfaces/IObraSocial';
import { ObraSocialCacheService } from '../../../services/obraSocialCache.service';
import { Observable } from 'rxjs';
import { PacienteService } from '../../../core/mpi/services/paciente.service';
import { Auth } from '@andes/auth';
import { Router } from '@angular/router';
import { ModalMotivoAccesoHudsService } from '../../rup/components/huds/modal-motivo-acceso-huds.service';
import { PacienteCacheService } from '../../../core/mpi/services/pacienteCache.service';

@Component({
    selector: 'paciente-detalle',
    templateUrl: 'paciente-detalle.html',
    styleUrls: ['paciente-detalle.scss']
})
export class PacienteDetalleComponent implements OnInit, OnChanges {
    @Input() orientacion: 'vertical' | 'horizontal' = 'vertical';
    @Input() size: 'xs' | 'md' | 'lg' = 'lg';
    @Input() datos = [];
    @Input() paciente: IPaciente;
    @Input() fields: string[] = ['sexo', 'fechaNacimiento', 'edad', 'cuil', 'financiador', 'numeroAfiliado', 'telefono', 'direccion', 'lugarNacimiento'];
    @Input() verMas = true;
    @Input() reload = false;
    @Input() showRelaciones = false;
    @Input() showDocumentos = false;
    @Input() accesoHuds = false;
    @Input() puedeEditar = false;
    @Input() returnOrigen: string;

    obraSocial: IObraSocial;
    token$: Observable<string>;
    hudsPermiso;
    documentacionPermiso;

    get justificado() {
        return this.orientacion === 'vertical' ? 'center' : 'start';
    }

    get camposVisibles() {
        if (this.verMas) {
            return this.fields;
        }
        return this.fields.filter((f) => f === 'edad' || f === 'fechaNacimiento');
    }

    get showSexo() {
        return this.camposVisibles.findIndex(i => i === 'sexo') >= 0;
    }

    get showFechaNacimiento() {
        return this.camposVisibles.findIndex(i => i === 'fechaNacimiento') >= 0;
    }

    get showEdad() {
        return this.camposVisibles.findIndex(i => i === 'edad') >= 0;
    }

    get showCuil() {
        return this.camposVisibles.findIndex(i => i === 'cuil') >= 0;
    }

    get showFinanciador() {
        return this.camposVisibles.findIndex(i => i === 'financiador') >= 0;
    }

    get showNumeroAfiliado() {
        return this.camposVisibles.findIndex(i => i === 'numeroAfiliado') >= 0;
    }

    get notasDestacadas() {
        return this.paciente?.notas?.filter(n => n.destacada) || [];
    }

    get showDireccion() {
        return this.camposVisibles.findIndex(i => i === 'direccion') >= 0;
    }

    get showTelefono() {
        return this.camposVisibles.findIndex(i => i === 'telefono') >= 0;
    }

    get estadoBadgeType() {
        return this.paciente?.estado === 'validado' ? 'success' : 'warning';
    }

    get showLugarNacimiento() {
        return this.camposVisibles.findIndex(i => i === 'lugarNacimiento') >= 0;
    }

    get direccion() {
        if (this.paciente.direccion && this.paciente.direccion.length > 0) {
            const dir = this.paciente.direccion[0];
            const dirLegal = this.paciente.direccion[1];
            let texto = '';
            if (dir.valor) {
                texto = this.paciente.direccion[0].valor as string;
            }
            if (dirLegal && dirLegal.valor) {
                texto += '\n' + '(Legal: ' + dirLegal.valor + ')';
            }
            if (dir.ubicacion.localidad) {
                if (texto.length > 0) {
                    texto += ', ';
                }
                texto = texto + dir.ubicacion.localidad.nombre;
            } else if (dir.ubicacion.provincia) {
                if (texto.length > 0) {
                    texto += ', ';
                }
                texto = texto + dir.ubicacion.provincia.nombre;
            }
            return texto;
        }
        return 'Sin dirección';
    }

    get lugarNacimiento() {
        if (this.paciente.lugarNacimiento) {
            let texto = '';
            if (this.paciente.lugarNacimiento.localidad) {
                texto = texto + this.paciente.lugarNacimiento.localidad.nombre;
            }
            if (this.paciente.lugarNacimiento.lugar) {
                if (texto.length > 0) {
                    texto += ', ';
                }
                texto = texto + this.paciente.lugarNacimiento.lugar;
            }
            if (this.paciente.lugarNacimiento.provincia) {
                if (texto.length > 0) {
                    texto += ', ';
                }
                texto = texto + this.paciente.lugarNacimiento.provincia.nombre;
            }
            if (this.paciente.lugarNacimiento.pais) {
                if (texto.length > 0) {
                    texto += ', ';
                }
                texto = texto + this.paciente.lugarNacimiento.pais.nombre;
            }
            return texto;
        }
        return 'Desconocido';
    }

    get contacto() {
        if (this.paciente.contacto && this.paciente.contacto.length > 0) {
            const index = this.paciente.contacto.findIndex(c => c.tipo === 'celular' || c.tipo === 'fijo');
            const contacto = (index >= 0) ? this.paciente.contacto[index] : this.paciente.contacto[0];
            return contacto.valor ? contacto.valor : 'Sin contacto';
        }
        return 'Sin contacto';
    }

    get numeroAfiliado() {
        return this.obraSocial && this.obraSocial.numeroAfiliado;
    }

    get financiadorLabel() {
        if (this.obraSocial && this.obraSocial.financiador === 'SUMAR') {
            return 'Financiador';
        }
        return 'Obra Social';
    }

    public relaciones: any[];
    private _cargado = false;

    private doRelaciones() {
        if (this.paciente?.relaciones?.length) {
            this.relaciones = this.paciente.relaciones.map(rel => {
                const referencia = rel.referencia;
                const isPopulated = referencia?.id || referencia?._id;
                return {
                    id: isPopulated ? (referencia.id || referencia._id) : referencia,
                    apellido: isPopulated ? referencia.apellido : (rel as any).apellido,
                    nombre: isPopulated ? referencia.nombre : (rel as any).nombre,
                    documento: isPopulated ? referencia.documento : (rel as any).documento,
                    numeroIdentificacion: isPopulated ? referencia.numeroIdentificacion : (rel as any).numeroIdentificacion,
                    parentesco: (rel.relacion) ? rel.relacion.nombre : 'Relación S/D',
                    fotoId: isPopulated ? referencia.fotoId : (rel as any).fotoId
                };
            });
        } else {
            this.relaciones = [];
        }
    }

    constructor(
        private obraSocialCacheService: ObraSocialCacheService,
        private pacienteService: PacienteService,
        private auth: Auth,
        private motivoAccesoService: ModalMotivoAccesoHudsService,
        private router: Router,
        private pacienteCache: PacienteCacheService
    ) { }

    ngOnInit() {

        this.hudsPermiso = this.auth.check('huds:visualizacionHuds');
        this.documentacionPermiso = this.auth.check('mpi:paciente:documentacion');
    }


    ngOnChanges(changes) {
        const cambioPaciente = changes?.paciente &&
            changes.paciente.previousValue &&
            changes.paciente.currentValue?.id !== changes.paciente.previousValue?.id;

        if (cambioPaciente) {
            this._cargado = false;
        }

        // Se recarga solo cuando el paciente cambia (o es la primera carga), no al alternar verMas/fields
        if (this.paciente?.id && !this._cargado) {
            this.pacienteService.getById(this.paciente.id).subscribe(result => {
                this.paciente = result;
                this._cargado = true;
                this.loadObraSocial();
                this.doRelaciones();
            });
        } else {
            this.loadObraSocial();
            this.doRelaciones();
        }
    }

    /**
     * Retorna true/false si se deben visualizar datos del familiar/tutor
     * caso de bebés que aún no poseen dni (pacientes menores a 5 años)
     */
    public showDatosTutor() {
        //  si es un paciente sin documento menor a 5 años mostramos documento de
        // un familiar/tutor(si existe relación)
        const edad = 5;
        const paciente = this.paciente;
        return !paciente.documento && !paciente.numeroIdentificacion && paciente.edad < edad &&
            this.relaciones?.length && this.relaciones[0];
    }


    // TODO: Eliminar este metodo y utilizar el financiador que viene en el paciente (una vez que se agregue en el multimatch)

    loadObraSocial() {


        if (!this.paciente || !this.paciente.documento) {
            this.obraSocialCacheService.setFinanciadorPacienteCache(null);
            this.obraSocial = null;
            return;
        }

        if (this.paciente.financiador && this.paciente.financiador.length > 0 && this.paciente.financiador[0] && this.paciente.financiador[0].nombre) {
            this.obraSocial = this.paciente.financiador[0] as any;
            this.obraSocialCacheService.setFinanciadorPacienteCache(this.obraSocial);
            return;
        } else {
            this.obraSocial = null;
            this.obraSocialCacheService.setFinanciadorPacienteCache(null);
            return;
        }
    }

    showMotivoAcceso() {
        this.motivoAccesoService.showMotivos(this.paciente).subscribe(motivo => {
            if (motivo) {
                this.router.navigate(['/huds/paciente/', this.paciente.id], { queryParams: { origen: 'mpi' } });
            }
        });
    }

    editar() {
        if (this.puedeEditar && this.auth.check('mpi:paciente')) {
            this.pacienteCache.setPaciente(this.paciente);
            const origen = this.returnOrigen || 'huds';
            if ((this.paciente.numeroIdentificacion || this.paciente.tipoIdentificacion) && !this.paciente.documento) {
                this.router.navigate(['apps/mpi/paciente/extranjero', origen]);
            } else {
                this.router.navigate(['apps/mpi/paciente/con-dni', origen]);
            }
        }
    }

}
