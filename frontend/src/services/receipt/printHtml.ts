/**
 * Shared receipt printing — the single source of truth for the printed
 * receipt document and the browser print mechanics. Used by both the
 * after-create auto-print (ReceiptForm) and the reprint modal (PrintReceipt).
 */
import { toast } from 'sonner';
import { parseFooterNotes, renderFooterNotesHtml } from './footerNotes';
import { formatDateTime } from '../../lib/format';
import {
  discountAmountCents,
  formatRupiah,
  type PrintPayload,
} from '../../features/receipts/printPayload';

export function buildReceiptHtml(data: PrintPayload): string {
  const discount = discountAmountCents(data);
  const statusLabel =
    data.status === 'pending' ? 'Menunggu' :
    data.status === 'ready' ? 'Siap' :
    data.status === 'completed' ? 'Selesai' : data.status;

  return `<!DOCTYPE html>
<html>
<head>
  <title>Receipt - ${data.clientName}</title>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { font-family: Arial, sans-serif; margin: 0; padding: 20px; background: white; }
    .receipt-container { max-width: 800px; margin: 0 auto; }
    .business-header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 20px; margin-bottom: 30px; }
    .business-name { font-size: 28px; font-weight: bold; margin-bottom: 5px; }
    .business-subtitle { font-size: 16px; color: #666; margin-bottom: 10px; }
    .business-info { font-size: 12px; color: #888; line-height: 1.4; }
    .receipt-info { display: flex; justify-content: space-between; margin-bottom: 30px; gap: 16px; }
    .info-section { flex: 1; background: #f9f9f9; padding: 15px; border-radius: 5px; }
    .info-title { font-weight: bold; margin-bottom: 10px; text-transform: uppercase; font-size: 12px; }
    .info-line { margin-bottom: 8px; font-size: 14px; }
    .items-table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    .items-table th, .items-table td { border: 1px solid #333; padding: 10px; text-align: left; }
    .items-table th { background: #f0f0f0; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .totals-section { border-top: 2px solid #333; margin-top: 30px; padding-top: 15px; }
    .total-row { display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 14px; }
    .final-total { display: flex; justify-content: space-between; border-top: 1px solid #333; padding-top: 10px; margin-top: 10px; font-weight: bold; font-size: 18px; }
    .footer { text-align: center; font-size: 11px; color: #666; border-top: 1px solid #ddd; padding-top: 20px; line-height: 1.6; }
    @media print { body { margin: 0; padding: 10px; } .receipt-container { max-width: none; } }
  </style>
</head>
<body>
  <div class="receipt-container">
    <div class="business-header">
      <div class="business-name">${data.businessName}</div>
      <div class="business-subtitle">Layanan Laundry Profesional</div>
      <div class="business-info">
        ${data.businessAddress}<br>
        Telepon: ${data.businessPhone}
        ${data.businessEmail ? `<br>Email: ${data.businessEmail}` : ''}
      </div>
    </div>
    <div class="receipt-info">
      <div class="info-section">
        <div class="info-title">Informasi Bon</div>
        <div class="info-line"><strong>ID:</strong> #${data.id.slice(-8).toUpperCase()}</div>
        <div class="info-line"><strong>Tanggal:</strong> ${formatDateTime(data.createdAt)}</div>
        <div class="info-line"><strong>Status:</strong> ${statusLabel}</div>
      </div>
      <div class="info-section">
        <div class="info-title">Pelanggan</div>
        <div class="info-line"><strong>Nama:</strong> ${data.clientName}</div>
        ${data.clientPhone ? `<div class="info-line"><strong>Telepon:</strong> ${data.clientPhone}</div>` : ''}
        <div class="info-line"><strong>Kasir:</strong> ${data.employeeName}</div>
      </div>
    </div>
    <table class="items-table">
      <thead>
        <tr>
          <th>Layanan</th>
          <th>Barang</th>
          <th class="text-center">Qty</th>
          <th class="text-right">Harga</th>
          <th class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${data.items.map((item) => `
          <tr>
            <td>${item.serviceName}</td>
            <td>${item.itemType ?? '-'}</td>
            <td class="text-center">${item.quantity}</td>
            <td class="text-right">${formatRupiah(item.pricePerItem)}</td>
            <td class="text-right">${formatRupiah(item.lineTotal)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div class="totals-section">
      <div class="total-row"><span>Subtotal:</span><span>${formatRupiah(data.subtotalCents)}</span></div>
      ${discount > 0 ? `
      <div class="total-row">
        <span>Diskon (${data.discountPercent}%):</span>
        <span>-${formatRupiah(discount)}</span>
      </div>` : ''}
      <div class="final-total">
        <span>TOTAL BAYAR:</span>
        <span>${formatRupiah(data.totalAmountCents)}</span>
      </div>
    </div>
    ${data.notes ? `
    <div style="margin: 30px 0; padding: 15px; background: #f9f9f9; border-left: 4px solid #333;">
      <div style="font-weight: bold; margin-bottom: 8px; font-size: 12px;">Instruksi Khusus:</div>
      <div>${data.notes}</div>
    </div>` : ''}
    <div class="footer">
      ${data.footerNotes ? renderFooterNotesHtml(parseFooterNotes(data.footerNotes)) : ''}
      <div>Terima kasih atas kepercayaan Anda</div>
      <div>Dicetak: ${formatDateTime(data.printTimestamp)}</div>
    </div>
  </div>
</body>
</html>`;
}

/** Open the browser print dialog for a receipt HTML document. */
export function openPrintWindow(html: string): void {
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

  if (isMobile) {
    const iframe = document.createElement('iframe');
    iframe.style.cssText = 'position:fixed;top:-1000px;left:-1000px;width:1px;height:1px;border:none;visibility:hidden';
    document.body.appendChild(iframe);
    try {
      const doc = iframe.contentDocument || (iframe.contentWindow as Window).document;
      doc.open();
      doc.write(html);
      doc.close();
      setTimeout(() => {
        try {
          (iframe.contentWindow as Window).focus();
          (iframe.contentWindow as Window).print();
        } catch (err) {
          toast.error('Gagal mencetak: ' + (err as Error).message);
        }
        setTimeout(() => { if (document.body.contains(iframe)) document.body.removeChild(iframe); }, 1000);
      }, 800);
    } catch {
      document.body.removeChild(iframe);
      toast.error('Gagal mencetak di perangkat mobile.');
    }
    return;
  }

  try {
    const printWindow = window.open('', '_blank', 'width=800,height=600,scrollbars=yes');
    if (!printWindow) {
      toast.error('Pop-up diblokir! Izinkan pop-up untuk mencetak.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.onload = () => {
      printWindow.focus();
      setTimeout(() => { printWindow.print(); printWindow.close(); }, 500);
    };
  } catch {
    toast.error('Gagal membuka jendela cetak.');
  }
}
