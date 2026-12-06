---
layout: default
title: ¿Qué es esto?
lang: es
translation_key: about
permalink: /es/about/
description: Conoce cómo The Pool gestiona aportes de todo o nada, recompensas físicas, acceso de patrocinadores, privacidad y campañas creativas independientes.
last_modified_at: 2026-12-05
---
{% assign operator_name = site.platform.company_name | default: site.author %}
{% assign support_email = site.platform.support_email %}

# ¿Qué es The Pool?

**The Pool** es la plataforma de crowdfunding de código abierto de {{ operator_name }} para cine independiente y proyectos creativos. Ofrece a equipos pequeños un espacio enfocado para recaudar fondos, ofrecer recompensas, comunicarse con quienes los apoyan y gestionar la preparación y entrega sin exigir que cada patrocinador cree una cuenta.

## Aportes de todo o nada

Cuando apoyas una campaña, Stripe guarda de forma segura tu método de pago, pero **no se te cobra cuando haces el aporte**. La campaña debe alcanzar su meta antes de la fecha límite. Si no la alcanza, no se realiza ningún cobro en tu tarjeta.

El proceso de pago mantiene disponibles tus campos de contacto y dirección mientras se cargan los campos de pago. Cambiar el correo o el destino actualiza la preparación del pago y el resumen de impuestos y envío. Preparar esos campos no confirma un aporte ni cobra tu tarjeta; todavía debes completar la confirmación final.

Antes de que termine la campaña, puedes usar el enlace seguro de tu correo de confirmación para revisar, modificar o cancelar tu aporte, incluso si la campaña ya alcanzó su meta. Una vez pasada la fecha límite, ese enlace ya no permite modificar ni cancelar el aporte. Si un mismo proceso de pago incluye varias campañas, cada campaña sigue siendo un aporte separado y se liquida por separado.

Si el pago falla después de que termina una campaña exitosa, actualizar tu tarjeta puede activar un reintento inmediato de cobro del monto guardado del aporte.

## No necesitas una cuenta

Tu correo de confirmación contiene los enlaces seguros necesarios para gestionar tu aporte y, cuando se ofrezca, entrar a la comunidad de patrocinadores de esa campaña. Cada enlace de gestión autoriza el acceso a un aporte específico. Guarda el correo y mantén los enlaces privados.

Un aporte puede quedar guardado aunque su correo de confirmación se retrase o no pueda entregarse. Si no sabes si se completó, escribe a [{{ support_email }}](mailto:{{ support_email }}) antes de hacer otro aporte.

Los recordatorios de lanzamiento y de procesos de pago incompletos son opcionales. Cada uno se limita al propósito descrito cuando das tu consentimiento e incluye una forma de cancelar la suscripción.

Los correos de diario, hitos y anuncios de campaña también incluyen una opción para cancelar la suscripción a esa campaña. Dejar de recibir esas actualizaciones no cancela tu aporte ni los avisos esenciales sobre el aporte y los pagos.

## A dónde va el dinero

Los niveles de recompensa, el apoyo directo a la campaña, los montos personalizados para la campaña y sus complementos cuentan para la meta. El envío, los impuestos, los complementos de plataforma y la propina opcional para la plataforma no cuentan.

Algunas campañas muestran todas sus metas ampliadas desde el principio. Otras revelan la siguiente cada vez que los aportes alcanzan un nuevo hito de financiación. Una meta ampliada se marca como alcanzada cuando el total de los aportes llega al monto fijado para esa meta. Ese estado puede cambiar si se reducen o se cancelan aportes.

The Pool no descuenta una comisión de plataforma de los fondos de la campaña. Durante el proceso de pago, cada patrocinador puede elegir una propina opcional para ayudar a {{ operator_name }} a operar el servicio. Aun así, pueden aplicarse las comisiones de procesamiento de Stripe y otros gastos de la campaña.

Los precios se muestran en dólares estadounidenses. Los complementos nuevos usan los precios actuales del producto y la variante. Al modificar un aporte, un complemento existente conserva su precio unitario guardado si mantienes el mismo producto y la misma variante, incluso cuando solo cambias la cantidad.

Los impuestos y el envío se actualizan al introducir el destino. El impuesto puede seguir siendo una estimación incluso con una dirección completa: las tasas incluidas por código postal de Estados Unidos tienen cobertura parcial, y una tasa estatal de respaldo puede omitir impuestos locales. El proceso de pago identifica esas estimaciones. Debes corregir los conflictos conocidos entre el código postal y el estado antes de continuar; las sugerencias de ciudad son opcionales y no verifican que se pueda entregar en una dirección concreta. La liquidación de campaña usa el monto guardado del aporte.

