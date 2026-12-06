import { AdminComponent } from './admin.component';

describe('AdminComponent', () => {
  it('calculates USD inventory value and flags stock strictly below five', () => {
    const component = new AdminComponent();
    component.products = [
      { id: 'one', name: 'Uno', category: '', description: '', label: '', size: '', art: '', price: 1250, stock: 4, benefits: [], collections: [] },
      { id: 'two', name: 'Dos', category: '', description: '', label: '', size: '', art: '', price: 500, stock: 5, benefits: [], collections: [] }
    ];

    expect(component.inventoryValueCents).toBe(7500);
    expect(component.formatPrice(component.inventoryValueCents)).toBe('$75.00');
    expect(component.lowStockProducts.map(product => product.id)).toEqual(['one']);
  });

  it('filters catalog results by text and supplier', () => {
    const component = new AdminComponent();
    component.products = [
      { id: 'shampoo', name: 'Shampoo suave', category: '', description: '', label: '', size: '', art: '', price: 100, stock: 8, benefits: [], collections: ['diario'] },
      { id: 'crema', name: 'Crema', category: '', description: '', label: '', size: '', art: '', price: 200, stock: 3, benefits: [], collections: [] }
    ];
    component.links = [
      { productId: 'shampoo', supplierId: 'supplier-a' },
      { productId: 'crema', supplierId: 'supplier-b' }
    ];
    component.search = 'shampoo';
    component.supplierFilter = 'supplier-a';

    expect(component.filteredProducts.map(product => product.id)).toEqual(['shampoo']);
  });
});
