'use strict';
const { randomUUID } = require('node:crypto');
const { hashPassword } = require('./admin-user-repository');

const permissions = Object.freeze(['catalog', 'inventory', 'users']);
const fail = (status, message) => Object.assign(new Error(message), { status });
const validList = (value, allowed) => Array.isArray(value) && value.length <= 100 && value.every(allowed);

function createAccessRepository(prisma) {
  return {
    async permissionsFor(username) {
      const rows = await prisma.$queryRaw`SELECT DISTINCT unnest(r.permissions) AS permission
        FROM admin_user_roles ur JOIN admin_roles r ON r.id = ur.role_id WHERE ur.username = ${username}`;
      return rows.map(row => row.permission);
    },
    async list() {
      const [users, roles, assignments] = await Promise.all([
        prisma.$queryRaw`SELECT username FROM admin_users ORDER BY username`,
        prisma.$queryRaw`SELECT id, name, permissions FROM admin_roles ORDER BY name`,
        prisma.$queryRaw`SELECT username, role_id AS "roleId" FROM admin_user_roles ORDER BY username, role_id`,
      ]);
      return { users, roles, assignments };
    },
    async createUser(body) {
      const { username, password } = body || {};
      if (typeof username !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(username) ||
          typeof password !== 'string' || password.length < 14 || password.length > 500) {
        throw fail(400, 'El usuario debe ser válido y la contraseña debe tener entre 14 y 500 caracteres');
      }
      const passwordHash = await hashPassword(password);
      const count = await prisma.$executeRaw`INSERT INTO admin_users (username, password_hash)
        VALUES (${username}, ${passwordHash}) ON CONFLICT (username) DO NOTHING`;
      if (!count) throw fail(409, 'El usuario ya existe');
      return { username };
    },
    async createRole(body) {
      const { name, permissions: requested } = body || {};
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 ||
          !validList(requested, permission => permissions.includes(permission)) || !requested.length) {
        throw fail(400, 'Escribe el nombre del rol y selecciona sus permisos');
      }
      const id = randomUUID();
      const rolePermissions = [...new Set(requested)];
      const cleanName = name.trim();
      const count = await prisma.$executeRaw`INSERT INTO admin_roles (id, name, permissions)
        VALUES (${id}, ${cleanName}, ${rolePermissions}::TEXT[]) ON CONFLICT (name) DO NOTHING`;
      if (!count) throw fail(409, 'Ya existe un rol con ese nombre');
      return { id, name: cleanName, permissions: rolePermissions };
    },
    async assign(username, roleIds) {
      if (typeof username !== 'string' || username.length > 80 || !validList(roleIds,
          id => typeof id === 'string' && id.length <= 80)) throw fail(400, 'Asignaciones inválidas');
      return prisma.$transaction(async tx => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(80412433)`;
        const users = await tx.$queryRaw`SELECT username FROM admin_users WHERE username = ${username} FOR UPDATE`;
        if (!users.length) throw fail(404, 'Usuario no encontrado');
        const unique = [...new Set(roleIds)];
        const roles = await tx.$queryRaw`SELECT id FROM admin_roles WHERE id = ANY(${unique}::TEXT[])`;
        if (roles.length !== unique.length) throw fail(400, 'Uno de los roles ya no existe');
        await tx.$executeRaw`DELETE FROM admin_user_roles WHERE username = ${username}`;
        await tx.$executeRaw`INSERT INTO admin_user_roles (username, role_id)
          SELECT ${username}, id FROM unnest(${unique}::TEXT[]) AS t(id)`;
        const admin = await tx.$queryRaw`SELECT 1 FROM admin_user_roles ur JOIN admin_roles r ON r.id = ur.role_id
          WHERE 'users' = ANY(r.permissions) LIMIT 1`;
        if (!admin.length) throw fail(409, 'Debe quedar al menos un usuario con permiso de administrar accesos');
        return { username, roleIds: unique };
      });
    },
  };
}

module.exports = { createAccessRepository, permissions };
