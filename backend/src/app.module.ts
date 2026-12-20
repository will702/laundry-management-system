import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import * as Joi from 'joi';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { EmployeesModule } from './employees/employees.module';
import { ClientsModule } from './clients/clients.module';
import { SettingsModule } from './settings/settings.module';
import { CatalogModule } from './services/catalog.module';
import { ReceiptsModule } from './receipts/receipts.module';
import { ReportsModule } from './reports/reports.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        DATABASE_URL: Joi.string().required(),
        JWT_SECRET: Joi.string().min(16).required(),
        JWT_EXPIRES_IN: Joi.string().default('7d'),
        ADMIN_REGISTRATION_CODE: Joi.string().min(8).required(),
        // Optional — when unset, employee self-registration is disabled (403).
        EMPLOYEE_REGISTRATION_CODE: Joi.string().min(4).optional().allow(''),
        ALLOWED_ORIGINS: Joi.string().default('http://localhost:5173'),
        DEMO_MODE: Joi.boolean().truthy('true').falsy('false').default(false),
      }),
    }),
    ThrottlerModule.forRoot([
      { name: 'default', ttl: 60_000, limit: 100 },
    ]),
    PrismaModule,
    AuthModule,
    EmployeesModule,
    ClientsModule,
    SettingsModule,
    CatalogModule,
    ReceiptsModule,
    ReportsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
