import React from 'react';
import { Printer, X } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import { parseFooterNotes } from '../../services/receipt/footerNotes';
import { buildReceiptHtml, openPrintWindow } from '../../services/receipt/printHtml';
import { Button, Badge, Money } from '../../components/ui';
import {
  parsePrintPayload,
  toRupiah,
  formatRupiah,
  type PrintPayload,
} from './printPayload';

export interface PrintReceiptProps {
  receiptData: Record<string, unknown>;
  onClose: () => void;
}

function getStatusBadge(status: string): { label: string; variant: 'success' | 'warning' | 'info' | 'default' } {
  switch (status) {
    case 'pending':   return { label: 'Menunggu', variant: 'warning' };
    case 'ready':     return { label: 'Siap', variant: 'info' };
    case 'completed': return { label: 'Selesai', variant: 'success' };
    default:          return { label: status, variant: 'default' };
  }
}

export const PrintReceipt: React.FC<PrintReceiptProps> = ({ receiptData, onClose }) => {
  const data = parsePrintPayload(receiptData);

  const handlePrint = () => {
    if (!data.id || !data.clientName || !data.businessName) {
      return;
    }
    openPrintWindow(buildReceiptHtml(data));
  };

  const { label: statusLabel, variant: statusVariant } = getStatusBadge(data.status);

  return (
    <div className="fixed inset-0 bg-surface-sunken z-modal overflow-y-auto" role="dialog" aria-modal="true" aria-label="Cetak bon">
      <div className="min-h-screen">
        <div className="chrome-material border-b border-border px-6 py-4 sticky top-0 z-raised">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 max-w-4xl mx-auto">
            <div>
              <h2 className="text-xl font-extrabold text-ink">Cetak Bon</h2>
              <p className="text-sm text-ink-muted">
                {data.clientName} ·{' '}
                <Money value={toRupiah(data.totalAmountCents)} className="text-ink" /> ·{' '}
                {formatDateTime(data.createdAt)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button onClick={handlePrint} size="lg" icon={<Printer size={18} />}>Cetak Bon</Button>
              <Button onClick={onClose} variant="secondary" size="lg" icon={<X size={18} />}>Tutup</Button>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto p-4 sm:p-8">
          <div className="bg-surface border border-border rounded-2xl shadow-lg p-6 sm:p-8">
            <div className="text-center border-b border-border pb-6 mb-8">
              {data.logoUrl && (
                <img src={data.logoUrl} alt="Logo" className="h-20 mx-auto mb-4" />
              )}
              <h1 className="text-3xl font-extrabold text-ink mb-2 tracking-tight">{data.businessName}</h1>
              <h2 className="text-lg font-semibold text-ink-muted mb-3">Layanan Laundry Profesional</h2>
              <p className="text-ink-faint">{data.businessAddress}</p>
              <p className="text-ink-faint">Telepon: {data.businessPhone}</p>
              {data.businessEmail && <p className="text-ink-faint">Email: {data.businessEmail}</p>}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 text-sm">
              <div className="bg-surface-sunken p-4 rounded-xl">
                <h3 className="font-bold text-ink-muted mb-3 uppercase tracking-wide text-xs">Informasi Bon</h3>
                <p className="mb-2 text-ink"><strong className="text-ink-muted">ID Bon:</strong> #{data.id.slice(-8).toUpperCase()}</p>
                <p className="mb-2 text-ink"><strong className="text-ink-muted">Tanggal:</strong> {formatDateTime(data.createdAt)}</p>
                <p className="mb-2 flex items-center gap-2">
                  <strong className="text-ink-muted">Status:</strong>
                  <Badge variant={statusVariant}>{statusLabel}</Badge>
                </p>
              </div>
              <div className="bg-surface-sunken p-4 rounded-xl">
                <h3 className="font-bold text-ink-muted mb-3 uppercase tracking-wide text-xs">Informasi Pelanggan</h3>
                <p className="mb-2 text-ink"><strong className="text-ink-muted">Pelanggan:</strong> {data.clientName}</p>
                {data.clientPhone && (
                  <p className="mb-2 text-ink"><strong className="text-ink-muted">Telepon:</strong> {data.clientPhone}</p>
                )}
                <p className="mb-2 text-ink"><strong className="text-ink-muted">Dilayani:</strong> {data.employeeName}</p>
              </div>
            </div>

            <div className="mb-8">
              <h3 className="font-bold text-ink-muted mb-4 uppercase tracking-wide text-xs">Item Layanan</h3>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-surface-sunken border-b border-border">
                      <th scope="col" className="text-left py-3 px-4 font-semibold text-ink-muted text-xs uppercase tracking-wide">Layanan</th>
                      <th scope="col" className="text-left py-3 px-4 font-semibold text-ink-muted text-xs uppercase tracking-wide">Barang</th>
                      <th scope="col" className="text-center py-3 px-4 font-semibold text-ink-muted text-xs uppercase tracking-wide">Qty</th>
                      <th scope="col" className="text-right py-3 px-4 font-semibold text-ink-muted text-xs uppercase tracking-wide">Harga</th>
                      <th scope="col" className="text-right py-3 px-4 font-semibold text-ink-muted text-xs uppercase tracking-wide">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item, index) => (
                      <tr key={index} className="border-b border-border last:border-0 hover:bg-surface-sunken transition-colors">
                        <td className="py-3 px-4 font-medium text-ink">{item.serviceName}</td>
                        <td className="py-3 px-4 text-ink-muted">{item.itemType ?? '-'}</td>
                        <td className="py-3 px-4 text-center tabular-nums text-ink">{item.quantity}</td>
                        <td className="py-3 px-4 text-right"><Money value={toRupiah(item.pricePerItem)} /></td>
                        <td className="py-3 px-4 text-right"><Money value={toRupiah(item.lineTotal)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mb-8">
              <div className="metric-tile p-6">
                <div className="flex justify-between items-baseline gap-3">
                  <span className="text-lg font-semibold uppercase tracking-wider text-ink-muted">Total Bayar</span>
                  <span className="font-mono tabular-nums font-extrabold text-3xl sm:text-4xl text-ink">
                    {formatRupiah(data.totalAmountCents)}
                  </span>
                </div>
              </div>
            </div>

            {data.notes && (
              <div className="mb-8 p-4 bg-brand-50 rounded-xl">
                <h4 className="font-bold text-brand-800 mb-2 uppercase tracking-wide text-xs">Instruksi Khusus</h4>
                <p className="text-brand-700">{data.notes}</p>
              </div>
            )}

            <div className="text-center text-sm text-ink-muted border-t border-border pt-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                {parseFooterNotes(data.footerNotes).map((note, index) => (
                  <p key={index} className="bg-surface-sunken p-2 rounded-lg">{note}</p>
                ))}
              </div>
              <p className="text-xs font-medium text-ink-faint mt-4">
                Dicetak pada: {formatDateTime(data.printTimestamp)}
              </p>
            </div>

            {data.isDeleted && (
              <div className="mt-6 p-4 bg-danger-light border border-danger/40 rounded-xl text-center">
                <p className="text-danger-dark font-bold text-lg">BON INI TELAH DIBATALKAN</p>
                <p className="text-danger">Salinan ini hanya untuk catatan</p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-surface border-t border-border px-6 py-4">
          <div className="max-w-4xl mx-auto text-center">
            <p className="text-sm text-ink-muted">
              <strong className="text-ink">Tip:</strong> Klik &quot;Cetak Bon&quot; untuk membuka jendela cetak.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
