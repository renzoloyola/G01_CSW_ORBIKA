-- Ejecutar después de 005. Agrega métricas históricas, reportes y gobernanza.
begin;

create table public.reportes_productos (
  id bigint generated always as identity primary key,
  producto_id bigint not null references public.productos(id),
  reportante_id uuid references public.perfiles(id) on delete set null,
  motivo text not null check (motivo in (
    'informacion_incorrecta', 'producto_no_disponible',
    'contenido_inapropiado', 'otro'
  )),
  descripcion text,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'atendido', 'descartado')),
  resolucion text,
  resuelto_por uuid,
  creado_en timestamptz not null default now(),
  fecha_resolucion timestamptz,
  constraint reporte_producto_por_usuario_unico unique (producto_id, reportante_id),
  constraint reporte_descripcion_largo check (descripcion is null or length(descripcion) <= 500),
  constraint reporte_resolucion_largo check (resolucion is null or length(resolucion) <= 500)
);

create index reportes_productos_estado_fecha
  on public.reportes_productos(estado, creado_en desc);
create index reportes_productos_producto
  on public.reportes_productos(producto_id);

-- El registro conserva el identificador del actor aunque su cuenta se elimine.
create table public.auditoria_administrativa (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  accion text not null check (accion in (
    'suspender_cuenta', 'reactivar_cuenta',
    'retirar_publicacion_reportada', 'descartar_reporte_publicacion'
  )),
  objeto_tipo text not null check (objeto_tipo in ('cuenta', 'publicacion')),
  objeto_id text not null,
  resultado text not null default 'completado'
    check (resultado in ('completado', 'sin_cambios')),
  detalle jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now()
);

create index auditoria_administrativa_fecha
  on public.auditoria_administrativa(creado_en desc);
create index auditoria_administrativa_objeto
  on public.auditoria_administrativa(objeto_tipo, objeto_id, creado_en desc);

alter table public.reportes_productos enable row level security;
alter table public.auditoria_administrativa enable row level security;
revoke all on public.reportes_productos from public, anon, authenticated;
revoke all on public.auditoria_administrativa from public, anon, authenticated;
grant all on public.reportes_productos to service_role;
grant all on public.auditoria_administrativa to service_role;
grant usage, select on sequence public.reportes_productos_id_seq to service_role;
grant usage, select on sequence public.auditoria_administrativa_id_seq to service_role;

create or replace function public.resumen_impacto()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with pedidos_completados as (
    select p.id, d.cantidad, d.peso_unidad_kg_compra,
      d.precio_original_compra, d.precio_unitario
    from public.pedidos p
    join public.detalle_pedidos d on d.pedido_id = p.id
    where p.estado = 'completado'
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
      filter (where precio_original_compra is null), 0)::bigint
  )
  from pedidos_completados;
$$;

create or replace function public.reportar_producto(
  p_reportante_id uuid,
  p_producto_id bigint,
  p_motivo text,
  p_descripcion text
)
returns public.reportes_productos
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reportante public.perfiles%rowtype;
  v_producto public.productos%rowtype;
  v_reporte public.reportes_productos%rowtype;
begin
  select * into v_reportante from public.perfiles
    where id = p_reportante_id and activo for share;
  if not found or v_reportante.rol not in ('comprador', 'vendedor') then
    raise exception 'Se requiere una cuenta habilitada para reportar';
  end if;
  if p_motivo is null or p_motivo not in ('informacion_incorrecta', 'producto_no_disponible',
      'contenido_inapropiado', 'otro') then
    raise exception 'Motivo de reporte inválido';
  end if;
  if p_descripcion is not null and length(p_descripcion) > 500 then
    raise exception 'La descripción del reporte supera 500 caracteres';
  end if;

  select * into v_producto from public.productos
    where id = p_producto_id for share;
  if not found or v_producto.estado_publicacion <> 'publicado' then
    raise exception 'La publicación ya no está disponible para reportar';
  end if;
  if v_producto.vendedor_id = p_reportante_id then
    raise exception 'No puedes reportar tu propia publicación';
  end if;

  insert into public.reportes_productos(producto_id, reportante_id, motivo, descripcion)
  values (p_producto_id, p_reportante_id, p_motivo, nullif(trim(p_descripcion), ''))
  returning * into v_reporte;
  return v_reporte;
end;
$$;

