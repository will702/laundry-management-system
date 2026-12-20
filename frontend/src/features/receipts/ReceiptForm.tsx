import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Plus, Trash2, Lock, Clock } from 'lucide-react';
import type { Employee, Client, Service } from '@mass-laundry/shared-types';
import { receiptsApi, catalogApi } from '../../services/api';
import { buildReceiptHtml, openPrintWindow } from '../../services/receipt/printHtml';
import { parsePrintPayload } from './printPayload';
import {
  Button,
  Input,
  Select,
  Textarea,
  Card,
  SkeletonCard,
  EmptyState,
} from '../../components/ui';

export interface ReceiptFormProps {
  employee: Employee;
  client: Client;
  onReceiptCreated: (receiptId: string) => void;
}

/** One line on the receipt — price is always derived from the service. */
interface LineItem {
  serviceId: string;
  itemType: string;
  quantity: number;
}

const ITEM_TYPES = [
  { value: 'shirt', label: 'Kemeja' },
  { value: 'pants', label: 'Celana' },
  { value: 'dress', label: 'Gaun' },
  { value: 'suit', label: 'Jas' },
  { value: 'jacket', label: 'Jaket' },
  { value: 'skirt', label: 'Rok' },
  { value: 'blouse', label: 'Blus' },
  { value: 'curtains', label: 'Gorden' },
  { value: 'bedsheet', label: 'Seprai' },
  { value: 'other', label: 'Lainnya' },
];

