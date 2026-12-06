# FrontendAngular

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

The Angular administrator panel is available at `https://sotonicolasjnsn.github.io/nudo-botica/admin/`
on GitHub Pages and `/admin` on the Render backend. It uses the backend API on the
same origin in development and `https://nudo-botica.onrender.com` on GitHub Pages.
For local development with a separately running backend, configure an Angular dev-server
proxy or serve the frontend and API from the same origin. The included dev-server proxy
forwards `/api` requests to `http://127.0.0.1:3000`; start the backend before using `/admin`.

GitHub Pages is configured to publish the `main` branch root. Before committing Angular
panel changes, run `npm run build:pages --prefix frontend-angular`; this refreshes the
tracked `admin/` site bundle while leaving the existing storefront at the repository root.

## Administrator account

The panel authenticates against the backend's administrator user table; it does not
store credentials in the frontend. To provision the requested `admin` / `admin2026`
account against the configured Prisma database, run from the repository root in
PowerShell:

```powershell
$env:NUDO_ADMIN_USERNAME = 'admin'
$env:NUDO_ADMIN_NEW_PASSWORD = 'admin2026'
npm run admin:create --prefix backend
Remove-Item Env:NUDO_ADMIN_USERNAME
Remove-Item Env:NUDO_ADMIN_NEW_PASSWORD
```

Apply the Prisma migrations first. Use a unique, stronger password for any publicly
accessible deployment; the requested example password is intentionally short.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
