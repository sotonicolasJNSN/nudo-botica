CREATE TABLE admin_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  permissions TEXT[] NOT NULL,
  CHECK (permissions <@ ARRAY['catalog', 'inventory', 'users']::TEXT[])
);
CREATE TABLE admin_user_roles (
  username TEXT NOT NULL REFERENCES admin_users(username) ON DELETE CASCADE,
  role_id TEXT NOT NULL REFERENCES admin_roles(id) ON DELETE CASCADE,
  PRIMARY KEY (username, role_id)
);
CREATE INDEX admin_user_roles_role_id_idx ON admin_user_roles(role_id);
ALTER TABLE admin_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_user_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON admin_roles, admin_user_roles FROM PUBLIC;
INSERT INTO admin_roles (id, name, permissions) VALUES
  ('administrador', 'Administrador', ARRAY['catalog', 'inventory', 'users']),
  ('catalogo', 'Catálogo', ARRAY['catalog']),
  ('inventario', 'Inventario', ARRAY['inventory']);
INSERT INTO admin_user_roles (username, role_id)
SELECT username, 'administrador' FROM admin_users;
