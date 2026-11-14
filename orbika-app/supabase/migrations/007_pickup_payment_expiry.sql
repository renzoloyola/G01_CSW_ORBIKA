begin;

-- Los pedidos históricos mantienen método y horario desconocidos; no se inventan
-- datos de compras pasadas. Las funciones exigen ambos datos en compras nuevas.
alter table public.pedidos
  add column metodo_pago text
    check (metodo_pago is null or metodo_pago in ('efectivo', 'yape', 'plin', 'transferencia')),
  add column fecha_recojo timestamptz,
  add column fecha_expiracion timestamptz,
  add constraint pedido_recojo_antes_del_vencimiento
    check (fecha_recojo is null or fecha_expiracion is null or fecha_recojo <= fecha_expiracion);

create index pedidos_vencimiento_activos
  on public.pedidos(fecha_expiracion)
  where estado in ('creado', 'preparando', 'listo_para_entrega');

-- Se usa tanto por el Cron de Supabase como antes de leer o cambiar un pedido.
-- Bloquear pedido, devolver stock y notificar sucede en la misma transacción.
create or replace function public.cancelar_pedido_por_vencimiento(p_pedido_id bigint)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype;
  v_producto_id bigint;
  v_vendedor_id uuid;
  v_cantidad integer;
begin
  select * into v_pedido
  from public.pedidos
  where id = p_pedido_id
  for update;

  if not found or v_pedido.estado not in ('creado', 'preparando', 'listo_para_entrega')
      or v_pedido.fecha_expiracion is null or v_pedido.fecha_expiracion > clock_timestamp() then
    return false;
  end if;

  select d.producto_id, pr.vendedor_id, d.cantidad
  into v_producto_id, v_vendedor_id, v_cantidad
  from public.detalle_pedidos d
  join public.productos pr on pr.id = d.producto_id
  where d.pedido_id = v_pedido.id;
  if not found then raise exception 'No se encontró el detalle del pedido vencido'; end if;

  update public.pedidos
  set estado = 'cancelado',
      motivo_cancelacion = 'Cancelado automáticamente: venció el plazo máximo de 6 horas para el recojo.',
      fecha_cancelacion = clock_timestamp()
  where id = v_pedido.id
  returning * into v_pedido;

  update public.productos
  set stock = stock + v_cantidad
  where id = v_producto_id;

  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values
    (v_pedido.comprador_id,
      'El pedido N.° ' || v_pedido.id || ' se canceló porque venció el plazo de 6 horas para recogerlo.',
      '/mis-pedidos'),
    (v_vendedor_id,
      'El pedido N.° ' || v_pedido.id || ' se canceló automáticamente al vencer el plazo de recojo.',
      '/mis-pedidos');

  return true;
end;
$$;

create or replace function public.expirar_pedidos_vencidos()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido_id bigint;
  v_cancelados integer := 0;
begin
  for v_pedido_id in
    select id
    from public.pedidos
    where estado in ('creado', 'preparando', 'listo_para_entrega')
      and fecha_expiracion <= clock_timestamp()
    order by fecha_expiracion, id
  loop
    if public.cancelar_pedido_por_vencimiento(v_pedido_id) then
      v_cancelados := v_cancelados + 1;
    end if;
  end loop;
  return v_cancelados;
end;
$$;

-- La hora escogida debe estar dentro del plazo de seis horas iniciado al crear
-- el pedido. Reintentar la misma clave no puede cambiar método ni horario.
drop function public.crear_pedido_transaccion(bigint, uuid, int, text, text, uuid);
create function public.crear_pedido_transaccion(
  p_producto_id bigint,
  p_comprador_id uuid,
  p_cantidad int,
  p_modalidad_entrega text,
  p_referencia_entrega text,
  p_clave_idempotencia uuid,
  p_metodo_pago text,
  p_fecha_recojo timestamptz
)
returns public.pedidos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_producto public.productos%rowtype;
  v_pedido public.pedidos%rowtype;
  v_detalle public.detalle_pedidos%rowtype;
  v_hoy date := (now() at time zone 'America/Lima')::date;
  v_ahora timestamptz;
  v_fecha_expiracion timestamptz;
