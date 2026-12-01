import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product } from './api';

declare global { var NudoProductImages: Set<string>; }

export interface CatalogSection {
  title: string;
  id: string;
  items: Product[];
  preview: boolean;
  categoryIndex?: number;
}

export type StoreScreen = {
  type: 'home'; sections: CatalogSection[]; featured: Product[];
} | {
  type: 'catalog' | 'search'; title: string; description?: string; sections: CatalogSection[];
  other?: CatalogSection[]; empty?: boolean; hasFilters?: boolean;
  categories: string[]; prices: Option[]; sorts: Option[];
  filters: {category: string; price: string; sort: string};
} | {
  type: 'detail'; product: Product; related: Product[];
};
interface Option { value: string; label: string }

const formatter = new Intl.NumberFormat('es-EC', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const money = (cents: number): string => '$' + formatter.format(cents / 100);

@Component({selector: 'nudo-product-art', templateUrl: './nudo-product-art.html', host: {style: 'display: contents'}})
export class ProductArt {
  readonly product = input.required<Product>();
  readonly priority = input(false);
  hasImage(): boolean { return globalThis.NudoProductImages?.has(this.product().id) ?? false; }
  image(): string { return 'images/products/' + encodeURIComponent(this.product().id) + '.webp?v=photos-20261116'; }
}

@Component({selector: 'nudo-product-card', imports: [RouterLink, ProductArt], templateUrl: './nudo-product-card.html', host: {style: 'display: contents'}})
export class ProductCard {
  readonly product = input.required<Product>();
  protected readonly money = money;
}

@Component({imports: [RouterLink, ProductArt, ProductCard], templateUrl: './store-screens.html', host: {style: 'display: contents'}})
export class StoreScreens {
  readonly state = input.required<StoreScreen>();
  protected readonly money = money;
}
