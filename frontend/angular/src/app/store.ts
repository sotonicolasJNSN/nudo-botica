import { AfterViewInit, ApplicationRef, Component, ComponentRef, DestroyRef, ElementRef, EnvironmentInjector, createComponent, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Api, InventoryOrder, Product } from './api';
import { StoreScreen, StoreScreens } from './store-screens';
import { CheckoutScreen, CheckoutScreens } from './checkout-screens';

type Screen = StoreScreen | CheckoutScreen;

type CatalogState = 'api' | 'empty' | 'error';
interface StoreNavigation {
  current(): string;
  go(path: string, replace?: boolean): void;
}
interface StoreApi {
  loadCatalog(): Promise<CatalogState>;
  placeOrder(order: InventoryOrder): Promise<unknown>;
}
declare global {
  var NudoModel: { products: Product[]; categories: string[] };
  var mountNudoStore: (host: HTMLElement, api: StoreApi, navigation: StoreNavigation,
    signal: AbortSignal, draw: (screen?: Screen) => void) => Promise<(() => void) | undefined>;
}

@Component({selector: 'app-store', templateUrl: './store.html', host: {style: 'display: contents'}})
export class Store implements AfterViewInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly environment = inject(EnvironmentInjector);
  private readonly application = inject(ApplicationRef);
  private screen?: ComponentRef<StoreScreens | CheckoutScreens>;
  private render?: () => void;

  ngAfterViewInit(): void {
    const controller = new AbortController();
    this.destroy.onDestroy(() => { controller.abort(); this.draw(); });
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd), takeUntilDestroyed(this.destroy),
    ).subscribe(() => this.render?.());
    void globalThis.mountNudoStore(this.host, {
      loadCatalog: () => this.loadCatalog(),
      placeOrder: order => this.api.request('POST', '/api/orders', order),
    }, {
      current: () => this.router.url.replace(/^\//, ''),
      go: (path, replaceUrl) => { void this.router.navigateByUrl('/' + path, {replaceUrl}); },
    }, controller.signal, screen => this.draw(screen)).then(render => this.render = render).catch(() => {
      const status = this.host.querySelector('#catalog-status');
      if (status) status.textContent = 'No se pudo iniciar la tienda.';
    });
  }

  private draw(screen?: Screen): void {
    if (this.screen) {
      this.application.detachView(this.screen.hostView);
      this.screen.destroy();
      this.screen = undefined;
    }
    if (!screen) return;
    const main = this.host.querySelector('main');
    if (!main) return;
    const hostElement = document.createElement('nudo-store-screen');
    main.replaceChildren(hostElement);
    const type = screen.type === 'cart' || screen.type === 'contact' || screen.type === 'ticket' || screen.type === 'payment' ? CheckoutScreens : StoreScreens;
    const component = createComponent<StoreScreens | CheckoutScreens>(type, {hostElement, environmentInjector: this.environment});
    this.screen = component;
    this.application.attachView(component.hostView);
    component.setInput('state', screen);
    component.changeDetectorRef.detectChanges();
  }

  private async loadCatalog(): Promise<CatalogState> {
    let products: Product[];
    try {
      products = await this.api.request<Product[]>('GET', '/api/products');
      if (!Array.isArray(products) || !products.every(product => product &&
        ['id', 'name', 'category', 'description', 'label', 'size', 'art'].every(key =>
          typeof product[key as keyof Product] === 'string') &&
        Number.isSafeInteger(product.price) && product.price >= 0 &&
        (product.stock === undefined || (Number.isSafeInteger(product.stock) && product.stock >= 0)) &&
        Array.isArray(product.benefits) && Array.isArray(product.collections))) throw new Error();
    } catch {
      globalThis.NudoModel.products.splice(0);
      return 'error';
    }
    const model = globalThis.NudoModel;
    model.products.splice(0, model.products.length, ...products.map(product => ({
      ...product, stock: product.stock ?? 0,
    })));
    for (const category of ['Paquete de 12', 'Paquete de 24']) {
      if (products.some(product => product.category === category) && !model.categories.includes(category)) {
        model.categories.push(category);
      }
    }
    return products.length ? 'api' : 'empty';
  }
}
