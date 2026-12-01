import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';

export interface Product {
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

export interface InventoryOrder {
  reference: string;
  items: { id: string; quantity: number }[];
}

@Injectable({providedIn: 'root'})
export class Api {
  private readonly http = inject(HttpClient);
  private readonly origin = location.hostname === 'sotonicolasjnsn.github.io'
    ? 'https://nudo-botica.onrender.com' : '';

  async request<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
    try {
      return await firstValueFrom(this.http.request<T>(method, this.origin + path, {
        body,
        headers: token ? {Authorization: 'Bearer ' + token} : {},
      }).pipe(timeout(12000)));
    } catch (error) {
      if (error instanceof HttpErrorResponse) {
        const message = error.error?.error || (error.status ? 'HTTP ' + error.status : 'No hay conexión con la API.');
        throw Object.assign(new Error(message), {status: error.status});
      }
      throw new Error('La API no respondió a tiempo. Intenta nuevamente.');
    }
  }
}