## Recompensas físicas y políticas de compra

Las recompensas físicas forman parte de un aporte de crowdfunding; no son pedidos minoristas comunes de artículos en existencia. Las páginas de campaña muestran la recompensa, el precio, el tratamiento del envío y la información disponible sobre las fechas estimadas al momento del aporte. Pueden ocurrir retrasos de producción o del transportista.

Por defecto, las recompensas cobradas son venta final, sin devoluciones ni cambios por arrepentimiento, preferencia o talla. Los artículos dañados, defectuosos, incorrectos o faltantes siguen cubiertos por el proceso para problemas de preparación o entrega de nuestra [política de no devoluciones y problemas de entrega]({% include localized-url.html lang=page.lang translation_key='terms' %}#returns-refunds). Los detalles de envío están en la [política de envío]({% include localized-url.html lang=page.lang translation_key='terms' %}#shipping-policy).

Cuando una campaña habilita de forma explícita una página enfocada de producto para su nivel físico destacado, The Pool puede publicar información precisa del producto y la preventa para los buscadores. No publica datos del producto hasta contar con la información obligatoria, incluida una fecha exacta de disponibilidad estimada.

## Para creadores

Los equipos de campaña pueden configurar financiación de todo o nada, niveles de recompensa digitales y físicos, complementos de campaña, fases de producción, metas ampliadas, decisiones para patrocinadores, actualizaciones de diario, vistas previas protegidas, módulos para insertar la campaña y apoyo tardío cuando corresponda.

Un panel privado con acceso según el rol permite gestionar contenido de campaña, recompensas, reportes, patrocinadores, preparación y entrega, análisis, enlaces de promoción y personas usuarias autorizadas. El servidor verifica los precios y totales sensibles en vez de confiar en el navegador.

Los creadores pueden organizar texto, imágenes, galerías y otros bloques de contenido en el panel. Las imágenes cargadas siguen siendo la fuente de sus versiones adaptables; la optimización publica una versión más pequeña solo después de verificar que conserva el contenido visual.

Los resúmenes diarios de aportes y las exportaciones CSV muestran la parte de las comisiones de Stripe que corresponde a la campaña y su monto después de esas comisiones. Se usan las comisiones registradas cuando están disponibles y se identifican las estimaciones. El avance hacia la meta sigue contando la contribución bruta a la campaña; el monto después de comisiones sirve para planificar, no garantiza un desembolso.

Los equipos pueden guardar una copia de trabajo compartida, revisarla mediante una vista previa protegida y publicarla de forma explícita. Guardar no cambia la campaña pública. El panel sigue el despliegue de la publicación y solo indica que está en línea cuando se ha desplegado la revisión guardada. Los borradores locales del navegador siguen siendo copias de recuperación separadas, y los conflictos de edición deben resolverse antes de reemplazar una copia de trabajo compartida más reciente.

## Privacidad, acceso y seguridad

Stripe gestiona los datos completos de las tarjetas de pago. The Pool almacena la información necesaria para gestionar aportes, comunicarse sobre las campañas, calcular impuestos y envíos aplicables, prevenir abusos y entregar recompensas. Las personas operadoras autorizadas solo reciben la información de patrocinadores y entrega necesaria para las campañas que gestionan. No vendemos la información de patrocinadores.

Las páginas públicas de campaña, Acerca de, Términos y recompensas elegibles están diseñadas para la búsqueda y para compartir. Las páginas de gestión de aportes, las páginas exclusivas para patrocinadores, las vistas previas protegidas, los resultados del proceso de pago y el panel privado solicitan a los buscadores que no las indexen. No incluyas enlaces de acceso privado en publicaciones ni capturas de pantalla compartidas.

## Código abierto

El sitio público, el Worker de Cloudflare, la automatización, la localización y el panel están disponibles en [github.com/aindaco1/pool](https://github.com/aindaco1/pool). Los forks pueden cambiar su identidad mediante configuración y mantener alineados los límites de pagos, localización, privacidad e indexación.

¿Tienes preguntas? Escribe a [{{ support_email }}](mailto:{{ support_email }}).

---

_Última actualización: 5 de diciembre de 2026_