begin
  if p_clave_idempotencia is null or p_cantidad is null or p_cantidad <= 0 then
    raise exception 'Confirmación o cantidad inválida';
  end if;
  if p_metodo_pago is null or p_metodo_pago not in ('efectivo', 'yape', 'plin', 'transferencia') then
    raise exception 'Método de pago inválido';
  end if;
  if p_fecha_recojo is null then raise exception 'La hora de recojo es obligatoria'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_comprador_id::text || p_clave_idempotencia::text, 0));
  select * into v_pedido from public.pedidos
  where comprador_id = p_comprador_id and clave_idempotencia = p_clave_idempotencia;
  if found then
    select * into v_detalle from public.detalle_pedidos where pedido_id = v_pedido.id;
    if v_detalle.producto_id <> p_producto_id or v_detalle.cantidad <> p_cantidad
       or v_pedido.modalidad_entrega is distinct from p_modalidad_entrega
       or v_pedido.referencia_entrega is distinct from nullif(trim(p_referencia_entrega), '')
       or v_pedido.metodo_pago is distinct from p_metodo_pago
       or v_pedido.fecha_recojo is distinct from p_fecha_recojo then
      raise exception 'La confirmación ya fue usada con otros datos';
    end if;
    return v_pedido;
  end if;

  if not exists (select 1 from public.perfiles where id = p_comprador_id and rol = 'comprador' and activo) then
    raise exception 'La cuenta no está habilitada para comprar';
  end if;
  select * into v_producto from public.productos where id = p_producto_id for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if v_producto.vendedor_id = p_comprador_id then raise exception 'No puedes comprar tu propio producto'; end if;
  if v_producto.estado_publicacion <> 'publicado' or v_producto.stock < p_cantidad
      or v_producto.fecha_vencimiento <= v_hoy
      or not exists (select 1 from public.categorias where id = v_producto.categoria_id and activa)
      or not exists (select 1 from public.perfiles where id = v_producto.vendedor_id and activo and rol = 'vendedor') then
    raise exception 'Producto no disponible, vencido o sin stock suficiente';
  end if;
  if p_modalidad_entrega is null or p_modalidad_entrega not in ('recojo', 'coordinada')
      or (v_producto.modalidad_entrega <> 'ambas' and v_producto.modalidad_entrega <> p_modalidad_entrega) then
    raise exception 'Modalidad de entrega no disponible';
  end if;
  if p_modalidad_entrega = 'coordinada' and nullif(trim(p_referencia_entrega), '') is null then
    raise exception 'La referencia de entrega es obligatoria';
  end if;

  v_ahora := clock_timestamp();
  v_fecha_expiracion := v_ahora + interval '6 hours';
  if p_fecha_recojo <= v_ahora or p_fecha_recojo > v_fecha_expiracion then
    raise exception 'El recojo debe programarse dentro de las próximas 6 horas';
  end if;

  insert into public.pedidos(
    comprador_id, cantidad, monto_total, modalidad_entrega, referencia_entrega,
    clave_idempotencia, metodo_pago, fecha_recojo, fecha_expiracion, fecha_creacion
  ) values (
    p_comprador_id, p_cantidad, v_producto.precio_actual * p_cantidad, p_modalidad_entrega,
    nullif(trim(p_referencia_entrega), ''), p_clave_idempotencia, p_metodo_pago,
    p_fecha_recojo, v_fecha_expiracion, v_ahora
  ) returning * into v_pedido;

  insert into public.detalle_pedidos(
    pedido_id, producto_id, cantidad, precio_unitario, subtotal,
    precio_original_compra, peso_unidad_kg_compra, nombre_producto_compra
  ) values (
    v_pedido.id, v_producto.id, p_cantidad, v_producto.precio_actual,
    v_producto.precio_actual * p_cantidad, v_producto.precio_original,
    v_producto.peso_unidad_kg, v_producto.nombre
  );
  update public.productos set stock = stock - p_cantidad where id = v_producto.id;
  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values (v_producto.vendedor_id, 'Nuevo pedido recibido por ' || v_producto.nombre, '/mis-pedidos');
  return v_pedido;
end;
$$;

-- Compatibilidad temporal para llamadas de servicio antiguas: asigna efectivo
-- y un recojo dentro del plazo. El checkout actualizado envía ambos valores.
create function public.crear_pedido_transaccion(
  p_producto_id bigint,
  p_comprador_id uuid,
  p_cantidad int,
  p_modalidad_entrega text,
  p_referencia_entrega text,
  p_clave_idempotencia uuid
)
returns public.pedidos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype;
  v_detalle public.detalle_pedidos%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_comprador_id::text || p_clave_idempotencia::text, 0));
  select * into v_pedido from public.pedidos
  where comprador_id = p_comprador_id and clave_idempotencia = p_clave_idempotencia;
  if found then
    select * into v_detalle from public.detalle_pedidos where pedido_id = v_pedido.id;
    if v_detalle.producto_id <> p_producto_id or v_detalle.cantidad <> p_cantidad
       or v_pedido.modalidad_entrega is distinct from p_modalidad_entrega
       or v_pedido.referencia_entrega is distinct from nullif(trim(p_referencia_entrega), '') then
      raise exception 'La confirmación ya fue usada con otros datos';
    end if;
    return v_pedido;
  end if;

  return public.crear_pedido_transaccion(
    p_producto_id, p_comprador_id, p_cantidad, p_modalidad_entrega,
    p_referencia_entrega, p_clave_idempotencia, 'efectivo',
    clock_timestamp() + interval '1 hour'
  );