export const ReceiptForm: React.FC<ReceiptFormProps> = ({ employee, client, onReceiptCreated }) => {
  const [items, setItems] = useState<LineItem[]>([{ serviceId: '', itemType: 'shirt', quantity: 1 }]);
  const [notes, setNotes] = useState('');
  const [discount, setDiscount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [services, setServices] = useState<Service[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);

  useEffect(() => {
    loadServices();
  }, []);

  const loadServices = async () => {
    try {
      const data = await catalogApi.getServices();
      setServices(data);
      if (data.length > 0) {
        setItems([{ serviceId: data[0].id, itemType: 'shirt', quantity: 1 }]);
      }
    } catch {
      toast.error('Gagal memuat daftar layanan');
    } finally {
      setLoadingServices(false);
    }
  };

  const serviceById = (id: string) => services.find((s) => s.id === id);

  const updateItem = (index: number, patch: Partial<LineItem>) => {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      { serviceId: services[0]?.id ?? '', itemType: 'shirt', quantity: 1 },
    ]);
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems((prev) => prev.filter((_, i) => i !== index));
    }
  };

  const resetForm = () => {
    setItems([{ serviceId: services[0]?.id ?? '', itemType: 'shirt', quantity: 1 }]);
    setNotes('');
    setDiscount(0);
  };

  // Prices are derived from the service catalog — the server recomputes and
  // stores them, so the form only ever sends serviceId/quantity.
  const lineTotal = (item: LineItem) =>
    (serviceById(item.serviceId)?.basePriceCents ?? 0) * item.quantity;

  const subtotal = items.reduce((total, item) => total + lineTotal(item), 0);
  const discountAmount = Math.round(subtotal * (discount / 100));
  const totalAmount = subtotal - discountAmount;

  const createReceipt = async () => {
    setLoading(true);
    try {
      const receipt = await receiptsApi.create({
        clientId: client.id,
        clientName: client.name,
        discountPercent: Math.round(discount),
        notes: notes || undefined,
        items: items.map((item) => ({
          serviceId: item.serviceId,
          serviceName: serviceById(item.serviceId)?.name ?? '',
          itemType: item.itemType,
          quantity: item.quantity,
        })),
      });

      // Auto-print right after creation; failure is non-fatal.
      try {
        const raw = await receiptsApi.getPrintPayload(receipt.id);
        const payload = parsePrintPayload(raw);
        if (payload.id && payload.businessName) {
          openPrintWindow(buildReceiptHtml(payload));
        }
        toast.success(`Bon berhasil dibuat untuk ${client.name}!`);
      } catch {
        toast.warning('Bon berhasil dibuat tapi tidak dapat dicetak. Anda bisa cetak nanti dari daftar bon.');
      }

      onReceiptCreated(receipt.id);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { message?: string | string[] } } };
      const msg = axiosErr.response?.data?.message;
      const detail = Array.isArray(msg) ? msg[0] : msg;
      toast.error(detail || 'Error membuat bon. Silakan coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  // Estimated completion from the longest-running selected service
  const calculateEstimatedCompletion = (): string => {
    let maxDurationMinutes = 0;
    for (const item of items) {
      const svc = serviceById(item.serviceId);
      if (!svc) continue;
      const minutes =
        svc.durationDays * 24 * 60 + svc.durationHours * 60 + svc.durationMinutes;
      if (minutes > maxDurationMinutes) maxDurationMinutes = minutes;
    }
    if (maxDurationMinutes === 0) return 'Siap dalam hitungan menit';

    const completion = new Date(Date.now() + maxDurationMinutes * 60_000);
    return completion.toLocaleDateString('id-ID', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loadingServices) {
    return (
      <div className="space-y-3">
        <SkeletonCard lines={4} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  if (services.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Belum Ada Layanan"
          description={
            `Anda perlu menambahkan layanan laundry terlebih dahulu sebelum membuat bon. ` +
            `Pergi ke menu "Kelola Layanan" untuk menambahkan layanan seperti Cuci Kemeja, Setrika Celana, atau Dry Clean Jas.`
          }
        />
      </Card>
    );
  }

  return (
    <Card noPadding>
      <div className="p-3 sm:p-6">
        {/* Mobile-optimized header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-4 sm:mb-6">
          <h2 className="text-lg sm:text-2xl font-bold text-ink mb-2 sm:mb-0">Bon Baru</h2>
          <div className="text-left sm:text-right text-sm text-ink-muted">
            <div>Karyawan: {employee.name}</div>
            <div>Pelanggan: {client.name}</div>
            {items.length > 0 && (
              <div className="mt-1 text-brand-600 font-medium flex items-center gap-1 sm:justify-end">
                <Clock size={14} className="shrink-0" />
                Estimasi selesai: {calculateEstimatedCompletion()}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3 sm:space-y-4">
          {items.map((item, index) => {
            const svc = serviceById(item.serviceId);
            return (
              <div key={index} className="bg-surface-sunken rounded-lg p-3 sm:p-4">
                {/* Mobile: Stack vertically, Desktop: Grid layout */}
                <div className="space-y-3 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-3">

                  {/* Service Selection - Full width on mobile */}
                  <div className="sm:col-span-5">
                    <Select
                      label="Layanan"
                      value={item.serviceId}
                      onChange={(e) => updateItem(index, { serviceId: e.target.value })}
                      options={services.map((service) => ({
                        value: service.id,
                        label: `${service.name} - Rp${service.basePriceCents.toLocaleString('id-ID')}${service.unit ? `/${service.unit.name}` : ''}`,
                      }))}
                    />
                  </div>

                  {/* Item Type and Quantity - Side by side on mobile */}
                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <div className="sm:col-span-4">
                      <Select
                        label="Barang"
                        value={item.itemType}
                        onChange={(e) => updateItem(index, { itemType: e.target.value })}
                        options={ITEM_TYPES}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <Input
                        label="Qty"
                        type="number"
                        min="1"
                        aria-label={`Jumlah ${svc?.name || 'layanan'}`}
                        value={item.quantity}
                        onChange={(e) => updateItem(index, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                      />
                    </div>
                  </div>

                  {/* Price and Total - read-only, server derives both */}
                  <div className="grid grid-cols-2 gap-2 sm:contents">
                    <div className="sm:col-span-2">
                      <label className="block text-sm font-semibold text-ink-muted mb-1.5">Harga</label>
                      <div className="w-full h-10 px-3 flex items-center bg-surface-raised border border-border rounded-lg text-sm">
                        <span className="price">Rp{(svc?.basePriceCents ?? 0).toLocaleString('id-ID')}</span>
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-sm font-semibold text-ink-muted mb-1.5">Total</label>
                      <div className="w-full h-10 px-3 flex items-center bg-surface-raised border border-border rounded-lg text-sm">
                        <span className="price">Rp{lineTotal(item).toLocaleString('id-ID')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Remove Button - Full width on mobile */}
                  <div className="sm:col-span-1">
                    <label className="block text-sm font-semibold text-ink-muted mb-1.5 sm:invisible">Hapus</label>
                    {items.length === 1 ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled
                        className="w-full"
                        icon={<Lock size={14} />}
                      >
                        Minimal 1
                      </Button>
                    ) : (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => removeItem(index)}
                        className="w-full"
                        icon={<Trash2 size={14} />}
                      >
                        Hapus
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add Item Button - More prominent on mobile */}
          <Button
            variant="outline"
            onClick={addItem}
            className="w-full py-4 sm:py-3 border-dashed"
            icon={<Plus size={16} />}
          >
            Tambah Item Baru
          </Button>

          {/* Notes - Mobile optimized */}
          <Textarea
            label="Catatan (Opsional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Instruksi khusus, tanggal ambil, dll."
            rows={2}
          />

          {/* Discount Section - Mobile optimized layout */}
          <div className="bg-surface-sunken border border-border p-3 sm:p-4 rounded-lg">
            <h4 className="text-sm font-semibold text-ink mb-3">Diskon (Opsional)</h4>
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div>
                <Input
                  label="Diskon (%)"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  aria-label="Diskon persen"
                  value={discount}
                  onChange={(e) => setDiscount(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-ink-muted mb-1.5">Nilai Diskon</label>
                <div className="w-full h-10 px-3 flex items-center bg-surface-raised border border-border rounded-lg text-sm">
                  <span className="price">-Rp{discountAmount.toLocaleString('id-ID')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Total Section */}
          <div className="metric-tile p-5">
            <div className="text-center sm:text-left">
              <div className="flex justify-between items-center text-sm text-ink-muted mb-1">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">Rp{subtotal.toLocaleString('id-ID')}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between items-center text-sm text-ink-muted mb-1">
                  <span>Diskon ({discount}%)</span>
                  <span className="font-mono tabular-nums">-Rp{discountAmount.toLocaleString('id-ID')}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline border-t border-white/15 pt-2 mt-2">
                <span className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Total</span>
                <span className="font-mono tabular-nums font-extrabold text-2xl sm:text-3xl text-ink">
                  Rp{totalAmount.toLocaleString('id-ID')}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons - Mobile optimized */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Button
              variant="primary"
              size="lg"
              onClick={createReceipt}
              disabled={items.some((item) => !item.serviceId)}
              loading={loading}
              className="w-full"
            >
              Buat Bon
            </Button>
            <Button
              variant="ghost"
              size="lg"
              onClick={resetForm}
              className="w-full"
            >
              Reset Form
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
};
