/**
 * Serverless entry point for the Vercel "backend" service.
 *
 * Exports a canonical Node function handler (req, res). The Nest app (and its
 * Prisma connection) is booted once and cached across warm invocations.
 * Vercel's service routing forwards /api/* with the original path, matching
 * the app's global 'api' prefix.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { Express } from 'express';
import { AppModule } from './app.module';
import { configureApp } from './app-bootstrap';

let readyApp: Promise<Express> | null = null;

function getReadyApp(): Promise<Express> {
  readyApp ??= (async () => {
    const app = await NestFactory.create(AppModule);
    configureApp(app);
    await app.init();
    return app.getHttpAdapter().getInstance() as Express;
  })();
  return readyApp;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function handler(req: any, res: any): Promise<void> {
  const expressApp = await getReadyApp();
  expressApp(req, res);
}
