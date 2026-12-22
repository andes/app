import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';
import {
    etiquetaAmbitoDetalleTurno,
    etiquetaEstadoTurnoExcepcional,
    iconoAmbitoDetalleTurno,
    procedimientoDetalleTurno,
    rangoHorarioTurno,
} from '../detalle-turno.util';
import { ContenidoHoverMapa, FilaHoverMapa } from './hover-item-mapa.interface';

function nombrePacienteHover(paciente: ITurno['paciente'] | undefined | null): string {
    if (!paciente) {
        return '';
    }
    if (paciente.alias) {
        return `${paciente.apellido || ''}, ${paciente.alias}`.replace(/^,\s*/, '');
    }
    if (paciente.apellido && paciente.nombre) {
        return `${paciente.apellido}, ${paciente.nombre}`;
    }
    return paciente.apellido || paciente.nombre || '';
}

/** Misma lógica que `DocumentoPipe.transform` / `format` (TS puro, sin pipe). */
function subtituloDocumentoPaciente(paciente: ITurno['paciente'] | undefined | null): string {
    if (!paciente) {
        return '';
    }
    if (paciente.documento) {
        return formatNumeroDocumento(paciente.documento);
    }
    const numeroIdentificacion = (paciente as { numeroIdentificacion?: string }).numeroIdentificacion;
    if (numeroIdentificacion) {
        return numeroIdentificacion;
    }
    return 'Sin documento';
}

function formatNumeroDocumento(doc: string): string {
    const last = doc.length;
    const partes = doc.split('');
    partes.splice(last - 3, 0, '.');
    partes.splice(last - 6, 0, '.');
    return partes.join('');
}

export function contenidoHoverTurno(turno: ITurno, agenda: IAgenda): ContenidoHoverMapa {
    const filas: FilaHoverMapa[] = [];

    const rango = rangoHorarioTurno(turno, agenda);
    filas.push({
        etiqueta: 'Horario',
        valor: rango?.textoHorario ?? '',
    });

    filas.push({
        etiqueta: 'Procedimiento',
        valor: procedimientoDetalleTurno(turno),
    });

    const ambito = turno?.ambitoOrigen;
    filas.push({
        etiqueta: 'Ámbito',
        valor: etiquetaAmbitoDetalleTurno(ambito),
        icono: iconoAmbitoDetalleTurno(ambito),
    });

    if (turno?.nota) {
        filas.push({
            etiqueta: 'Nota del turno',
            valor: turno.nota,
        });
    }

    const estadoExcepcional = etiquetaEstadoTurnoExcepcional(turno);
    if (estadoExcepcional) {
        filas.push({
            etiqueta: 'Estado',
            valor: estadoExcepcional,
        });
    }

    const subtitulo = subtituloDocumentoPaciente(turno?.paciente);
    return {
        titulo: nombrePacienteHover(turno?.paciente),
        subtitulo: subtitulo || undefined,
        filas,
    };
}
