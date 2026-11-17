-- Ejecutar después de 007. Completa CU-09, CU-12, CU-15, CU-16, CU-20 y CU-21.
begin;

-- ============================================================
-- CU-15: Gestionar favoritos
-- ============================================================
create table public.favoritos (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  producto_id bigint not null references public.productos(id) on delete cascade,
  creado_en timestamptz not null default now(),
  constraint favorito_usuario_producto_unico unique (usuario_id, producto_id)
);

create index idx_favoritos_usuario on public.favoritos(usuario_id, creado_en desc);
create index idx_favoritos_producto on public.favoritos(producto_id);

alter table public.favoritos enable row level security;

create policy "Favoritos: cada usuario lee los suyos"
  on public.favoritos for select
  to authenticated
  using (auth.uid() = usuario_id);

revoke all on public.favoritos from public, anon, authenticated;
grant select on public.favoritos to authenticated;
grant all on public.favoritos to service_role;
grant usage, select on sequence public.favoritos_id_seq to service_role;

create or replace function public.agregar_favorito(
  p_usuario_id uuid,
  p_producto_id bigint
)
returns public.favoritos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_usuario public.perfiles%rowtype;
  v_producto public.productos%rowtype;
  v_favorito public.favoritos%rowtype;
begin
  select * into v_usuario from public.perfiles
    where id = p_usuario_id and activo = true for share;
  if not found or v_usuario.rol not in ('comprador', 'vendedor') then
    raise exception 'Se requiere una cuenta habilitada para gestionar favoritos';
  end if;

  select * into v_producto from public.productos
    where id = p_producto_id for share;
  if not found or v_producto.estado_publicacion <> 'publicado' then
    raise exception 'El producto no está disponible para guardarse en favoritos';
  end if;

  insert into public.favoritos(usuario_id, producto_id)
  values (p_usuario_id, p_producto_id)
  on conflict (usuario_id, producto_id)
  do update set usuario_id = excluded.usuario_id
  returning * into v_favorito;

  return v_favorito;
end;
$$;

