import moment from 'moment';
import { IAgenda } from 'src/app/interfaces/turnos/IAgenda';
import { ITurno } from 'src/app/interfaces/turnos/ITurno';

export type AccionDetalleTurnoMapa =
    | 'iniciar'
    | 'continuar'
    | 'verResumen'
    | 'verHuds'
    | 'anularInicio'
    | 'darAsistencia'
    | 'marcarAusencia'
    | 'revertirAusencia';

export interface BotonDetalleTurnoMapa {
    id: AccionDetalleTurnoMapa;
    label: string;
    type: 'success' | 'warning' | 'danger' | 'info';
    icon?: string;
    visible: boolean;
    habilitado: boolean;
    tooltip?: string;
}

export interface BotoneraDetalleTurnoMapa {
    botones: BotonDetalleTurnoMapa[];
}

export interface ContextoBotoneraDetalleTurnoMapa {
    turno: ITurno;
    agenda: IAgenda;
    /** `rup:tipoPrestacion` ids permitidos (o `*` como único elemento). */
    tiposPrestacionPermitidos: string[];
    /** `rup:validacion` ids permitidos. */
    prestacionesValidacion: string[];
    usuarioUsername?: string;
    puedeRegistrarAsistencia: boolean;
    tieneAccesoHuds: boolean;
}

export function esAgendaFuturaMapa(agenda: IAgenda): boolean {
    const fechaAgenda = moment(agenda.horaInicio).startOf('day');
    const fechaActual = moment().endOf('day');
    return fechaAgenda.isAfter(fechaActual);
}

export function agendaNoCerradaMapa(agenda: IAgenda): boolean {
    const cerrados = ['pendienteAuditoria', 'pendienteAsistencia', 'codificada', 'auditada'];
    return !cerrados.includes(agenda.estado);
}

export function agendaHoyMapa(agenda: IAgenda): boolean {
    return moment(agenda.horaInicio).startOf('day').format() === moment().startOf('day').format();
}

export function turnoEstadoClickeableMapa(turno: ITurno): boolean {
    return turno.estado === 'asignado' || turno.estado === 'turnoDoble';
}

export function verificarAsistenciaTurnoMapa(turno: ITurno): boolean {
    return !turno.asistencia || turno.asistencia === 'asistio';
}

function tipoPrestacionPermitido(ctx: ContextoBotoneraDetalleTurnoMapa): boolean {
    const ids = ctx.tiposPrestacionPermitidos || [];
    if (!ids.length) {
        return false;
    }
    if (ids[0] === '*') {
        return true;
    }
    const tipo = ctx.turno.tipoPrestacion;
    return ids.some(
        (id) => id === tipo?.id || id === tipo?.conceptId
    );
}

function tienePermisosPrestacionMapa(ctx: ContextoBotoneraDetalleTurnoMapa): boolean {
    if (!tipoPrestacionPermitido(ctx)) {
        return false;
    }
    const prestacion = ctx.turno.prestacion;
    const tipoEstado = prestacion?.estadoActual?.tipo;
    if (prestacion && tipoEstado && tipoEstado !== 'pendiente') {
        const creador = (prestacion.estadoActual as { createdBy?: { username?: string } })?.createdBy?.username;
        const permisoValidar = (ctx.prestacionesValidacion || []).some(
            (id) => id === prestacion.solicitud?.tipoPrestacion?.id || id === ctx.turno.tipoPrestacion?.id
        );
        if (creador && ctx.usuarioUsername) {
            return creador === ctx.usuarioUsername || permisoValidar;
        }
        return permisoValidar || tipoPrestacionPermitido(ctx);
    }
    return true;
}

function tipoEstadoPrestacion(turno: ITurno): string | null {
    return turno.prestacion?.estadoActual?.tipo ?? null;
}

function turnoSinPrestacionViva(turno: ITurno): boolean {
    return !turno.prestacion;
}

function turnoConDiagnosticoCodificado(turno: ITurno): boolean {
    const diagnostico = (turno as ITurno & { diagnostico?: { codificaciones?: unknown[] } }).diagnostico;
    const cod = diagnostico?.codificaciones;
    return Array.isArray(cod) && cod.length > 0;
}

function baseTurnoValido(ctx: ContextoBotoneraDetalleTurnoMapa): boolean {
    const { turno, agenda } = ctx;
    if (!turno?.paciente?.id && turno.estado !== 'turnoDoble') {
        return false;
    }
    if (!turnoEstadoClickeableMapa(turno)) {
        return false;
    }
    if (turno.estado === 'suspendido') {
        return false;
    }
    if (!agenda) {
        return false;
    }
    return true;
}

