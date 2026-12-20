import React, { useState } from 'react';
import { toast } from 'sonner';
import type { Employee } from '@mass-laundry/shared-types';
import { authApi } from '../../services/api';
import { Button, Card, LogoIcon, Input } from '../../components/ui';

interface AdminRegistrationProps {
  onCancel: () => void;
  onSuccess: (admin: Employee) => void;
}

interface AdminFormData {
  name: string;
  pin: string;
  adminCode: string;
}

export const AdminRegistration: React.FC<AdminRegistrationProps> = ({ onCancel, onSuccess }) => {
  const [formData, setFormData] = useState<AdminFormData>({ name: '', pin: '', adminCode: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.pin || !formData.adminCode) {
      setError('Semua field harus diisi');
      return;
    }
    if (formData.pin.length !== 4) {
      setError('PIN harus 4 digit');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await authApi.registerAdmin({
        name: formData.name,
        pin: formData.pin,
        registrationCode: formData.adminCode,
      });
      localStorage.setItem('auth_token', result.access_token);
      toast.success('Admin berhasil didaftarkan!');
      onSuccess({
        id:        result.employee.id,
        username:  result.employee.name,
        name:      result.employee.name,
        role:      result.employee.role,
        createdAt: new Date().toISOString(),
        isActive:  true,
      });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number } };
      if (axiosErr.response?.status === 403) setError('Kode admin tidak valid');
      else if (axiosErr.response?.status === 409) setError('PIN atau nama sudah digunakan');
      else setError('Error registrasi admin. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="max-h-[90vh] w-full overflow-y-auto p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <LogoIcon size={32} />
        <h1 className="text-xl font-bold tracking-tight">Daftar admin</h1>
      </div>
      <p className="mt-2 text-sm text-ink-muted">Buat akun administrator dengan kode rahasia.</p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <Input
          label="Nama lengkap"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          placeholder="Masukkan nama lengkap"
          autoComplete="name"
          required
        />
        <Input
          label="PIN admin (4 digit)"
          type="password"
          value={formData.pin}
          onChange={(e) => setFormData({ ...formData, pin: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          placeholder="••••"
          maxLength={4}
          inputMode="numeric"
          className="tracking-widest"
          required
        />
        <Input
          label="Kode admin rahasia"
          type="password"
          value={formData.adminCode}
          onChange={(e) => setFormData({ ...formData, adminCode: e.target.value })}
          placeholder="Masukkan kode admin rahasia"
          hint="Minta kode ini dari administrator sistem."
          required
        />

        {error && (
          <p className="text-sm font-medium text-danger-dark" role="alert">{error}</p>
        )}

        <Button type="submit" loading={loading} size="lg" className="w-full">Daftar admin</Button>
      </form>

      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 px-2 text-sm text-ink-muted transition-colors duration-fast ease-out hover:text-ink hover:underline"
        >
          Kembali ke login
        </button>
      </div>
    </Card>
  );
};
