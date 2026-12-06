import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '..');
const repositoryDirectory = path.resolve(projectDirectory, '..');
const buildDirectory = path.join(projectDirectory, 'dist', 'frontend-angular', 'browser');
const pagesDirectory = path.join(repositoryDirectory, 'admin');

await rm(pagesDirectory, { recursive: true, force: true });
await mkdir(pagesDirectory, { recursive: true });
await cp(buildDirectory, pagesDirectory, { recursive: true });