function reglasInasistencia(ctx: ContextoBotoneraDetalleTurnoMapa): boolean {
    const { turno, agenda } = ctx;
    if (turno.asistencia) {
        return false;
    }
    if (esAgendaFuturaMapa(agenda) || agenda.estado === 'auditada') {
        return false;
    }
    const tipo = tipoEstadoPrestacion(turno);
    if (tipo === 'pendiente' || tipo === 'validada') {
        return false;
    }
    return turnoSinPrestacionViva(turno) || tipo === 'ejecucion';
}

function puedeDarAsistencia(ctx: ContextoBotoneraDetalleTurnoMapa): boolean {
    const { turno, agenda } = ctx;
    if (!ctx.puedeRegistrarAsistencia || !agendaNoCerradaMapa(agenda) || !agendaHoyMapa(agenda)) {
        return false;
    }
    if (turnoConDiagnosticoCodificado(turno)) {
        return false;
    }
    if (turno.asistencia === 'asistio') {
        return false;
    }
    return true;
}

/** Matriz M1–M6 del spec unificado 02/14/15. */
export function botoneraDetalleTurnoMapa(ctx: ContextoBotoneraDetalleTurnoMapa): BotoneraDetalleTurnoMapa {
    const { turno, agenda } = ctx;
    const base = baseTurnoValido(ctx);
    const futura = esAgendaFuturaMapa(agenda);
    const tipoPrest = tipoEstadoPrestacion(turno);
    const verifAsist = verificarAsistenciaTurnoMapa(turno);
    const permPrest = tienePermisosPrestacionMapa(ctx);

    const puedeIniciarPrestacion =
        base &&
        !futura &&
        agenda.estado !== 'auditada' &&
        turnoSinPrestacionViva(turno) &&
        permPrest &&
        verifAsist;

    const iniciarDeshabilitadoFutura =
        base &&
        futura &&
        agenda.estado !== 'auditada' &&
        turnoSinPrestacionViva(turno) &&
        verifAsist;

    const continuar =
        base &&
        turno.prestacion &&
        (tipoPrest === 'ejecucion' || tipoPrest === 'pendiente') &&
        permPrest &&
        verifAsist;

    const verResumen =
        base &&
        tipoPrest === 'validada' &&
        permPrest;

    const darAsistencia = base && puedeDarAsistencia(ctx);

    const marcarAusencia = base && reglasInasistencia(ctx) && !!turno.paciente?.id;

    const revertirAusencia = base && turno.asistencia === 'noAsistio';

    const verHuds =
        base &&
        !!turno.paciente?.id &&
        !!turno.tipoPrestacion &&
        ctx.tieneAccesoHuds;

    const anularInicio =
        base &&
        !!turno.paciente?.id &&
        turno.prestacion &&
        tipoPrest === 'ejecucion' &&
        permPrest &&
        verifAsist;

    const botones: BotonDetalleTurnoMapa[] = [
        {
            id: 'iniciar',
            label: 'Iniciar prestación',
            type: 'success',
            icon: 'notas-check',
            visible: puedeIniciarPrestacion || iniciarDeshabilitadoFutura,
            habilitado: puedeIniciarPrestacion,
            tooltip:
                iniciarDeshabilitadoFutura && !puedeIniciarPrestacion
                    ? 'Iniciar prestación (la agenda es futura)'
                    : 'Iniciar prestación',
        },
        {
            id: 'continuar',
            label: 'Continuar prestación',
            type: 'info',
            icon: 'lapiz-documento',
            visible: continuar,
            habilitado: continuar,
            tooltip: 'Continuar registro',
        },
        {
            id: 'verResumen',
            label: 'Ver resumen',
            type: 'success',
            icon: 'documento-paciente',
            visible: verResumen,
            habilitado: verResumen,
            tooltip: 'Ver resumen',
        },
        {
            id: 'verHuds',
            label: 'Ver HUDS',
            type: 'info',
            icon: 'historial',
            visible: verHuds,
            habilitado: verHuds,
            tooltip: 'Ver HUDS',
        },
        {
            id: 'anularInicio',
            label: 'Anular inicio de prestación',
            type: 'danger',
            icon: 'prohibido',
            visible: anularInicio,
            habilitado: anularInicio,
            tooltip: 'Anular inicio de prestación',
        },
        {
            id: 'darAsistencia',
            label: 'Marcar asistencia',
            type: 'success',
            icon: 'account-check',
            visible: darAsistencia,
            habilitado: darAsistencia,
            tooltip: 'Marcar asistencia',
        },
        {
            id: 'marcarAusencia',
            label: 'Marcar ausencia',
            type: 'warning',
            icon: 'account-cruz',
            visible: marcarAusencia,
            habilitado: marcarAusencia,
            tooltip: 'Registrar inasistencia',
        },
        {
            id: 'revertirAusencia',
            label: 'Revertir inasistencia',
            type: 'danger',
            icon: 'backup-restore',
            visible: revertirAusencia,
            habilitado: revertirAusencia,
            tooltip: 'Revertir cambios',
        },
    ];

    return { botones: botones.filter((b) => b.visible) };
}
