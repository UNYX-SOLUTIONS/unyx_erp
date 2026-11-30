-- Nuevo estado terminal para la máquina de estados de pedidos.
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
