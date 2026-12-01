'use strict';
function createInventoryController(service) {
  return {
    async listMovements(req, res) {
      return res.json(await service.listMovements(req.query));
    },
    async adjustStock(req, res) {
      return res.status(201).json(await service.adjustStock(req.body, req.adminUsername || 'administración'));
    },
    async receiveStock(req, res) {
      return res.status(201).json(await service.receiveStock(req.body, req.adminUsername || 'administración'));
    }
  };
}
module.exports = { createInventoryController };