create or replace function public.admin_cambiar_estado_cuenta(
  p_admin_id uuid,
  p_cuenta_id uuid,
  p_activo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cuenta public.perfiles%rowtype;
  v_accion text;
begin
  if p_activo is null then raise exception 'Estado de cuenta inválido'; end if;
  if not exists (select 1 from public.perfiles
      where id = p_admin_id and rol = 'administrador' and activo) then
    raise exception 'La acción requiere un administrador habilitado';
  end if;
  if p_admin_id = p_cuenta_id then
    raise exception 'No puedes cambiar el estado de tu propia cuenta administrativa';
  end if;

  select * into v_cuenta from public.perfiles where id = p_cuenta_id for update;
  if not found then raise exception 'No se encontró la cuenta'; end if;
  if v_cuenta.rol not in ('comprador', 'vendedor') then
    raise exception 'Solo se pueden gestionar cuentas de compradores y vendedores';
  end if;

  v_accion := case when p_activo then 'reactivar_cuenta' else 'suspender_cuenta' end;
  if v_cuenta.activo is distinct from p_activo then
    update public.perfiles set activo = p_activo where id = p_cuenta_id
      returning * into v_cuenta;
    insert into public.auditoria_administrativa
      (actor_id, accion, objeto_tipo, objeto_id, resultado, detalle)
    values (p_admin_id, v_accion, 'cuenta', p_cuenta_id::text, 'completado',
      jsonb_build_object('activo_anterior', not p_activo, 'activo_nuevo', p_activo));
  else
    insert into public.auditoria_administrativa
      (actor_id, accion, objeto_tipo, objeto_id, resultado, detalle)
    values (p_admin_id, v_accion, 'cuenta', p_cuenta_id::text, 'sin_cambios',
      jsonb_build_object('activo_anterior', p_activo, 'activo_nuevo', p_activo));
  end if;

  return jsonb_build_object('id', v_cuenta.id, 'nombre', v_cuenta.nombre,
    'correo', v_cuenta.correo, 'rol', v_cuenta.rol, 'activo', v_cuenta.activo,
    'creado_en', v_cuenta.creado_en);
end;
$$;

create or replace function public.admin_moderar_reporte(
  p_admin_id uuid,
  p_reporte_id bigint,
  p_accion text,
  p_resolucion text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reporte public.reportes_productos%rowtype;
  v_producto public.productos%rowtype;
  v_estado_reporte text;
  v_accion_auditoria text;
begin
  if not exists (select 1 from public.perfiles
      where id = p_admin_id and rol = 'administrador' and activo) then
    raise exception 'La acción requiere un administrador habilitado';
  end if;
  if p_accion is null or p_accion not in ('retirar', 'descartar') then
    raise exception 'Acción de moderación inválida';
  end if;
  if p_resolucion is not null and length(p_resolucion) > 500 then
    raise exception 'La resolución supera 500 caracteres';
  end if;

  select * into v_reporte from public.reportes_productos
    where id = p_reporte_id for update;
  if not found then raise exception 'No se encontró el reporte'; end if;
  if v_reporte.estado <> 'pendiente' then
    raise exception 'El reporte ya fue atendido';
  end if;
  select * into v_producto from public.productos
    where id = v_reporte.producto_id for update;
  if not found then raise exception 'No se encontró la publicación'; end if;

  if p_accion = 'retirar' then
    update public.productos set estado_publicacion = 'retirado'
      where id = v_producto.id;
    v_estado_reporte := 'atendido';
    v_accion_auditoria := 'retirar_publicacion_reportada';
  else
    v_estado_reporte := 'descartado';
    v_accion_auditoria := 'descartar_reporte_publicacion';
  end if;

  update public.reportes_productos
  set estado = v_estado_reporte,
      resolucion = nullif(trim(p_resolucion), ''),
      resuelto_por = p_admin_id,
      fecha_resolucion = now()
  where id = v_reporte.id returning * into v_reporte;

  insert into public.auditoria_administrativa
    (actor_id, accion, objeto_tipo, objeto_id, resultado, detalle)
  values (p_admin_id, v_accion_auditoria, 'publicacion', v_producto.id::text,
    'completado', jsonb_build_object(
      'reporte_id', v_reporte.id,
      'estado_reporte', v_reporte.estado,
      'resolucion', v_reporte.resolucion
    ));

  return jsonb_build_object('id', v_reporte.id, 'producto_id', v_producto.id,
    'estado', v_reporte.estado, 'resolucion', v_reporte.resolucion,
    'fecha_resolucion', v_reporte.fecha_resolucion);
end;
$$;

revoke all on function public.resumen_impacto() from public, anon, authenticated;
revoke all on function public.reportar_producto(uuid, bigint, text, text)
  from public, anon, authenticated;
revoke all on function public.admin_cambiar_estado_cuenta(uuid, uuid, boolean)
  from public, anon, authenticated;
revoke all on function public.admin_moderar_reporte(uuid, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.resumen_impacto() to service_role;
grant execute on function public.reportar_producto(uuid, bigint, text, text) to service_role;
grant execute on function public.admin_cambiar_estado_cuenta(uuid, uuid, boolean) to service_role;
grant execute on function public.admin_moderar_reporte(uuid, bigint, text, text) to service_role;

notify pgrst, 'reload schema';
commit;
