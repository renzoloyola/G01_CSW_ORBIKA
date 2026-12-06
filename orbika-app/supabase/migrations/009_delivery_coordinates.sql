begin;

alter table public.perfiles
  add column ubicacion_latitud double precision,
  add column ubicacion_longitud double precision,
  add constraint perfil_ubicacion_coordenadas_validas check (
    (ubicacion_latitud is null) = (ubicacion_longitud is null)
    and (ubicacion_latitud is null or (
      ubicacion_latitud between -90 and 90
      and ubicacion_longitud between -180 and 180
    ))
  );

alter table public.pedidos
  add column origen_latitud double precision,
  add column origen_longitud double precision,
  add column destino_latitud double precision,
  add column destino_longitud double precision,
  add column mapa_consentido_at timestamptz,
  add constraint pedido_origen_coordenadas_validas check (
    (origen_latitud is null) = (origen_longitud is null)
    and (origen_latitud is null or (
      origen_latitud between -90 and 90
      and origen_longitud between -180 and 180
    ))
  ),
  add constraint pedido_destino_coordenadas_validas check (
    (destino_latitud is null) = (destino_longitud is null)
    and (destino_latitud is null or (
      destino_latitud between -90 and 90
      and destino_longitud between -180 and 180
    ))
  );

create function public.crear_pedido_transaccion_con_ruta(
  p_producto_id bigint,
  p_comprador_id uuid,
  p_cantidad int,
  p_modalidad_entrega text,
  p_referencia_entrega text,
  p_clave_idempotencia uuid,
  p_metodo_pago text,
  p_fecha_recojo timestamptz,
  p_destino_latitud double precision,
  p_destino_longitud double precision,
  p_acepta_servicio_mapa boolean
)
returns public.pedidos
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pedido public.pedidos%rowtype;
  v_origen_latitud double precision;
  v_origen_longitud double precision;
begin
  if p_acepta_servicio_mapa is distinct from true then
    raise exception 'Debes aceptar el uso de servicios externos de mapas para calcular la ruta';
  end if;
  if p_modalidad_entrega is distinct from 'coordinada' then
    raise exception 'La ruta solo está disponible para entregas coordinadas';
  end if;
  if p_destino_latitud is null or p_destino_longitud is null
      or not (p_destino_latitud between -90 and 90)
      or not (p_destino_longitud between -180 and 180) then
    raise exception 'La ubicación de entrega no es válida';
  end if;

  v_pedido := public.crear_pedido_transaccion(
    p_producto_id, p_comprador_id, p_cantidad, p_modalidad_entrega,
    p_referencia_entrega, p_clave_idempotencia, p_metodo_pago, p_fecha_recojo
  );

  if v_pedido.destino_latitud is not null then
    if v_pedido.destino_latitud is distinct from p_destino_latitud
        or v_pedido.destino_longitud is distinct from p_destino_longitud then
      raise exception 'La confirmación ya fue usada con otros datos';
    end if;
    if v_pedido.mapa_consentido_at is null then
      update public.pedidos
      set mapa_consentido_at = clock_timestamp()
      where id = v_pedido.id
      returning * into v_pedido;
    end if;
    return v_pedido;
  end if;

  select perfil.ubicacion_latitud, perfil.ubicacion_longitud
  into v_origen_latitud, v_origen_longitud
  from public.productos producto
  join public.perfiles perfil on perfil.id = producto.vendedor_id
  where producto.id = p_producto_id
  for share of perfil;

  if v_origen_latitud is null or v_origen_longitud is null then
    raise exception 'El negocio aún no ha confirmado su ubicación para entregas';
  end if;

  update public.pedidos
  set origen_latitud = v_origen_latitud,
      origen_longitud = v_origen_longitud,
      destino_latitud = p_destino_latitud,
      destino_longitud = p_destino_longitud,
      mapa_consentido_at = clock_timestamp()
  where id = v_pedido.id
  returning * into v_pedido;

  return v_pedido;
end;
$$;

revoke all on function public.crear_pedido_transaccion_con_ruta(
  bigint, uuid, int, text, text, uuid, text, timestamptz, double precision, double precision, boolean
) from public, anon, authenticated;
grant execute on function public.crear_pedido_transaccion_con_ruta(
  bigint, uuid, int, text, text, uuid, text, timestamptz, double precision, double precision, boolean
) to service_role;

notify pgrst, 'reload schema';
commit;
