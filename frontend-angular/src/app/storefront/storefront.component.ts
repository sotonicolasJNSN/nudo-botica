import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-storefront',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="storefront">
      <h1>Tienda NUDO</h1>
      <p>Botica contemporánea - En desarrollo</p>
      <p><a href="/admin">Ir al panel de administración</a></p>
    </div>
  `,
  styles: [`
    :host { display: block; padding: 40px; text-align: center; }
    .storefront h1 { font-size: 28px; margin-bottom: 16px; }
  `]
})
export class StorefrontComponent {}