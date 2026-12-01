'use strict';
const { validate } = require('./product-service');
function invalid(message) { const error = Error(message); error.status = 400; return error; }
function createSupplierService(repository) {
  return {
    list: () => repository.list(),
    links: () => repository.links(),
    remove: id => repository.remove(id),
    create(input) {
      const name = typeof input?.name === 'string' ? input.name.trim() : '';
      if (!name || name.length > 120) throw invalid('Nombre de proveedor inválido');
      return repository.create(name);
    },
    saveProduct(body, id, context) {
      if (typeof body?.supplierId !== 'string' || !body.supplierId || body.supplierId.length > 80) throw invalid('Selecciona un proveedor');
      const product = validate(body.product, id);
      if (!id && context?.canWriteStock === false && product.stock !== 0) {
        const error = invalid('Tu sesión no puede asignar stock');
        error.status = 403;
        throw error;
      }
      return repository.saveProduct(product, body.supplierId, !id, context?.responsible);
    }
  };
}
module.exports = { createSupplierService };
