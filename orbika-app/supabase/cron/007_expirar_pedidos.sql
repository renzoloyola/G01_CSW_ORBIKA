-- Ejecutar después de aplicar migrations/007_pickup_payment_expiry.sql.
-- Habilita Supabase Cron/pg_cron para que la cancelación ocurra aunque nadie
-- tenga abierta la aplicación. La llamada es idempotente por nombre de trabajo.
select cron.schedule(
  'orbika-expirar-pedidos-vencidos',
  '* * * * *',
  'select public.expirar_pedidos_vencidos()'
);
