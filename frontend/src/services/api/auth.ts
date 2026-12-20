import type { LoginRequest, LoginResponse } from '@mass-laundry/shared-types';
import { apiClient } from './client';

export const authApi = {
  login: (data: LoginRequest) =>
    apiClient.post<LoginResponse>('/auth/login', data).then((r) => r.data),

  registerAdmin: (data: { name: string; pin: string; registrationCode: string; phone?: string }) =>
    apiClient.post('/auth/admin/register', data).then((r) => r.data),
};
