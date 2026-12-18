<!--

PASOS PARA REGISTRAR UN PULL REQUEST
_____________________________________________

1) Título del PR en conventional commits (obligatorio; lo valida CI):
   <tipo>(<módulo>): <asunto>
   Ejemplos:
     feat(AM): escanear QR de los nuevos DNI
     fix(HUDS): restaurar descarga de CDAs históricos
     chore: actualizar workflow de release
   Tipos: feat, fix, perf, refactor, chore, docs, style, test, build, ci, revert
   Con squash, este título es el mensaje que dispara el release.

2) Completar las secciones de abajo.
3) NO olvidar correr los tests localmente antes de crear el PR.
4) 1 approve + CI verde. El creador del PR es responsable de mergearlo.
5) Si el cambio es de arquitectura/proceso, linkear ADR en andes/andes/docs/adr.

-->
### Requerimiento
 <!-- URL de la User Story, referencia al issue (#1111) o breve descripción del requerimiento -->

### Funcionalidad desarrollada
<!-- Describir lo desarrollado, nos sirve para ponerlo después en los cambios de cada versión -->
1.
2.
3.

### UserStory llegó a completarse
<!-- Marca con una X la casilla correcta-->
- [ ] Si
- [ ] No
- [ ] No corresponde

### ADR
<!-- Link al ADR si aplica: https://github.com/andes/andes/tree/master/docs/adr -->
- [ ] No aplica
- [ ] Link: 

### Requiere actualizaciones en la base de datos
<!-- Marca con una X la casilla correcta-->
- [ ] Si
- [ ] No

### Requiere actualizaciones en la API
<!-- Marca con una X la casilla correcta y agregar link a PR-->
- [ ] Si
- [ ] No

### Requiere actualizaciones en andes-test-integracion
<!-- Marca con una X la casilla correcta y agregar link a PR-->
- [ ] Si
- [ ] No

### Aviso a soporte
<!-- Si este cambio entra en el próximo deploy a prod, avisar a soporte el día anterior -->
- [ ] No aplica / no va en el próximo deploy
- [ ] Pendiente de avisar
- [ ] Avisado

<!-- Agregar captura de pantalla, si fuera relevante  -->
