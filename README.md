# Sabores Pizzería

MVP mobile-first en Next.js App Router, TypeScript, Tailwind CSS y Supabase. Los pagos se coordinan por transferencia directa o efectivo. Los enlaces de WhatsApp abren un borrador para que la persona toque **Enviar**.

## Levantar en local

1. Usá Node.js 22 LTS o superior. Ejecutá `npm ci` y copiá `.env.example` a `.env.local`.
2. En un proyecto nuevo de Supabase, ejecutá `supabase/schema.sql` una vez desde **SQL Editor**. Agrega estructura, políticas, Realtime, 6 pizzas, 2 combos, 2 bebidas, 3 zonas y 4 turnos semilla para mañana en hora de Buenos Aires.
3. Completá la URL del proyecto y su clave pública `anon`. Guardá `SUPABASE_SERVICE_ROLE_KEY` y una contraseña larga y única `ADMIN_PASSWORD` como secretos del servidor. Para local usá `NEXT_PUBLIC_BASE_URL=http://localhost:3000`.
4. Configurá el negocio con sus datos reales en el editor SQL. Sustituí los dos valores de ejemplo antes de abrir pedidos.

   ```sql
   update public.store_settings
   set bank_alias = 'ALIAS.REAL',
       whatsapp_phone = '5491123456789',
       closed_message = 'Por hoy cerramos el horno. ¡Gracias!'
   where id = 1;
   ```

5. Corré `npm run dev` y abrí `http://localhost:3000`. En `/admin`, iniciá sesión y agregá un turno futuro para hoy, o activá **Preventa** para probar los turnos de mañana. Tocá **Abrir pedidos**.

## Prueba del flujo

1. Desde **Menú**, agregá dos mitades y un combo. La pizza mitad y mitad toma el precio del sabor más caro y ocupa un cupo. El combo ocupa tantos cupos como pizzas incluye.
2. En el checkout elegí un turno, elegí retiro o una de las zonas, seleccioná transferencia y confirmá. Verificá que el seguimiento muestre el total y el botón de copiar el alias. Abrí el enlace de WhatsApp y verificá los datos del borrador.
3. Dejá el seguimiento abierto. En otra ventana, elegí la fecha del turno en `/admin`, confirmá el pago y avanzá los estados. La página pública se actualiza con Supabase Realtime y hace consultas de respaldo cuando la conexión se interrumpe.
4. Pausá la tienda o un producto y revisá el menú. Probá sobrepasar un turno con dos navegadores. Una reserva concurrente que exceda el cupo recibe un conflicto. El panel permite cancelar pedidos pendientes que aún figuran como recibidos y devolver sus cupos.

## Desplegar

Ejecutá `npm run check` y `npm run build`. Usá un host con runtime Node.js para Next.js, o `npm start` detrás de un proxy con HTTPS. Configurá `NEXT_PUBLIC_BASE_URL` con el dominio HTTPS definitivo antes de compilar. En Supabase dejá Realtime habilitado. Probá el flujo desde dos dispositivos en la instalación real. No expongas la service role en el navegador ni subas `.env.local` al repositorio.

La tienda se inicia pausada. Revisá el catálogo, las zonas, los importes y los horarios de ejemplo antes de abrir. Para combos, `products.oven_pizzas` guarda un objeto con el número de pizzas enteras por sabor. El cupo efectivo es el menor entre el límite general y el del turno. Con preventa apagada solo se ofrecen turnos de hoy. Con preventa activada también se ofrecen los turnos futuros habilitados. Una pausa permanece aplicada hasta que la dueña vuelve a abrir.

El seguimiento usa un enlace privado por posesión del token. Compartilo solo con el cliente. Las tablas con datos personales quedan bloqueadas para el acceso directo anónimo. El canal privado solo transmite una señal de actualización. Los pedidos registrados antes de enviar el mensaje ya ocupan cupo, y la dueña puede liberarlo desde el panel.

Sin credenciales se puede recorrer el menú y el checkout de ejemplo. `npm run build:preview` genera en `out/` una vista estática separada para Sites, con pedidos deshabilitados. El despliegue operativo usa `npm run build` y Supabase. Las fotos incluidas son ilustrativas.

## Actualización del panel y las fechas

Si ya ejecutaste el esquema en Supabase, conservá tu base, tus pedidos y `.env.local`. Esta actualización usa las tablas existentes. Para una instalación nueva, el SQL incluido ya evita el cambio de permisos sobre la tabla interna de Realtime.

Tras iniciar sesión, el panel abre en **Todos** y muestra los pedidos más nuevos primero, incluidos los entregados y cancelados. Podés filtrar por hoy, mañana o una fecha del calendario. La campana consulta pedidos nuevos cada pocos segundos mientras el panel está abierto y visible. Guarda las lecturas en ese navegador. Cada aviso enlaza al pedido en el panel.

En **Turnos de horno**, completá **Repetir hasta** para habilitar el mismo horario durante varios días. Los turnos que ya existen conservan su configuración. Activá **Preventa** para mostrar fechas futuras en el checkout.

## Horario semanal

Ejecutá `supabase/migrations/003_horarios_semanales.sql` en el SQL Editor del proyecto existente. Para una instalación nueva, ejecutalo después de `supabase/schema.sql`. Conservá las tablas y los pedidos actuales.

En Administración, **Horario semanal** controla los turnos recurrentes de los próximos 21 días. Marcá los días abiertos e ingresá los horarios en formato `20:00, 20:30`. **Preventa** habilita las reservas para días posteriores a hoy. Los turnos que ya existían y los que modifiques puntualmente desde **Turnos de horno** se tratan como excepciones. Pausá los turnos preexistentes que quieras dejar fuera del calendario. Los pedidos ya hechos conservan su fecha y horario.
