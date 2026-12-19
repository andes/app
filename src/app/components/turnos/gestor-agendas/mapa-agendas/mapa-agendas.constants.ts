/** Intervalo del refresh automático silencioso del mapa de agendas (agendas + notas RUP). */
export const MAPA_AGENDAS_AUTO_REFRESH_MS = 180000;

export type DiaInicioSemana = 'domingo' | 'lunes';

/** Primer día de la semana del Mapa de Agendas. Cambiar acá para todo el módulo. */
export const MAPA_AGENDAS_PRIMER_DIA_SEMANA: DiaInicioSemana = 'domingo';

/** Ventana horaria de la grilla semanal (00:00 inclusive, 24:00 exclusive). */
export const MAPA_AGENDAS_GRILLA_HORA_INICIO = 0;
export const MAPA_AGENDAS_GRILLA_HORA_FIN = 24;
/** Duración de cada fila-slot de la grilla semanal (min). Debe dividir 60 (p. ej. 15 o 30). */
export const MAPA_AGENDAS_GRILLA_INTERVALO_MIN = 30;
export const MAPA_AGENDAS_GRILLA_FILA_ALTURA_PX = 40;

/** Alto mínimo de bloques de turno/nota en la vista semana (px). */
export const MAPA_AGENDAS_EVENTO_ALTURA_MIN_PX = 12;

/** Separación visual entre subcolumnas de turnos/notas solapados (px); reservado para ajuste fino. */
export const MAPA_AGENDAS_EVENTO_GAP_PX = 2;

/** Margen superior al centrar scroll en la hora actual (horas). */
export const MAPA_AGENDAS_SCROLL_MARGEN_HORAS = 2;
/** Ancla de scroll cuando la semana visible no incluye el día de hoy (horas desde medianoche). */
export const MAPA_AGENDAS_SCROLL_ANCLA_SIN_HOY_HORAS = 8;

/** Delay antes de mostrar el hover sobre un ítem del mapa (ms). */
export const MAPA_AGENDA_HOVER_DELAY_MS = 350;
/** Delay antes de ocultar el hover al salir del ítem (ms). */
export const MAPA_AGENDA_HOVER_HIDE_DELAY_MS = 100;
/** Margen respecto al viewport al posicionar el panel de hover (px). */
export const MAPA_AGENDA_HOVER_MARGEN_VIEWPORT_PX = 8;
/** Ancho máximo del panel de hover (px); no supera el ancho del día en la grilla. */
export const MAPA_AGENDA_HOVER_ANCHO_MAX_PX = 320;

/** Debounce del buscador por paciente en la grilla semanal (ms). */
export const MAPA_AGENDAS_BUSQUEDA_PACIENTE_DEBOUNCE_MS = 300;
