import {
  Controller, Get, Post, Put, Delete, Body, Param, UseGuards, HttpCode, HttpStatus, ForbiddenException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { EmployeesService } from './employees.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';

@Controller('employees')
export class EmployeesController {
  constructor(private readonly employeesService: EmployeesService) {}

  /**
   * Public, data-free check used by the login screen's empty-state hint.
   * Exposes only whether any employee exists — no names, no PII.
   */
  @Get('exists')
  @HttpCode(HttpStatus.OK)
  async exists() {
    const hasEmployees = await this.employeesService.hasAnyActive();
    return { hasEmployees };
  }

  // Self-registration — requires the shared EMPLOYEE_REGISTRATION_CODE.
  // If the env var is unset, self-registration is disabled entirely (403).
  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@Body() dto: CreateEmployeeDto & { registrationCode?: string }) {
    const expected = process.env.EMPLOYEE_REGISTRATION_CODE;
    if (!expected || dto.registrationCode !== expected) {
      throw new ForbiddenException('Invalid or missing employee registration code');
    }
    const { registrationCode: _drop, ...employee } = dto;
    return this.employeesService.create(employee);
  }

  // Authenticated list (staff PII stays behind the JWT)
  @Get()
  @UseGuards(JwtAuthGuard)
  findAll() {
    return this.employeesService.findAll();
  }

  // Admin: update employee
  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  update(@Param('id') id: string, @Body() dto: UpdateEmployeeDto) {
    return this.employeesService.update(id, dto);
  }

  // Admin: deactivate (soft-delete) employee
  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  deactivate(@Param('id') id: string) {
    return this.employeesService.deactivate(id);
  }
}
