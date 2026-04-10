interface InvoiceData {
  id: string;
  date: string;
  userEmail: string;
  userName: string;
  item: string;
  credits: number;
  method: string;
  description: string;
  paidAmount: string;
}

export function generateInvoicePdf(data: InvoiceData) {
  // Clean up raw internal descriptions (e.g. dodo idempotency keys)
  const cleanDescription = data.description && /^dodo[::]/.test(data.description)
    ? `${data.item} subscription via DodoPayments`
    : data.description;
  const invoiceNumber = `INV-${data.id.slice(0, 8).toUpperCase()}`;
  const dateStr = new Date(data.date).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
  const timeStr = new Date(data.date).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit',
  });

  const html = `
<!DOCTYPE html>
<html>
<head>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1a1a2e; padding: 48px; max-width: 800px; margin: auto; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 48px; }
  .brand { font-size: 28px; font-weight: 800; color: #7c3aed; }
  .invoice-label { font-size: 12px; text-transform: uppercase; letter-spacing: 2px; color: #888; margin-top: 4px; }
  .invoice-num { font-size: 14px; font-weight: 600; color: #333; margin-top: 2px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; margin-bottom: 40px; }
  .meta-block h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #999; margin-bottom: 8px; }
  .meta-block p { font-size: 14px; line-height: 1.6; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 32px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; color: #999; padding: 12px 16px; border-bottom: 2px solid #eee; }
  td { padding: 16px; font-size: 14px; border-bottom: 1px solid #f0f0f0; }
  .total-row td { font-weight: 700; border-top: 2px solid #7c3aed; border-bottom: none; font-size: 15px; }
  .badge { display: inline-block; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: 600; }
  .badge-stripe { background: #e8def8; color: #7c3aed; }
  .badge-dodo { background: #dbeafe; color: #2563eb; }
  .badge-whop { background: #f3e8ff; color: #9333ea; }
  .badge-paddle { background: #dcfce7; color: #16a34a; }
  .badge-fastspring { background: #ffedd5; color: #ea580c; }
  .badge-manual { background: #f0f0f0; color: #666; }
  .footer { margin-top: 48px; padding-top: 24px; border-top: 1px solid #eee; text-align: center; color: #aaa; font-size: 12px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">CreaX</div>
      <div class="invoice-label">Invoice</div>
    </div>
    <div style="text-align: right;">
      <div class="invoice-num">${invoiceNumber}</div>
      <div style="font-size: 13px; color: #888; margin-top: 4px;">${dateStr}</div>
      <div style="font-size: 12px; color: #aaa;">${timeStr}</div>
    </div>
  </div>

  <div class="meta">
    <div class="meta-block">
      <h4>Billed To</h4>
      <p><strong>${data.userName}</strong></p>
      <p>${data.userEmail}</p>
    </div>
    <div class="meta-block">
      <h4>Payment Details</h4>
      <p>Method: <span class="badge ${data.method === 'Stripe' ? 'badge-stripe' : data.method === 'DodoPayments' ? 'badge-dodo' : data.method === 'Whop' ? 'badge-whop' : data.method === 'Paddle' ? 'badge-paddle' : data.method === 'FastSpring' ? 'badge-fastspring' : 'badge-manual'}">${data.method}</span></p>
      <p>Status: <span style="color: #16a34a; font-weight: 600;">Paid</span></p>
    </div>
  </div>

   <table>
    <thead>
      <tr>
        <th>Item</th>
        <th>Description</th>
        <th style="text-align: right;">Credits</th>
        <th style="text-align: right;">Amount Paid</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>${data.item}</strong></td>
        <td>${data.description || '—'}</td>
        <td style="text-align: right; font-weight: 600; color: #16a34a;">+${data.credits}</td>
        <td style="text-align: right; font-weight: 600;">${data.paidAmount}</td>
      </tr>
      <tr class="total-row">
        <td colspan="3">Total Paid</td>
        <td style="text-align: right; color: #7c3aed; font-size: 16px;">${data.paidAmount}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    <p>Thank you for your purchase · CreaX Platform</p>
    <p style="margin-top: 4px;">This is a system-generated invoice</p>
    <p style="margin-top: 12px; font-size: 11px; color: #999;">CreaX is a service provided by <strong style="color: #666;">SOLUTIONS AGENCY LLC</strong></p>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const printWindow = window.open(url, '_blank');
  if (printWindow) {
    printWindow.onload = () => {
      printWindow.print();
    };
  }
}
