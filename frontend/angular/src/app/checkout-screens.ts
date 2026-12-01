import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Product } from './api';
import { money, ProductArt } from './store-screens';

export interface CartItem { product: Product; quantity: number }
export interface Buyer { firstName?: string; firstSurname?: string; email?: string; phoneCountry?: string; mobile?: string }
export interface Destination { city: string; address: string; complement: string; postal: string }
export interface PhoneCountry { iso: string; name: string }
export type CheckoutScreen = {
  type: 'cart'; items: CartItem[];
} | {
  type: 'contact'; items: CartItem[]; buyer: Buyer;
  countries: PhoneCountry[]; flag: string; iso: string; prefix: string; maximum: number;
} | {
  type: 'payment'; items: CartItem[]; buyer: Buyer; flag: string; country: string; prefix: string;
  method: 'local' | 'online'; delivery: 'home' | 'pickup'; destination: Destination; fulfillment: string; fee: number;
} | {
  type: 'ticket'; items: CartItem[]; buyer: Buyer; flag: string; country: string; prefix: string;
  title: string; paymentStatus: string; reference: string; fulfillment: string; fee: number; destination?: Destination;
};

@Component({selector: 'nudo-checkout-summary', templateUrl: './nudo-checkout-summary.html', host: {style: 'display: contents'}})
export class CheckoutSummary {
  readonly items = input.required<CartItem[]>();
  readonly fee = input(0);
  readonly showItems = input(true);
  protected readonly money = money;
  protected subtotal(): number { return this.items().reduce((sum, item) => sum + item.product.price * item.quantity, 0); }
}

@Component({selector: 'nudo-checkout-steps', templateUrl: './nudo-checkout-steps.html', host: {style: 'display: contents'}})
export class CheckoutSteps {
  readonly step = input.required<number>();
  protected readonly steps = [
    {label: 'Datos de compra/contacto', symbol: 'person'},
    {label: 'Pago', symbol: 'card'}, {label: 'Confirmación', symbol: 'check'},
  ];
}

@Component({imports: [RouterLink, ProductArt, CheckoutSummary, CheckoutSteps], templateUrl: './checkout-screens.html', host: {style: 'display: contents'}})
export class CheckoutScreens {
  readonly state = input.required<CheckoutScreen>();
  protected readonly money = money;
  protected readonly fields = [
    {name: 'firstName', label: 'Nombre', autocomplete: 'given-name', type: 'text'},
    {name: 'firstSurname', label: 'Apellido', autocomplete: 'family-name', type: 'text'},
    {name: 'email', label: 'Correo electrónico', autocomplete: 'email', type: 'email'},
  ] as const;
  protected readonly cards = [
    {name: 'cardNumber', label: 'Número de tarjeta', placeholder: '0000 0000 0000 0000', maxLength: 23},
    {name: 'expiry', label: 'Vencimiento (MM/AA)', placeholder: 'MM/AA', maxLength: 5},
    {name: 'cvv', label: 'CVV', placeholder: '123', maxLength: 4},
  ];
  protected readonly destinations = [
    {name: 'city', label: 'Ciudad', autocomplete: 'address-level2'},
    {name: 'address', label: 'Dirección / calle y número', autocomplete: 'address-line1'},
    {name: 'complement', label: 'Complemento (opcional)', autocomplete: 'address-line2'},
    {name: 'postal', label: 'Código postal', autocomplete: 'postal-code'},
  ] as const;
  protected maxQuantity(product: Product): number { return Math.min(99, product.stock); }
}
