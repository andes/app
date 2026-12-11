import { ITurno } from 'src/app/interfaces/turnos/ITurno';

/** Normaliza texto para búsqueda: sin tildes, minúsculas, espacios colapsados. */
export function normalizarTextoBusquedaMapa(s: string): string {
    return (s ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}

/** Tokens tras trim/split; array vacío si no hay búsqueda activa. */
export function tokensBusquedaPacienteMapa(raw: string | null | undefined): string[] {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) {
        return [];
    }
    return trimmed
        .split(/\s+/)
        .filter(Boolean)
        .map((token) => normalizarTextoBusquedaMapa(token));
}

function nombreMostrarPacienteMapa(paciente: ITurno['paciente'] | undefined | null): string {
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

function agregarCadenaHaystack(destino: string[], valor: string | undefined | null) {
    if (valor == null || valor === '') {
        return;
    }
    const normalizada = normalizarTextoBusquedaMapa(valor);
    if (normalizada && destino.indexOf(normalizada) === -1) {
        destino.push(normalizada);
    }
}

/** Cadenas normalizadas contra las que se buscan los tokens. */
export function haystackPacienteTurnoMapa(turno: ITurno | null | undefined): string[] {
    const paciente = turno?.paciente;
    if (!paciente) {
        return [];
    }
    const apellido = (paciente.apellido || '').trim();
    const nombre = (paciente.nombre || '').trim();
    const alias = (paciente.alias || '').trim();
    const cadenas: string[] = [];

    agregarCadenaHaystack(cadenas, nombreMostrarPacienteMapa(paciente));
    if (apellido && nombre) {
        agregarCadenaHaystack(cadenas, `${apellido} ${nombre}`);
        agregarCadenaHaystack(cadenas, `${nombre} ${apellido}`);
        agregarCadenaHaystack(cadenas, `${apellido}, ${nombre}`);
    }
    if (apellido && alias) {
        agregarCadenaHaystack(cadenas, `${apellido}, ${alias}`);
    }
    agregarCadenaHaystack(cadenas, apellido);
    agregarCadenaHaystack(cadenas, nombre);
    agregarCadenaHaystack(cadenas, alias);

    if (paciente.documento) {
        agregarCadenaHaystack(cadenas, paciente.documento);
        agregarCadenaHaystack(cadenas, paciente.documento.replace(/\D/g, ''));
    }
    const numeroIdentificacion = (paciente as { numeroIdentificacion?: string }).numeroIdentificacion;
    if (numeroIdentificacion) {
        agregarCadenaHaystack(cadenas, numeroIdentificacion);
        agregarCadenaHaystack(cadenas, numeroIdentificacion.replace(/\D/g, ''));
    }

    return cadenas;
}

export function turnoCoincideBusquedaPacienteMapa(
    turno: ITurno | null | undefined,
    tokens: string[],
): boolean {
    if (!tokens.length) {
        return true;
    }
    if (!turno?.paciente) {
        return false;
    }
    const haystack = haystackPacienteTurnoMapa(turno);
    return tokens.every((token) => haystack.some((cadena) => cadena.includes(token)));
}
