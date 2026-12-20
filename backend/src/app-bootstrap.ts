import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

/**
 * Shared app configuration used by both entry points:
 *  - main.ts       (local dev / container: listens on a port)
 *  - serverless.ts (Vercel function via @vendia/serverless-express)
 */
export function configureApp(app: INestApplication): void {
  // Security
  app.use(helmet());

  // CORS — explicit allowlist from env
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ||
    'http://localhost:5173,http://localhost:3000,capacitor://localhost,https://localhost'
  )
    .split(',')
    .map((o) => o.trim());
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
}
