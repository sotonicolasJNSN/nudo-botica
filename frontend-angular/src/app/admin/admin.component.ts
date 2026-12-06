import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  label: string;
  size: string;
  art: string;
  price: number;
  stock: number;
  benefits: string[];
  collections: string[];
}

interface Supplier {
  id: string;
  name: string;
}

interface ProductSupplier {
  productId: string;
  supplierId: string;
}

interface Movement {
  id: string;
  productId: string;
  productName: string;
  movementType: string;
  quantity: number;
  stockBefore: number;
  stockAfter: number;
  reference: string;
  notes: string;
  createdAt: string;
}

interface ProductDraft {
  name: string;
  category: string;
  size: string;
  price: string;
  stock: string;
  description: string;
  benefits: string;
  collections: string;
  supplierId: string;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin.component.html',
  styleUrl: './admin.component.css'
})
export class AdminComponent {
  readonly apiBase = location.hostname === 'sotonicolasjnsn.github.io'
    ? 'https://nudo-botica.onrender.com'
    : '';
  token = '';
  username = '';
  password = '';
  loginError = '';
  busy = false;
  notice = '';
  activeSection = 'dashboard';
  search = '';
  supplierFilter = '';
  kardexProductFilter = '';
  selectedProductId = '';
  supplierName = '';
  receiptProductId = '';
  receiptQuantity = '';
  receiptNotes = '';
  kardexStatus = '';
  productError = '';
  supplierError = '';
  receiptError = '';
  products: Product[] = [];
  suppliers: Supplier[] = [];
  links: ProductSupplier[] = [];
  movements: Movement[] = [];
  draft: ProductDraft = this.emptyDraft();
  private pendingReceiptReference = '';
  private pendingReceiptFingerprint = '';

  get filteredProducts(): Product[] {
    const query = this.search.trim().toLocaleLowerCase();
    return this.products.filter(product => {
      const matchesQuery = !query || [product.name, product.id, ...product.collections]
        .some(value => value.toLocaleLowerCase().includes(query));
      const matchesSupplier = !this.supplierFilter ||
        this.links.some(link => link.productId === product.id && link.supplierId === this.supplierFilter);
      return matchesQuery && matchesSupplier;
    });
  }

  get inventoryValueCents(): number {
    return this.products.reduce((total, product) => total + product.price * (product.stock || 0), 0);
  }

  get lowStockProducts(): Product[] {
    return this.products.filter(product => (product.stock ?? 0) < 5);
  }

  get purchaseUnits(): number {
    return this.movements.filter(item => item.movementType === 'purchase')
      .reduce((total, item) => total + item.quantity, 0);
  }

  get salesUnits(): number {
    return this.movements.filter(item => item.movementType === 'sale')
      .reduce((total, item) => total + item.quantity, 0);
  }

  get adjustmentUnits(): number {
    return this.movements.filter(item => item.movementType !== 'purchase' && item.movementType !== 'sale')
      .reduce((total, item) => total + item.stockAfter - item.stockBefore, 0);
  }

