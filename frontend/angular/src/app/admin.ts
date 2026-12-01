import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Access } from './access';
import { Api, Product } from './api';

interface Supplier { id: string; name: string }
interface ProductSupplier { productId: string; supplierId: string }
interface Movement {
  createdAt: string;
  productName: string;
  movementType: 'purchase' | 'sale' | 'adjustment';
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  responsible?: string;
  reference?: string;
  notes?: string;
}

@Component({imports: [ReactiveFormsModule, RouterLink, Access], templateUrl: './admin.html'})
export class Admin {
  private readonly api = inject(Api);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly credentials = this.fb.group({username: '', password: ''});
  readonly supplierForm = this.fb.group({name: ''});
  readonly productForm = this.fb.group({
    supplier: '', name: '', category: '', size: '', price: this.fb.control<number | null>(null),
    stock: this.fb.control<number | null>(0), description: '', benefits: '', collections: '',
  });
  readonly receipt = this.fb.group({productId: '', quantity: this.fb.control<number | null>(null), notes: ''});
  readonly token = signal('');
  readonly permissions = signal<string[]>([]);
  readonly products = signal<Product[]>([]);
  readonly suppliers = signal<Supplier[]>([]);
  readonly links = signal<ProductSupplier[]>([]);
  readonly selected = signal('');
  readonly originalCategory = computed(() => {
    const category = this.products().find(product => product.id === this.selected())?.category;
    return category && !['Paquete de 12', 'Paquete de 24'].includes(category) ? category : '';
  });
  readonly status = signal('Sin sesión.');
  readonly supplierAddMessage = signal('');
  readonly supplierDeleteMessage = signal('');
  readonly productMessage = signal('');
  readonly kardexStatus = signal('');
  readonly kardexProduct = signal('');
  readonly filters = this.fb.group({from: '', to: '', type: ''});
  readonly adjustment = this.fb.group({productId: '', stock: this.fb.control<number | null>(null), notes: ''});
  readonly adjustmentBusy = signal(false);
  private pendingAdjustment?: { fingerprint: string; reference: string };
  readonly movements = signal<Movement[]>([]);
  readonly receiptBusy = signal(false);
  readonly typeLabel = { purchase: 'Compra / ingreso', sale: 'Venta', adjustment: 'Ajuste' };
  readonly totals = computed(() => this.movements().reduce((totals, movement) => {
    if (movement.movementType === 'purchase') totals.purchases += Number(movement.quantity);
    else if (movement.movementType === 'sale') totals.sales += Number(movement.quantity);
    else totals.adjustments += movement.stockAfter - movement.stockBefore;
    return totals;
  }, {purchases: 0, sales: 0, adjustments: 0}));
  private pendingReceipt?: { fingerprint: string; reference: string };
  private kardexRequest = 0;

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    try {
      return await this.api.request<T>(method, path, body, this.token());
    } catch (error) {
      if ((error as {status?: number}).status === 401) this.token.set('');
      throw error;
    }
  }

  async login(): Promise<void> {
    if (this.credentials.invalid) return;
    const {username, password} = this.credentials.getRawValue();
    try {
      const session = await this.request<{token: string; permissions?: string[]}>('POST', '/api/session', {username: username.trim(), password});
      this.permissions.set(session.permissions ?? ['catalog', 'inventory']);
      this.token.set(session.token);
      this.credentials.reset();
      await this.load();
      this.status.set('Sesión activa.');
    } catch (error) { this.status.set((error as Error).message); }
  }

  async logout(): Promise<void> {
    try {
      await this.request('DELETE', '/api/session');
      this.token.set('');
      this.selected.set('');
      this.status.set('Sesión cerrada.');
    } catch (error) { this.status.set((error as Error).message); }
  }

  private async load(): Promise<void> {
    const [products, suppliers, links] = await Promise.all([
      this.request<Product[]>('GET', '/api/products'),
      this.permissions().includes('catalog') ? this.request<Supplier[]>('GET', '/api/suppliers') : [],
      this.permissions().includes('catalog') ? this.request<ProductSupplier[]>('GET', '/api/product-suppliers') : [],
    ]);
    this.products.set(products);
    this.suppliers.set(suppliers);
    this.links.set(links);
    this.setProduct(products.find(product => product.id === this.selected()));
    if (!products.some(product => product.id === this.kardexProduct())) this.kardexProduct.set('');
    if (this.permissions().includes('inventory')) await this.kardex();
  }

  async refresh(): Promise<void> {
    try { await this.load(); this.status.set('Lista actualizada.'); }
    catch (error) { this.status.set((error as Error).message); }
  }

  choose(id: string): void {
    this.productMessage.set('');
    this.setProduct(this.products().find(product => product.id === id));
  }

  private setProduct(product?: Product): void {
    this.selected.set(product?.id ?? '');
    this.productForm.reset({
      supplier: this.links().find(link => link.productId === product?.id)?.supplierId ?? '',
      name: product?.name ?? '', category: product?.category ?? '', size: product?.size ?? '',
      price: product ? product.price / 100 : null, stock: product?.stock ?? 0,
      description: product?.description ?? '', benefits: product?.benefits.join('\n') ?? '',
      collections: product?.collections.join(', ') ?? '',
    });
  }

  async saveProduct(): Promise<void> {
    if (this.productForm.invalid) {
      this.productMessage.set('Revisa los campos obligatorios del producto.');
      return;
    }
    const fields = this.productForm.getRawValue();
    const name = fields.name.trim();
    const cents = Math.round(Number(fields.price) * 100);
    if (fields.price === null || !/^\d+(?:\.\d{1,2})?$/.test(String(fields.price)) || fields.price > 100000) {
      this.productMessage.set('Escribe un precio válido con hasta dos decimales.');
      return;
    }
    if (fields.stock === null || !Number.isInteger(fields.stock) || fields.stock < 0 || fields.stock > 1000000000) {
      this.productMessage.set('El stock debe ser un entero no negativo.');
      return;
    }
    const existing = this.products().find(product => product.id === this.selected());
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '') || 'producto';
    const product: Product = {
      id: existing?.id ?? slug + '-' + crypto.randomUUID().slice(0, 8),
      name, category: fields.category, size: fields.size.trim(), description: fields.description.trim(),
      label: existing?.label ?? name, art: existing?.art ?? 'sage', price: cents, stock: fields.stock,
      benefits: fields.benefits.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
      collections: fields.collections.split(',').map(value => value.trim()).filter(Boolean),
    };
    try {
      const path = '/api/admin/products' + (existing ? '/' + encodeURIComponent(existing.id) : '');
      await this.request(existing ? 'PUT' : 'POST', path, {product, supplierId: fields.supplier});
      if (!existing) this.setProduct();
    } catch (error) { this.productMessage.set((error as Error).message); return; }
    await this.afterWrite(this.productMessage, existing ? 'Producto actualizado correctamente.' : 'Producto agregado correctamente.');
  }

  async removeProduct(): Promise<void> {
    const id = this.selected();
    if (!id || !confirm('¿Eliminar ' + id + '?')) return;
    try { await this.request('DELETE', '/api/products/' + encodeURIComponent(id)); }
    catch (error) { this.productMessage.set((error as Error).message); return; }
    this.setProduct();
    await this.afterWrite(this.productMessage, 'Producto eliminado correctamente.');
  }

  async addSupplier(): Promise<void> {
    const name = this.supplierForm.controls.name.value.trim();
    if (!name) { this.supplierAddMessage.set('Escribe el nombre del proveedor.'); return; }
    try { await this.request('POST', '/api/suppliers', {name}); }
    catch (error) { this.supplierAddMessage.set((error as Error).message); return; }
    this.supplierForm.reset();
    await this.afterWrite(this.supplierAddMessage, 'Proveedor agregado correctamente.');
  }

  async removeSupplier(id: string): Promise<void> {
    if (!id) { this.supplierDeleteMessage.set('Selecciona un proveedor.'); return; }
    if (!confirm('¿Eliminar el proveedor seleccionado?')) return;
    try { await this.request('DELETE', '/api/suppliers/' + encodeURIComponent(id)); }
    catch (error) { this.supplierDeleteMessage.set((error as Error).message); return; }
    await this.afterWrite(this.supplierDeleteMessage, 'Proveedor eliminado correctamente.');
  }

  private async afterWrite(message: ReturnType<typeof signal<string>>, success: string): Promise<void> {
    try { await this.load(); message.set(success); }
    catch { message.set(success + ' No se pudo actualizar la lista.'); }
  }

  filterKardex(id: string): void {
    this.kardexProduct.set(id);
    void this.kardex();
  }

  async kardex(): Promise<void> {
    const request = ++this.kardexRequest;
    const query = new URLSearchParams({limit: '100'});
    if (this.kardexProduct()) query.set('productId', this.kardexProduct());
    for (const [field, value] of Object.entries(this.filters.getRawValue())) if (value) query.set(field, value);
    try {
      const movements = await this.request<Movement[]>('GET', '/api/admin/inventory-movements?' + query);
      if (request !== this.kardexRequest) return;
      this.movements.set(movements);
      this.kardexStatus.set(movements.length ? movements.length + ' movimientos cargados.' : 'Aún no hay movimientos de inventario.');
    } catch (error) {
      if (request === this.kardexRequest) this.kardexStatus.set('No se pudo cargar el kardex: ' + (error as Error).message);
    }
  }

  formatDate(value: string): string {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('es-EC');
  }

  async adjust(): Promise<void> {
    if (this.adjustmentBusy()) return;
    const {productId, stock, notes} = this.adjustment.getRawValue();
    const product = this.products().find(item => item.id === productId);
    if (!product || stock === null || !Number.isInteger(stock) || stock < 0 || stock > 1000000000 ||
        stock === (product.stock ?? 0) || !notes.trim()) {
      this.kardexStatus.set('Selecciona el producto, el nuevo stock y el motivo del ajuste.');
      return;
    }
    const payload = {productId, expectedStock: product.stock ?? 0, stock, notes: notes.trim()};
    const fingerprint = JSON.stringify(payload);
    if (this.pendingAdjustment?.fingerprint !== fingerprint) {
      this.pendingAdjustment = {fingerprint, reference: 'AJUSTE-' + crypto.randomUUID().toUpperCase()};
    }
    this.adjustmentBusy.set(true);
    try {
      await this.request('POST', '/api/admin/inventory-adjustments', {...payload, reference: this.pendingAdjustment.reference});
      this.pendingAdjustment = undefined;
      this.adjustment.reset();
      await this.afterWrite(this.kardexStatus, 'Ajuste registrado y stock actualizado.');
    } catch (error) { this.kardexStatus.set((error as Error).message); }
    finally { this.adjustmentBusy.set(false); }
  }

  async receive(): Promise<void> {
    if (this.receiptBusy()) return;
    const {productId, quantity, notes} = this.receipt.getRawValue();
    if (!productId || quantity === null || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000000000) {
      this.kardexStatus.set('Selecciona un producto y escribe una cantidad entera positiva.');
      return;
    }
    const payload = {items: [{id: productId, quantity}], notes: notes.trim()};
    const fingerprint = JSON.stringify(payload);
    if (this.pendingReceipt?.fingerprint !== fingerprint) {
      this.pendingReceipt = {fingerprint, reference: 'COMPRA-' + crypto.randomUUID().toUpperCase()};
    }
    this.receiptBusy.set(true);
    try {
      await this.request('POST', '/api/admin/inventory-receipts', {...payload, reference: this.pendingReceipt.reference});
      this.pendingReceipt = undefined;
      this.receipt.reset();
      await this.afterWrite(this.kardexStatus, 'Compra registrada y stock actualizado.');
    } catch (error) { this.kardexStatus.set((error as Error).message); }
    finally { this.receiptBusy.set(false); }
  }
}
