import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app-bootstrap';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  // Cloud Run (and most PaaS) inject the port via $PORT; default to 3001 locally.
  const port = parseInt(process.env.PORT ?? '3001', 10);
  await app.listen(port, '0.0.0.0');
  console.log(`Mass Laundry API running on port ${port} (prefix: /api)`);
}

bootstrap();