  async signIn(event: Event): Promise<void> {
    event.preventDefault();
    this.loginError = '';
    this.busy = true;
    try {
      const result = await this.request<{ token: string }>('/api/session', {
        method: 'POST',
        body: JSON.stringify({ username: this.username.trim(), password: this.password })
      }, false);
      this.token = result.token;
      this.password = '';
      this.notice = 'Sesión activa.';
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Sesión iniciada, pero no se pudieron cargar los datos: ${this.errorMessage(error)}`;
      }
    } catch (error) {
      this.loginError = this.errorMessage(error);
    } finally {
      this.busy = false;
    }
  }

  async refreshAll(): Promise<void> {
    const [products, suppliers, links] = await Promise.all([
      this.request<Product[]>('/api/products'),
      this.request<Supplier[]>('/api/suppliers'),
      this.request<ProductSupplier[]>('/api/product-suppliers')
    ]);
    this.products = products;
    this.suppliers = suppliers;
    this.links = links;
    if (!this.products.some(product => product.id === this.selectedProductId)) {
      this.selectedProductId = '';
      this.draft = this.emptyDraft();
    }
    await this.refreshMovements();
  }

  async refreshSafely(): Promise<void> {
    try {
      await this.refreshAll();
      this.notice = 'Lista actualizada.';
    } catch (error) {
      this.notice = `No se pudo actualizar la lista: ${this.errorMessage(error)}`;
    }
  }

  async refreshMovements(): Promise<void> {
    this.kardexStatus = '';
    try {
      const query = new URLSearchParams({ limit: '100' });
      if (this.kardexProductFilter) query.set('productId', this.kardexProductFilter);
      this.movements = await this.request<Movement[]>(`/api/admin/inventory-movements?${query}`);
      this.kardexStatus = `${this.movements.length} movimientos cargados.`;
    } catch (error) {
      this.kardexStatus = `No se pudo cargar el kardex: ${this.errorMessage(error)}`;
    }
  }

  startNewProduct(): void {
    this.selectedProductId = '';
    this.productError = '';
    this.draft = this.emptyDraft();
    this.activeSection = 'products';
  }

  editProduct(product: Product): void {
    this.selectedProductId = product.id;
    this.productError = '';
    this.draft = {
      name: product.name,
      category: product.category,
      size: product.size,
      price: (product.price / 100).toFixed(2),
      stock: String(product.stock ?? 0),
      description: product.description,
      benefits: product.benefits.join('\n'),
      collections: product.collections.join(', '),
      supplierId: this.links.find(link => link.productId === product.id)?.supplierId || ''
    };
    this.activeSection = 'products';
  }

  async saveProduct(event: Event): Promise<void> {
    event.preventDefault();
    this.productError = '';
    const priceText = String(this.draft.price).trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(priceText) || Number(priceText) > 100000) {
      this.productError = 'Escribe un precio válido en dólares, con hasta dos decimales.';
      return;
    }
    const stockText = String(this.draft.stock);
    if (!/^(0|[1-9]\d*)$/.test(stockText) || Number(stockText) > 1000000000) {
      this.productError = 'El stock debe ser un entero no negativo.';
      return;
    }
    if (!this.draft.supplierId) {
      this.productError = 'Selecciona un proveedor.';
      return;
    }
    const existing = this.products.find(product => product.id === this.selectedProductId);
    const name = this.draft.name.trim();
    const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/g, '') || 'producto';
    const product: Product = {
      id: existing?.id || `${slug}-${crypto.randomUUID().slice(0, 8)}`,
      name,
      category: this.draft.category.trim(),
      size: this.draft.size.trim(),
      price: Math.round(Number(priceText) * 100),
      stock: Number(stockText),
      description: this.draft.description.trim(),
      benefits: this.draft.benefits.split(/\r?\n/).map(value => value.trim()).filter(Boolean),
      collections: this.draft.collections.split(',').map(value => value.trim()).filter(Boolean),
      art: existing?.art || 'sage',
      label: existing?.label || name
    };
    this.busy = true;
    try {
      const isEditing = !!existing;
      const path = isEditing
        ? `/api/admin/products/${encodeURIComponent(product.id)}`
        : '/api/admin/products';
      await this.request<Product>(path, {
        method: isEditing ? 'PUT' : 'POST',
        body: JSON.stringify({ product, supplierId: this.draft.supplierId })
      });
      this.notice = isEditing ? 'Producto actualizado correctamente.' : 'Producto agregado correctamente.';
      this.selectedProductId = '';
      this.draft = this.emptyDraft();
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Producto guardado, pero no se pudo actualizar la lista: ${this.errorMessage(error)}`;
      }
    } catch (error) {
      this.productError = this.errorMessage(error);
    } finally {
      this.busy = false;
    }
  }

  async deleteProduct(product: Product): Promise<void> {
    if (!confirm(`¿Eliminar ${product.name}?`)) return;
    this.busy = true;
    this.productError = '';
    try {
      await this.request<void>(`/api/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      this.notice = 'Producto eliminado correctamente.';
      this.selectedProductId = '';
      this.draft = this.emptyDraft();
    } catch (error) {
      this.productError = this.errorMessage(error);
    } finally {
      this.busy = false;
    }
    if (!this.productError) {
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Producto eliminado, pero no se pudo actualizar la lista: ${this.errorMessage(error)}`;
      }
    }
  }

  async addSupplier(event: Event): Promise<void> {
    event.preventDefault();
    this.supplierError = '';
    this.busy = true;
    try {
      await this.request<Supplier>('/api/suppliers', {
        method: 'POST',
        body: JSON.stringify({ name: this.supplierName.trim() })
      });
      this.supplierName = '';
      this.notice = 'Proveedor agregado correctamente.';
    } catch (error) {
      this.supplierError = this.errorMessage(error);
    } finally {
      this.busy = false;
    }
    if (!this.supplierError) {
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Proveedor agregado, pero no se pudo actualizar la lista: ${this.errorMessage(error)}`;
      }
    }
  }

  async deleteSupplier(supplier: Supplier): Promise<void> {
    if (!confirm(`¿Eliminar el proveedor ${supplier.name}?`)) return;
    this.supplierError = '';
    this.busy = true;
    try {
      await this.request<void>(`/api/suppliers/${encodeURIComponent(supplier.id)}`, { method: 'DELETE' });
      this.notice = 'Proveedor eliminado correctamente.';
    } catch (error) {
      this.supplierError = this.errorMessage(error);
    } finally {
      this.busy = false;
    }
    if (!this.supplierError) {
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Proveedor eliminado, pero no se pudo actualizar la lista: ${this.errorMessage(error)}`;
      }
    }
  }

  async recordReceipt(event: Event): Promise<void> {
    event.preventDefault();
    this.receiptError = '';
    if (!this.receiptProductId) {
      this.receiptError = 'Selecciona el producto recibido.';
      return;
    }
    const quantityText = String(this.receiptQuantity);
    if (!/^[1-9]\d*$/.test(quantityText) || Number(quantityText) > 1000000000) {
      this.receiptError = 'La cantidad recibida debe ser un entero positivo.';
      return;
    }
    const fingerprint = JSON.stringify({
      productId: this.receiptProductId,
      quantity: Number(quantityText),
      notes: this.receiptNotes.trim()
    });
    if (!this.pendingReceiptReference || fingerprint !== this.pendingReceiptFingerprint) {
      this.pendingReceiptReference = `COMPRA-${crypto.randomUUID().toUpperCase()}`;
      this.pendingReceiptFingerprint = fingerprint;
    }
    this.busy = true;
    try {
      await this.request('/api/admin/inventory-receipts', {
        method: 'POST',
        body: JSON.stringify({
          reference: this.pendingReceiptReference,
          items: [{ id: this.receiptProductId, quantity: Number(quantityText) }],
          notes: this.receiptNotes.trim()
        })
      });
      this.pendingReceiptReference = '';
      this.pendingReceiptFingerprint = '';
      this.receiptProductId = '';
      this.receiptQuantity = '';
      this.receiptNotes = '';
      this.notice = 'Compra registrada y stock actualizado.';
    } catch (error) {
      this.receiptError = `No se pudo registrar la compra: ${this.errorMessage(error)}`;
    } finally {
      this.busy = false;
    }
    if (!this.receiptError) {
      try {
        await this.refreshAll();
      } catch (error) {
        this.notice = `Compra registrada, pero no se pudo actualizar el panel: ${this.errorMessage(error)}`;
      }
    }
  }

  async signOut(): Promise<void> {
    this.busy = true;
    try {
      await this.request<void>('/api/session', { method: 'DELETE' });
      this.token = '';
      this.products = [];
      this.suppliers = [];
      this.links = [];
      this.movements = [];
      this.notice = 'Sesión cerrada.';
    } catch (error) {
      this.notice = `No se pudo cerrar la sesión en el servidor: ${this.errorMessage(error)}`;
    } finally {
      this.busy = false;
    }
  }

  supplierFor(productId: string): string {
    const supplierId = this.links.find(link => link.productId === productId)?.supplierId;
    return this.suppliers.find(supplier => supplier.id === supplierId)?.name || 'Sin proveedor';
  }

  supplierProductCount(supplierId: string): number {
    return this.links.filter(link => link.supplierId === supplierId).length;
  }

  productCountForMovement(movement: Movement): string {
    if (movement.movementType === 'sale') return `-${movement.quantity}`;
    if (movement.movementType === 'purchase') return `+${movement.quantity}`;
    const sign = movement.stockAfter >= movement.stockBefore ? '+' : '-';
    return `${sign}${movement.quantity}`;
  }

  formatPrice(cents: number): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
  }

  private emptyDraft(): ProductDraft {
    return {
      name: '', category: '', size: '', price: '', stock: '0',
      description: '', benefits: '', collections: '', supplierId: ''
    };
  }

  private async request<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
    const response = await fetch(`${this.apiBase}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(authenticated && this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...options.headers
      }
    });
    if (response.status === 401 && this.token) {
      this.token = '';
      this.loginError = 'La sesión venció. Inicia sesión nuevamente.';
    }
    if (!response.ok) {
      let message = `Error HTTP ${response.status}`;
      try {
        const result = await response.json() as { error?: string };
        message = result.error || message;
      } catch {
        // Use the HTTP status when the server does not return a JSON error.
      }
      throw new Error(message);
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
  }
}