end;
$$;

create or replace function public.cancelar_pedido_transaccion(
  p_pedido_id bigint,
  p_comprador_id uuid,
  p_motivo text
)
returns public.pedidos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype;
  v_detalle public.detalle_pedidos%rowtype;
  v_vendedor_id uuid;
begin
  perform public.cancelar_pedido_por_vencimiento(p_pedido_id);
  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;
  if v_pedido.comprador_id <> p_comprador_id then raise exception 'Este pedido no te pertenece'; end if;
  if v_pedido.estado = 'cancelado' then return v_pedido; end if;
  if v_pedido.estado not in ('creado', 'preparando') then raise exception 'Este pedido ya no puede cancelarse'; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'El motivo de cancelación es obligatorio'; end if;

  select * into strict v_detalle from public.detalle_pedidos where pedido_id = v_pedido.id;
  update public.pedidos
  set estado = 'cancelado', motivo_cancelacion = trim(p_motivo), fecha_cancelacion = clock_timestamp()
  where id = v_pedido.id returning * into v_pedido;
  update public.productos set stock = stock + v_detalle.cantidad
  where id = v_detalle.producto_id returning vendedor_id into v_vendedor_id;
  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values (v_vendedor_id, 'Pedido N.° ' || v_pedido.id || ' cancelado por el comprador', '/mis-pedidos');
  return v_pedido;
end;
$$;

-- La transición a "entregado" representa que el comprador ya recogió el pedido;
-- se serializa con la cancelación para que no pueda confirmar un recojo vencido.
create or replace function public.cambiar_estado_pedido_transaccion(
  p_pedido_id bigint,
  p_actor_id uuid,
  p_rol text,
  p_estado text
)
returns public.pedidos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype;
  v_vendedor_id uuid;
begin
  perform public.cancelar_pedido_por_vencimiento(p_pedido_id);
  select * into v_pedido from public.pedidos where id = p_pedido_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;

  if v_pedido.estado = 'cancelado'
      and v_pedido.motivo_cancelacion like 'Cancelado automáticamente:%' then
    return v_pedido;
  end if;

  if not (
    (v_pedido.estado = 'creado' and p_estado = 'preparando') or
    (v_pedido.estado = 'preparando' and p_estado = 'listo_para_entrega') or
    (v_pedido.estado = 'listo_para_entrega' and p_estado = 'entregado') or
    (v_pedido.estado = 'entregado' and p_estado = 'completado')
  ) then raise exception 'No se puede pasar de % a %', v_pedido.estado, p_estado; end if;

  if p_estado = 'completado' then
    if p_rol <> 'comprador' or v_pedido.comprador_id <> p_actor_id then
      raise exception 'Solo el comprador del pedido puede confirmar la recepción';
    end if;
  else
    if p_rol <> 'vendedor' then raise exception 'Solo el vendedor puede avanzar este pedido'; end if;
    select pr.vendedor_id into v_vendedor_id
    from public.detalle_pedidos d join public.productos pr on pr.id = d.producto_id
    where d.pedido_id = v_pedido.id;
    if v_vendedor_id is distinct from p_actor_id then raise exception 'El pedido no pertenece a este vendedor'; end if;
  end if;

  update public.pedidos
  set estado = p_estado,
      fecha_finalizacion = case when p_estado = 'completado' then clock_timestamp() else fecha_finalizacion end
  where id = v_pedido.id
  returning * into v_pedido;
  return v_pedido;
end;
$$;

revoke all on function public.cancelar_pedido_por_vencimiento(bigint) from public, anon, authenticated;
revoke all on function public.expirar_pedidos_vencidos() from public, anon, authenticated;
revoke all on function public.crear_pedido_transaccion(bigint, uuid, int, text, text, uuid, text, timestamptz) from public, anon, authenticated;
revoke all on function public.crear_pedido_transaccion(bigint, uuid, int, text, text, uuid) from public, anon, authenticated;
revoke all on function public.cancelar_pedido_transaccion(bigint, uuid, text) from public, anon, authenticated;
revoke all on function public.cambiar_estado_pedido_transaccion(bigint, uuid, text, text) from public, anon, authenticated;
grant execute on function public.expirar_pedidos_vencidos() to service_role;
grant execute on function public.crear_pedido_transaccion(bigint, uuid, int, text, text, uuid, text, timestamptz) to service_role;
grant execute on function public.crear_pedido_transaccion(bigint, uuid, int, text, text, uuid) to service_role;
grant execute on function public.cancelar_pedido_transaccion(bigint, uuid, text) to service_role;
grant execute on function public.cambiar_estado_pedido_transaccion(bigint, uuid, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
