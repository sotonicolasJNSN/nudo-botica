import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Api } from './api';

interface Role { id: string; name: string; permissions: string[] }
interface Membership { username: string; roleId: string }
interface AccessData { users: {username: string}[]; roles: Role[]; assignments: Membership[] }

@Component({selector: 'app-access', imports: [ReactiveFormsModule], templateUrl: './access.html'})
export class Access {
  readonly token = input.required<string>();
  private readonly api = inject(Api);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly users = signal<AccessData['users']>([]);
  readonly roles = signal<Role[]>([]);
  readonly assigned = signal<Membership[]>([]);
  readonly selection = signal<string[]>([]);
  readonly username = signal('');
  readonly message = signal('');
  readonly userForm = this.fb.group({username: '', password: ''});
  readonly roleForm = this.fb.group({name: '', catalog: false, inventory: false, users: false});

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    try {
      const data = await this.api.request<AccessData>('GET', '/api/admin/access', undefined, this.token());
      this.users.set(data.users);
      this.roles.set(data.roles);
      this.assigned.set(data.assignments);
      this.select(this.username());
    } catch (error) { this.message.set((error as Error).message); }
  }

  select(username: string): void {
    this.username.set(username);
    this.selection.set(this.assigned().filter(item => item.username === username).map(item => item.roleId));
  }

  toggle(id: string, enabled: boolean): void {
    this.selection.update(ids => enabled ? [...ids, id] : ids.filter(value => value !== id));
  }

  async createUser(): Promise<void> {
    if (this.userForm.invalid) return;
    if (await this.save('POST', '/api/admin/users', this.userForm.getRawValue(), 'Usuario creado.')) this.userForm.reset();
  }

  async createRole(): Promise<void> {
    if (this.roleForm.invalid) return;
    const {name, ...grants} = this.roleForm.getRawValue();
    const permissions = Object.entries(grants).filter(([, enabled]) => enabled).map(([permission]) => permission);
    if (await this.save('POST', '/api/admin/roles', {name, permissions}, 'Rol creado.')) this.roleForm.reset();
  }

  async assign(): Promise<void> {
    if (!this.username()) return;
    await this.save('PUT', '/api/admin/users/' + encodeURIComponent(this.username()) + '/roles', {
      roleIds: this.selection(),
    }, 'Asignaciones guardadas.');
  }

  private async save(method: string, path: string, body: unknown, success: string): Promise<boolean> {
    try {
      await this.api.request(method, path, body, this.token());
      this.message.set(success);
      await this.load();
      return true;
    } catch (error) { this.message.set((error as Error).message); return false; }
  }
}
