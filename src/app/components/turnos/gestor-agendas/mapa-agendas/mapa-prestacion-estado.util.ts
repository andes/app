import { ITurno } from 'src/app/interfaces/turnos/ITurno';

/** Estado de prestación relevante para el borde izquierdo en el mapa; `null` si no aplica. */
export function estadoPrestacionParaMapa(turno: ITurno): 'ejecucion' | 'validada' | null {
    const tipo = turno.prestacion?.estadoActual?.tipo;
    if (tipo === 'ejecucion') {
        return 'ejecucion';
    }
    if (tipo === 'validada') {
        return 'validada';
    }
    return null;
}
