'use strict';
const { mapInventoryError } = require('./inventory-error');

// Conserva el mismo contrato que los repositorios PostgreSQL y Supabase.
function createPrismaProductRepository(prisma) {
  return {
    async list() {
      const rows = await prisma.product.findMany({ orderBy: [{ position: 'asc' }, { id: 'asc' }] });
      return rows.map(row => row.data);
    },
    async get(id) {
      const row = await prisma.product.findUnique({ where: { id } });
      return row?.data;
    },
    async create(product) {
      try {
        // Mantiene la misma asignación de posición que los repositorios existentes.
        const last = await prisma.product.aggregate({ _max: { position: true } });
        const row = await prisma.product.create({ data: { id: product.id, position: (last._max.position ?? -1) + 1, data: product } });
        return row.data;
      } catch (error) {
        if (error.code === 'P2002') { error.status = 409; error.message = 'El producto ya existe'; }
        throw error;
      }
    },
    async update(id, product) {
      // updateMany evita que una ausencia provoque una excepción P2025.
      const result = await prisma.product.updateMany({ where: { id }, data: { data: product } });
      return result.count ? product : undefined;
    },
    async remove(id) {
      const result = await prisma.product.deleteMany({ where: { id } });
      return result.count > 0;
    },
    async placeOrder(order) {
      try {
        const rows = await prisma.$queryRaw`
          SELECT public.nudo_place_order(${order.reference}::text, ${JSON.stringify(order.items)}::jsonb) AS result
        `;
        return rows[0]?.result;
      } catch (error) {
        throw mapInventoryError(error);
      }
    },
    async listInventoryMovements({ productId, limit, offset, from = null, to = null, type = null }) {
      try {
        return await prisma.$queryRaw`
          SELECT id::text AS id, product_id AS "productId", product_name AS "productName",
                 movement_type AS "movementType", quantity::integer AS quantity,
                 stock_before::integer AS "stockBefore", stock_after::integer AS "stockAfter",
                 reference, notes, to_jsonb(movement)->>'responsible' AS responsible, created_at AS "createdAt"
          FROM public.nudo_inventory_movements AS movement
          WHERE (${productId}::text IS NULL OR product_id = ${productId})
            AND (${from}::timestamptz IS NULL OR created_at >= ${from}::timestamptz)
            AND (${to}::timestamptz IS NULL OR created_at < ${to}::timestamptz)
            AND (${type}::text IS NULL OR movement_type = ${type})
          ORDER BY created_at DESC, id DESC
          LIMIT ${limit} OFFSET ${offset}
        `;
      } catch (error) {
        throw mapInventoryError(error);
      }
    },
    async receiveStock(receipt, responsible) {
      const receive = async client => {
        const rows = await client.$queryRaw`
          SELECT public.nudo_receive_stock(
            ${receipt.reference}::text, ${JSON.stringify(receipt.items)}::jsonb, ${receipt.notes}::text
          ) AS result
        `;
        return rows[0]?.result;
      };
      try {
        if (!responsible || !prisma.$transaction) return await receive(prisma);
        return await prisma.$transaction(async tx => {
          await tx.$queryRaw`SELECT set_config('nudo.inventory_responsible', ${responsible}, true)`;
          return receive(tx);
        });
      } catch (error) { throw mapInventoryError(error); }
    },
    async adjustStock(adjustment) {
      try {
        const rows = await prisma.$queryRaw`SELECT public.nudo_adjust_stock(
          ${adjustment.reference}, ${adjustment.productId}, ${adjustment.expectedStock}::integer,
          ${adjustment.stock}::integer, ${adjustment.notes}, ${adjustment.responsible}
        ) AS result`;
        return rows[0]?.result;
      } catch (error) {
        const detail = String(error.meta?.message || error.message);
        if (detail.includes('STALE_ADJUSTMENT_STOCK')) {
          throw Object.assign(new Error('El stock cambió. Actualiza la lista antes de ajustar.'), {status: 409});
        }
        if (detail.includes('ADJUSTMENT_REFERENCE_REUSED')) {
          throw Object.assign(new Error('La referencia ya se usó para otro ajuste.'), {status: 409});
        }
        throw mapInventoryError(error);
      }
    }
  };
}
module.exports = { createPrismaProductRepository };
