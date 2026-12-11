# Tipos de turnos

## Criterio general

Los turnos se organizan según la forma en que el paciente puede acceder al cupo. **Acceso directo** permite solicitarlo sin una condición de reserva. **Reservado** requiere una condición de gestión o una autocitación del profesional. La disponibilidad se evalúa **por bloque**, no solamente por agenda: una agenda puede combinar bloques con reglas distintas.

| Grupo | Tipo de turno | Uso |
| --- | --- | --- |
| Acceso directo | Programado | Se otorga antes del día de la agenda. |
| Acceso directo | Del día | Se otorga el mismo día de la agenda. |
| Reservado | De gestión o con llave | Se destina a pacientes que cumplen la condición de acceso definida para la prestación. |
| Reservado | Para el profesional o autocitado | Se destina a la autocitación realizada por el profesional. |

Los cupos expresan cantidades pendientes de otorgar, mientras que cada turno tiene un horario y un estado propios. Para ofrecer un turno deben coincidir **cupo del tipo correspondiente y horario disponible**. En el día de la agenda, los horarios ya transcurridos no se ofrecen. También deben coincidir la prestación del bloque, el profesional si se filtró por él y las autorizaciones de quien otorga el turno.

## Estados de la agenda

| Estado | Alcance para la dación habitual |
| --- | --- |
| Disponible | Permite utilizar cupos reservados; todavía no habilita los de acceso directo. |
| Publicada | Permite utilizar cupos reservados y de acceso directo, según el día y las reglas de cada bloque. |
| Pausada, pendiente de asistencia, pendiente de auditoría o auditada | No se ofrecen para dar turnos desde los calendarios de TOP y Citas. |

La nominalización no constituye por sí sola un requisito de exhibición en estos calendarios: pueden consultarse agendas nominalizadas y no nominalizadas. Las agendas dinámicas tienen un circuito propio en Citas y no se ofrecen para resolver una solicitud TOP por el calendario habitual.

## Configuración de los bloques

Un bloque **exclusivo de acceso directo** tiene cupos del día y/o programados, sin cupos reservados. Un bloque **exclusivo reservado** tiene cupos de gestión y/o del profesional, sin acceso directo. Un bloque **mixto** combina ambos grupos. Estas categorías se aplican a cada bloque individualmente.

| Momento | Bloque de acceso directo | Bloque reservado exclusivo | Bloque mixto |
| --- | --- | --- | --- |
| Antes de la conversión de reservas | Los programados se ofrecen anticipadamente si la agenda está publicada; los del día esperan hasta el día de la agenda. | Sus cupos de gestión y profesional pueden ofrecerse con la agenda disponible o publicada. | Cada grupo conserva sus cupos y condiciones de acceso. |
| Al alcanzar el plazo de conversión | No cambia por esta regla. | Conserva sus reservas. | Los cupos de gestión y profesional aún libres se suman a los programados; dejan de estar disponibles como reservados. |
| Día de la agenda | Los programados remanentes pasan a del día. | Los reservados siguen siendo reservados. | Los remanentes de acceso directo pasan a del día; las reservas convertidas ya no pueden recuperarse como tales. |

Si hay **un solo bloque**, su configuración determina los tipos accesibles de toda la agenda. Si hay **varios bloques**, cada uno se evalúa por separado: un bloque reservado exclusivo puede seguir habilitando una solicitud TOP el mismo día aunque otro bloque de esa agenda sea mixto y ya haya convertido sus reservas. La presencia de cupo en un bloque no habilita a tomar el horario de otro.

## Dación desde TOP y desde Citas

**TOP:** se parte de una solicitud pendiente, sin turno previamente vinculado. Para una solicitud común se utiliza un cupo de gestión; para una solicitud autocitada, uno del profesional. En el día de la agenda, TOP sólo puede utilizar las reservas que permanezcan en **bloques exclusivos reservados**. No utiliza los cupos del día resultantes de un bloque mixto. Si la solicitud deja de estar pendiente, no corresponde otorgarle el turno desde este circuito.

**Citas:** sin condición de llave se ofrecen los cupos de acceso directo: programados antes de la fecha y del día en la fecha de la agenda. Con condición de llave puede utilizarse un cupo de gestión mientras siga existiendo. Si el bloque mixto ya convirtió la reserva, se aplica el acceso directo del día cuando corresponda. La dación directa de Citas no equivale a resolver una solicitud TOP.

La selección de una agenda no garantiza la asignación: entre la consulta y la confirmación puede cambiar su estado, consumirse el cupo o asignarse el horario. Si un turno TOP llega a asignarse pero no queda vinculado a la solicitud, debe completarse esa vinculación antes de considerar finalizado el trámite.

## Actualizaciones periódicas de las agendas

### Actualización de agendas

El trabajo periódico **actualizarAgendasJob** realiza dos tareas. Primero, revisa las agendas **publicadas** alcanzadas por la anticipación configurada para la conversión de reservas (habitualmente, 48 horas). En los bloques mixtos, traslada los cupos de gestión y del profesional todavía libres a programados. Los bloques reservados exclusivos no pierden sus reservas por esta operación. La búsqueda de la fecha contempla el tratamiento de feriados y fines de semana previsto para ese trabajo.

Segundo, revisa las agendas del **día anterior** que estén disponibles, publicadas, pausadas o pendientes de asistencia/auditoría. Para las nominalizadas, determina si corresponde dejarlas **pendientes de asistencia**, **pendientes de auditoría** o **auditadas**, según la asistencia y auditoría de los turnos asignados. Esta tarea de cierre de estados es distinta de la conversión de cupos.

### Paso de programados a del día

El trabajo **actualizarTurnosDelDiaJob** actúa el **día de la agenda** sobre agendas disponibles o publicadas. En cada bloque suma los cupos programados remanentes a los cupos del día y deja los programados en cero. No convierte las reservas de un bloque exclusivo en acceso directo. Por eso es importante distinguir este trabajo del anterior: uno convierte reservas de bloques mixtos con anticipación; el otro cambia programados remanentes a del día al llegar la fecha de la agenda.

## Alcance

Este resumen describe la dación habitual por los calendarios de TOP y Citas y los dos trabajos periódicos indicados. Los circuitos de ventanilla, sobreturnos y turno doble requieren reglas propias y no se presentan aquí como equivalentes a la dación de un turno simple.
