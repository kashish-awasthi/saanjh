import PDFDocument from 'pdfkit';
import { config } from '../config.js';
import { gstRateFor, gstIncluded } from './pricing.js';

// pdfkit's built-in fonts have no ₹ glyph, so amounts are written as "Rs".
const money = (n) => `Rs ${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Tax invoice PDF, streamed straight into the HTTP response.
export function writeInvoice(order, user, out) {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  doc.pipe(out);

  doc.fontSize(20).font('Helvetica-Bold').text(config.storeName.toUpperCase(), { continued: false });
  doc.fontSize(9).font('Helvetica').fillColor('#555').text(config.storeAddress).text(`GSTIN: ${config.storeGstin}`);
  doc.moveDown(0.5).fillColor('#000').fontSize(14).font('Helvetica-Bold').text('TAX INVOICE', { align: 'right' });
  doc.fontSize(9).font('Helvetica')
    .text(`Invoice no: ${order.invoiceNumber || '-'}`, { align: 'right' })
    .text(`Order no: ${order.orderNumber}`, { align: 'right' })
    .text(`Date: ${new Date(order.payment?.paidAt || order.createdAt).toLocaleDateString('en-IN')}`, { align: 'right' })
    .text(`Payment: ${order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Prepaid (online)'}`, { align: 'right' });

  const a = order.shippingAddress;
  doc.moveDown().font('Helvetica-Bold').text('Bill / Ship to').font('Helvetica')
    .text(a.name).text(a.line1).text(a.line2 || '').text(`${a.city}, ${a.state} ${a.pincode}`).text(`Phone: ${a.phone}`)
    .text(user?.email || '');

  // Items table
  // x position and width of each column (A4 content area runs from x=48 to x=547).
  const cols = [48, 232, 262, 342, 387, 462];
  const widths = [180, 26, 76, 40, 70, 85];
  const header = ['Item', 'Qty', 'Rate', 'GST %', 'GST', 'Amount'];
  const cell = (text, i, yPos) => doc.text(text, cols[i], yPos, { width: widths[i], align: i === 0 ? 'left' : 'right' });
  let y = doc.y + 16;
  doc.font('Helvetica-Bold');
  header.forEach((h, i) => cell(h, i, y));
  doc.moveTo(48, y + 13).lineTo(547, y + 13).stroke();
  y += 20;
  doc.font('Helvetica');

  const { subtotal, discount } = order.pricing;
  for (const item of order.items) {
    const rate = gstRateFor(item.price);
    const share = subtotal ? item.lineTotal - (discount * item.lineTotal) / subtotal : 0;
    const row = [`${item.name}\n${item.size} / ${item.color}  (${item.sku})`, String(item.qty), money(item.price), `${rate}%`, money(gstIncluded(share, rate)), money(share)];
    row.forEach((c, i) => cell(c, i, y));
    y += 30;
  }
  doc.moveTo(48, y).lineTo(547, y).stroke();
  y += 10;

  const totals = [
    ['Subtotal', money(subtotal)],
    ...(discount ? [[`Discount${order.coupon?.code ? ` (${order.coupon.code})` : ''}`, `- ${money(discount)}`]] : []),
    ['Shipping', order.pricing.shipping ? money(order.pricing.shipping) : 'Free'],
    ...(order.pricing.codFee ? [['COD charges', money(order.pricing.codFee)]] : []),
    ['GST included', money(order.pricing.gst)],
  ];
  for (const [k, v] of totals) {
    doc.text(k, 342, y).text(v, 462, y, { width: 85, align: 'right' });
    y += 15;
  }
  doc.font('Helvetica-Bold').fontSize(11).text('Total', 342, y + 4).text(money(order.pricing.total), 442, y + 4, { width: 105, align: 'right' });

  doc.font('Helvetica').fontSize(8).fillColor('#777')
    .text('All prices are inclusive of GST. This is a computer-generated invoice and needs no signature.', 48, 760, { align: 'center', width: 499 });
  doc.end();
}