create or replace function public.eliminar_favorito(
  p_usuario_id uuid,
  p_producto_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.favoritos
  where usuario_id = p_usuario_id and producto_id = p_producto_id;
  return found;
end;
$$;

-- ============================================================
-- CU-16: Contactar vendedor (Mensajería sobre productos)
-- ============================================================
create table public.mensajes_contacto (
  id bigint generated always as identity primary key,
  producto_id bigint not null references public.productos(id) on delete cascade,
  comprador_id uuid not null references public.perfiles(id) on delete cascade,
  vendedor_id uuid not null references public.perfiles(id) on delete cascade,
  remitente_id uuid not null references public.perfiles(id) on delete cascade,
  mensaje text not null check (length(trim(mensaje)) > 0 and length(mensaje) <= 1000),
  leido boolean not null default false,
  creado_en timestamptz not null default now()
);

create index idx_mensajes_comprador on public.mensajes_contacto(comprador_id, creado_en desc);
create index idx_mensajes_vendedor on public.mensajes_contacto(vendedor_id, creado_en desc);
create index idx_mensajes_producto on public.mensajes_contacto(producto_id, creado_en asc);

alter table public.mensajes_contacto enable row level security;

create policy "Mensajes: participantes leen"
  on public.mensajes_contacto for select
  to authenticated
  using (auth.uid() = comprador_id or auth.uid() = vendedor_id);

revoke all on public.mensajes_contacto from public, anon, authenticated;
grant select on public.mensajes_contacto to authenticated;
grant all on public.mensajes_contacto to service_role;
grant usage, select on sequence public.mensajes_contacto_id_seq to service_role;

create or replace function public.enviar_mensaje_contacto(
  p_remitente_id uuid,
  p_producto_id bigint,
  p_mensaje text,
  p_comprador_id uuid default null
)
returns public.mensajes_contacto
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_remitente public.perfiles%rowtype;
  v_producto public.productos%rowtype;
  v_comprador_id uuid;
  v_destinatario_id uuid;
  v_texto text;
  v_nuevo public.mensajes_contacto%rowtype;
begin
  select * into v_remitente from public.perfiles
    where id = p_remitente_id and activo = true for share;
  if not found or v_remitente.rol not in ('comprador', 'vendedor') then
    raise exception 'Se requiere una cuenta habilitada para enviar mensajes';
  end if;

  v_texto := nullif(trim(p_mensaje), '');
  if v_texto is null or length(v_texto) > 1000 then
    raise exception 'El mensaje es obligatorio y no puede superar 1000 caracteres';
  end if;

  select * into v_producto from public.productos
    where id = p_producto_id for share;
  if not found or v_producto.estado_publicacion <> 'publicado' then
    raise exception 'El producto no está disponible para consultas';
  end if;

  if p_remitente_id = v_producto.vendedor_id then
    if p_comprador_id is null or p_comprador_id = v_producto.vendedor_id then
      raise exception 'Indica el comprador al que deseas responder';
    end if;
    if not exists (select 1 from public.perfiles where id = p_comprador_id and activo = true) then
      raise exception 'El destinatario no está disponible';
    end if;
    v_comprador_id := p_comprador_id;
    v_destinatario_id := p_comprador_id;
  else
    v_comprador_id := p_remitente_id;
    v_destinatario_id := v_producto.vendedor_id;
  end if;

  insert into public.mensajes_contacto(
    producto_id, comprador_id, vendedor_id, remitente_id, mensaje
  ) values (
    p_producto_id, v_comprador_id, v_producto.vendedor_id, p_remitente_id, v_texto
  ) returning * into v_nuevo;

  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values (
    v_destinatario_id,
    'Nuevo mensaje de ' || v_remitente.nombre || ' sobre ' || v_producto.nombre,
    '/mensajes'
  );

  return v_nuevo;
end;
$$;

-- ============================================================
-- CU-20: Gestionar categorías (con auditoría administrativa)
-- ============================================================
alter table public.categorias
  add column if not exists descripcion text,
  add column if not exists creado_en timestamptz not null default now();

alter table public.auditoria_administrativa
  drop constraint if exists auditoria_administrativa_accion_check;
alter table public.auditoria_administrativa
  add constraint auditoria_administrativa_accion_check
  check (accion in (
    'suspender_cuenta', 'reactivar_cuenta',
    'retirar_publicacion_reportada', 'descartar_reporte_publicacion',
    'crear_categoria', 'actualizar_categoria', 'activar_categoria', 'desactivar_categoria'
  ));

alter table public.auditoria_administrativa
  drop constraint if exists auditoria_administrativa_objeto_tipo_check;
alter table public.auditoria_administrativa
  add constraint auditoria_administrativa_objeto_tipo_check
  check (objeto_tipo in ('cuenta', 'publicacion', 'categoria'));

create or replace function public.admin_crear_categoria(
  p_admin_id uuid,
  p_nombre text,
  p_descripcion text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_nombre text;
  v_descripcion text;
  v_categoria public.categorias%rowtype;
begin
  if not exists (select 1 from public.perfiles
      where id = p_admin_id and rol = 'administrador' and activo = true) then
    raise exception 'La acción requiere un administrador habilitado';
  end if;

  v_nombre := nullif(trim(p_nombre), '');
  if v_nombre is null or length(v_nombre) > 80 then
    raise exception 'El nombre de la categoría es obligatorio y admite hasta 80 caracteres';
  end if;

  v_descripcion := nullif(trim(p_descripcion), '');
  if v_descripcion is not null and length(v_descripcion) > 300 then
    raise exception 'La descripción de la categoría admite hasta 300 caracteres';
  end if;

  if exists (select 1 from public.categorias where lower(nombre) = lower(v_nombre)) then
    raise exception 'Ya existe una categoría con ese nombre';
  end if;

  insert into public.categorias(nombre, descripcion, activa)
  values (v_nombre, v_descripcion, true)
  returning * into v_categoria;

  insert into public.auditoria_administrativa(
    actor_id, accion, objeto_tipo, objeto_id, resultado, detalle
  ) values (
    p_admin_id, 'crear_categoria', 'categoria', v_categoria.id::text, 'completado',
    jsonb_build_object('nombre', v_categoria.nombre, 'activa', v_categoria.activa)
  );

  return jsonb_build_object(
    'id', v_categoria.id,
    'nombre', v_categoria.nombre,
    'descripcion', v_categoria.descripcion,
    'activa', v_categoria.activa,
    'creado_en', v_categoria.creado_en
  );
end;
$$;

create or replace function public.admin_actualizar_categoria(
  p_admin_id uuid,
  p_categoria_id bigint,
  p_nombre text default null,
  p_descripcion text default null,
  p_activa boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_categoria public.categorias%rowtype;
  v_nombre text;
  v_descripcion text;
  v_activa boolean;
  v_accion text;
begin
  if not exists (select 1 from public.perfiles
      where id = p_admin_id and rol = 'administrador' and activo = true) then
    raise exception 'La acción requiere un administrador habilitado';
  end if;

  select * into v_categoria from public.categorias
    where id = p_categoria_id for update;
  if not found then
    raise exception 'No se encontró la categoría';
  end if;

  v_nombre := coalesce(nullif(trim(p_nombre), ''), v_categoria.nombre);
  if length(v_nombre) > 80 then
    raise exception 'El nombre de la categoría admite hasta 80 caracteres';
  end if;

  if exists (
    select 1 from public.categorias
    where lower(nombre) = lower(v_nombre) and id <> p_categoria_id
  ) then
    raise exception 'Ya existe otra categoría con ese nombre';
  end if;

  v_descripcion := case
    when p_descripcion is null then v_categoria.descripcion
    else nullif(trim(p_descripcion), '')
  end;
  if v_descripcion is not null and length(v_descripcion) > 300 then
    raise exception 'La descripción de la categoría admite hasta 300 caracteres';
  end if;

  v_activa := coalesce(p_activa, v_categoria.activa);

  if v_activa is distinct from v_categoria.activa then
    v_accion := case when v_activa then 'activar_categoria' else 'desactivar_categoria' end;
  else
    v_accion := 'actualizar_categoria';
  end if;

  update public.categorias
  set nombre = v_nombre,
      descripcion = v_descripcion,
      activa = v_activa
  where id = p_categoria_id
  returning * into v_categoria;

  insert into public.auditoria_administrativa(
    actor_id, accion, objeto_tipo, objeto_id, resultado, detalle
  ) values (
    p_admin_id, v_accion, 'categoria', v_categoria.id::text, 'completado',
    jsonb_build_object('nombre', v_categoria.nombre, 'activa', v_categoria.activa)
  );

  return jsonb_build_object(
    'id', v_categoria.id,
    'nombre', v_categoria.nombre,
    'descripcion', v_categoria.descripcion,
    'activa', v_categoria.activa,
    'creado_en', v_categoria.creado_en
  );
end;
$$;

-- ============================================================
-- CU-21: Suscribirse a plan premium
-- ============================================================
create table public.suscripciones_premium (
  id bigint generated always as identity primary key,
  usuario_id uuid not null references public.perfiles(id) on delete cascade,
  plan text not null check (plan in ('mensual', 'trimestral', 'anual')),
  precio numeric(10,2) not null check (precio > 0),
  metodo_pago text not null check (metodo_pago in ('yape', 'plin', 'transferencia', 'efectivo')),
  estado text not null default 'activa'
    check (estado in ('activa', 'cancelada', 'vencida')),
  fecha_inicio timestamptz not null default now(),
  fecha_fin timestamptz not null,
  fecha_cancelacion timestamptz,
  creado_en timestamptz not null default now()
);

create index idx_suscripciones_usuario on public.suscripciones_premium(usuario_id, creado_en desc);

alter table public.suscripciones_premium enable row level security;

create policy "Suscripciones: cada usuario lee las suyas"
  on public.suscripciones_premium for select
  to authenticated
  using (auth.uid() = usuario_id);

revoke all on public.suscripciones_premium from public, anon, authenticated;
grant select on public.suscripciones_premium to authenticated;
grant all on public.suscripciones_premium to service_role;
grant usage, select on sequence public.suscripciones_premium_id_seq to service_role;

create or replace function public.suscribir_plan_premium(
  p_usuario_id uuid,
  p_plan text,
  p_metodo_pago text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_perfil public.perfiles%rowtype;
  v_precio numeric(10,2);
  v_duracion interval;
  v_suscripcion public.suscripciones_premium%rowtype;
begin
  select * into v_perfil from public.perfiles
    where id = p_usuario_id and activo = true for update;
  if not found or v_perfil.rol not in ('vendedor', 'comprador') then
    raise exception 'Se requiere una cuenta habilitada para suscribirse al Plan Premium';
  end if;

  if p_plan is null or p_plan not in ('mensual', 'trimestral', 'anual') then
    raise exception 'Selecciona un plan premium válido (mensual, trimestral o anual)';
  end if;

  if p_metodo_pago is null or p_metodo_pago not in ('yape', 'plin', 'transferencia', 'efectivo') then
    raise exception 'Selecciona un método de pago válido';
  end if;

  case p_plan
    when 'mensual' then
      v_precio := 19.90;
      v_duracion := interval '30 days';
    when 'trimestral' then
      v_precio := 49.90;
      v_duracion := interval '90 days';
    when 'anual' then
      v_precio := 159.90;
      v_duracion := interval '365 days';
  end case;

  update public.suscripciones_premium
  set estado = 'cancelada',
      fecha_cancelacion = clock_timestamp()
  where usuario_id = p_usuario_id and estado = 'activa';

  insert into public.suscripciones_premium(
    usuario_id, plan, precio, metodo_pago, estado, fecha_inicio, fecha_fin
  ) values (
    p_usuario_id, p_plan, v_precio, p_metodo_pago, 'activa',
    clock_timestamp(), clock_timestamp() + v_duracion
  ) returning * into v_suscripcion;

  update public.perfiles
  set plan_premium = true
  where id = p_usuario_id
  returning * into v_perfil;

  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values (
    p_usuario_id,
    'Tu suscripción al Plan Premium (' || p_plan || ') ha sido activada.',
    '/plan-premium'
  );

  return jsonb_build_object(
    'suscripcion', to_jsonb(v_suscripcion),
    'plan_premium', v_perfil.plan_premium
  );
end;
$$;

create or replace function public.cancelar_suscripcion_premium(
  p_usuario_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_perfil public.perfiles%rowtype;
  v_suscripcion public.suscripciones_premium%rowtype;
begin
  select * into v_perfil from public.perfiles
    where id = p_usuario_id for update;
  if not found then
    raise exception 'Cuenta no encontrada';
  end if;

  update public.suscripciones_premium
  set estado = 'cancelada',
      fecha_cancelacion = clock_timestamp()
  where usuario_id = p_usuario_id and estado = 'activa'
  returning * into v_suscripcion;

  update public.perfiles
  set plan_premium = false
  where id = p_usuario_id
  returning * into v_perfil;

  insert into public.notificaciones(usuario_id, mensaje, enlace_destino)
  values (
    p_usuario_id,
    'Tu suscripción al Plan Premium fue cancelada.',
    '/plan-premium'
  );

  return jsonb_build_object(
    'suscripcion', case when v_suscripcion.id is not null then to_jsonb(v_suscripcion) else null end,
    'plan_premium', v_perfil.plan_premium
  );
end;
$$;

-- ============================================================
-- CU-09: Estadísticas de ventas del vendedor
-- ============================================================
create or replace function public.estadisticas_ventas_vendedor(
  p_vendedor_id uuid,
  p_desde timestamptz default null,
  p_hasta timestamptz default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with pedidos_vendedor as (
    select
      p.id,
      p.estado,
      p.monto_total,
      p.fecha_creacion,
      p.fecha_finalizacion,
      d.producto_id,
      coalesce(d.nombre_producto_compra, pr.nombre) as producto_nombre,
      d.cantidad,
      d.precio_unitario,
      d.precio_original_compra,
      d.peso_unidad_kg_compra,
      c.puntaje
    from public.pedidos p
    join public.detalle_pedidos d on d.pedido_id = p.id
    join public.productos pr on pr.id = d.producto_id
    left join public.calificaciones c on c.pedido_id = p.id
    where pr.vendedor_id = p_vendedor_id
      and (p_desde is null or p.fecha_creacion >= p_desde)
      and (p_hasta is null or p.fecha_creacion <= p_hasta)
  ),
  por_producto as (
    select
      producto_id,
      max(producto_nombre) as nombre,
      count(*) as pedidos_completados,
      coalesce(sum(cantidad), 0)::bigint as unidades_vendidas,
      round(coalesce(sum(monto_total), 0), 2) as ingresos,
      round(coalesce(sum(cantidad * peso_unidad_kg_compra) filter (where peso_unidad_kg_compra is not null), 0), 3) as kilogramos
    from pedidos_vendedor
    where estado = 'completado'
    group by producto_id
    order by ingresos desc, unidades_vendidas desc
  )
  select jsonb_build_object(
    'pedidos_totales', count(*),
    'pedidos_completados', count(*) filter (where estado = 'completado'),
    'pedidos_activos', count(*) filter (where estado in ('creado', 'preparando', 'listo_para_entrega', 'entregado')),
    'pedidos_cancelados', count(*) filter (where estado = 'cancelado'),
    'ingresos_totales', round(coalesce(sum(monto_total) filter (where estado = 'completado'), 0), 2),
    'unidades_vendidas', coalesce(sum(cantidad) filter (where estado = 'completado'), 0)::bigint,
    'kilogramos_rescatados', round(coalesce(sum(cantidad * peso_unidad_kg_compra)
      filter (where estado = 'completado' and peso_unidad_kg_compra is not null), 0), 3),
    'ahorro_generado', round(coalesce(sum((precio_original_compra - precio_unitario) * cantidad)
      filter (where estado = 'completado' and precio_original_compra is not null), 0), 2),
    'calificacion_promedio', round(avg(puntaje)::numeric, 1),
    'total_calificaciones', count(puntaje),
    'productos', coalesce((select jsonb_agg(to_jsonb(por_producto)) from por_producto), '[]'::jsonb)
  )
  from pedidos_vendedor;
$$;

-- ============================================================
-- CU-12: Reporte detallado de impacto por rango de fechas y categoría
-- ============================================================
create or replace function public.reporte_impacto(
  p_desde timestamptz default null,
  p_hasta timestamptz default null
)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with pedidos_completados as (
    select
      p.id,
      p.fecha_creacion,
      p.fecha_finalizacion,
      p.monto_total,
      d.cantidad,
      d.peso_unidad_kg_compra,
      d.precio_original_compra,
      d.precio_unitario,
      cat.id as categoria_id,
      coalesce(cat.nombre, 'Sin categoría') as categoria_nombre
    from public.pedidos p
    join public.detalle_pedidos d on d.pedido_id = p.id
    left join public.productos pr on pr.id = d.producto_id
    left join public.categorias cat on cat.id = pr.categoria_id
    where p.estado = 'completado'
      and (p_desde is null or coalesce(p.fecha_finalizacion, p.fecha_creacion) >= p_desde)
      and (p_hasta is null or coalesce(p.fecha_finalizacion, p.fecha_creacion) <= p_hasta)
  ),
  por_categoria as (
    select
      categoria_id,
      categoria_nombre as categoria,
      count(distinct id) as pedidos_completados,
      coalesce(sum(cantidad), 0)::bigint as unidades_revalorizadas,
      round(coalesce(sum(cantidad * peso_unidad_kg_compra)
        filter (where peso_unidad_kg_compra is not null), 0), 3) as kilogramos_estimados,
      round(coalesce(sum((precio_original_compra - precio_unitario) * cantidad)
        filter (where precio_original_compra is not null), 0), 2) as ahorro_estimado
    from pedidos_completados
    group by categoria_id, categoria_nombre
    order by unidades_revalorizadas desc, categoria_nombre asc
  )
  select jsonb_build_object(
    'pedidos_completados', count(distinct id),
    'unidades_revalorizadas', coalesce(sum(cantidad), 0)::bigint,
    'kilogramos_estimados', round(coalesce(sum(cantidad * peso_unidad_kg_compra)
      filter (where peso_unidad_kg_compra is not null), 0), 3),
    'unidades_con_peso', coalesce(sum(cantidad)
      filter (where peso_unidad_kg_compra is not null), 0)::bigint,
    'unidades_peso_desconocido', coalesce(sum(cantidad)
      filter (where peso_unidad_kg_compra is null), 0)::bigint,
    'ahorro_estimado', round(coalesce(sum(
      (precio_original_compra - precio_unitario) * cantidad
    ) filter (where precio_original_compra is not null), 0), 2),
    'unidades_con_precio_historico', coalesce(sum(cantidad)
      filter (where precio_original_compra is not null), 0)::bigint,
    'unidades_precio_desconocido', coalesce(sum(cantidad)
      filter (where precio_original_compra is null), 0)::bigint,
    'por_categoria', coalesce((select jsonb_agg(to_jsonb(por_categoria)) from por_categoria), '[]'::jsonb)
  )
  from pedidos_completados;
$$;

revoke all on function public.agregar_favorito(uuid, bigint) from public, anon, authenticated;
revoke all on function public.eliminar_favorito(uuid, bigint) from public, anon, authenticated;
revoke all on function public.enviar_mensaje_contacto(uuid, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.admin_crear_categoria(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_actualizar_categoria(uuid, bigint, text, text, boolean) from public, anon, authenticated;
revoke all on function public.suscribir_plan_premium(uuid, text, text) from public, anon, authenticated;
revoke all on function public.cancelar_suscripcion_premium(uuid) from public, anon, authenticated;
revoke all on function public.estadisticas_ventas_vendedor(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.reporte_impacto(timestamptz, timestamptz) from public, anon, authenticated;

grant execute on function public.agregar_favorito(uuid, bigint) to service_role;
grant execute on function public.eliminar_favorito(uuid, bigint) to service_role;
grant execute on function public.enviar_mensaje_contacto(uuid, bigint, text, uuid) to service_role;
grant execute on function public.admin_crear_categoria(uuid, text, text) to service_role;
grant execute on function public.admin_actualizar_categoria(uuid, bigint, text, text, boolean) to service_role;
grant execute on function public.suscribir_plan_premium(uuid, text, text) to service_role;
grant execute on function public.cancelar_suscripcion_premium(uuid) to service_role;
grant execute on function public.estadisticas_ventas_vendedor(uuid, timestamptz, timestamptz) to service_role;
grant execute on function public.reporte_impacto(timestamptz, timestamptz) to service_role;

notify pgrst, 'reload schema';
commit;
