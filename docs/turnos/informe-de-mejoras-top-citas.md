# Informe breve: dación de turnos en TOP y Citas

## Inconsistencias y obstáculos detectados

- [x] **Realizado:** el calendario podía mostrar una agenda como disponible por sus totales, aunque ningún bloque habilitara un turno para la prestación, el tipo de cupo y el horario solicitados. La disponibilidad ahora se evalúa por bloque.
- [x] **Realizado:** en TOP, una agenda mixta del día podía inducir a ofrecer cupos de acceso directo después de la conversión de las reservas. TOP se limita a reservas vigentes en bloques exclusivos.
- [x] **Realizado:** se podían conservar opciones desactualizadas al abrir una agenda o intentar seleccionar un horario ya pasado. Se vuelve a consultar la agenda y se verifica el horario disponible.
- [x] **Realizado:** la consulta de agendas interpretaba la presencia del parámetro `nominalizada` como pedido de excluir agendas nominalizadas, incluso cuando su valor era verdadero. El filtro excluyente sólo se aplica cuando se pide explícitamente `false`.
- [x] **Realizado:** una solicitud TOP podía cambiar de estado durante la dación. Se controla que siga pendiente al abrir el calendario y antes de asignar el turno.
- [x] **Realizado:** TOP podía informar éxito antes de vincular el turno asignado a la solicitud. Ahora espera esa vinculación y permite reintentarla si falla.
- [x] **Realizado:** la presentación de días, agendas, bloques y horarios de TOP y Citas se alineó con la misma evaluación de cupos elegibles.

## Pendientes y decisiones vigentes

- [ ] **Pendiente:** la asignación del turno y su vinculación a la solicitud TOP siguen siendo operaciones separadas; si falla la segunda, queda un turno asignado que requiere reintento de vinculación. No se implementó una operación transaccional conjunta.
- [ ] **Fuera de esta etapa:** cambios en ventanilla, sobreturnos y turno doble.
- [ ] **Fuera de esta etapa:** controles adicionales de agendas dinámicas en la API; se conserva el control existente en la interfaz.
- [ ] **Decisión vigente:** la conversión de cupos del profesional a programados en bloques mixtos se mantiene como está.

## Verificación y alcance

La revisión está basada en el código de app y API y en el PDF original *Tipos de Turnos*. Se comprobó la compilación de TypeScript de app y API, y el análisis estático de los archivos modificados; no se ejecutó una prueba integral con una agenda y una solicitud reales. Las advertencias de análisis estático observadas en la app no fueron errores. Este documento no afirma que los circuitos fuera de alcance hayan cambiado.
