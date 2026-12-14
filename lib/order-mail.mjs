import nodemailer from 'nodemailer';

export const orderEmail = 'agrajfoods2070@gmail.com';
const money = new Intl.NumberFormat('en-NP', { style: 'currency', currency: 'NPR' });
const displayMoney = amount => money.format(amount);
const htmlEscape = value => String(value).replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export function openOrderMailer(appPassword) {
  if (!appPassword?.trim()) throw new Error('Gmail app password is required.');
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: orderEmail, pass: appPassword.replace(/\s/g, '') },
    connectionTimeout: 5000,
    greetingTimeout: 7000,
    socketTimeout: 10000,
  });
  return {
    verify: () => transport.verify(),
    send: message => transport.sendMail({
      from: { name: 'Agraj Foods', address: orderEmail },
      replyTo: orderEmail,
      ...message,
    }),
  };
}

export function orderMessages({ id, products, subtotal }, customer) {
  const summary = products.map(item =>
    `${item.quantity} × ${item.name} (${item.weight}, product ${item.id}) — ${displayMoney(item.lineTotal)}`);
  const subtotalLine = `Estimated subtotal: ${displayMoney(subtotal)}`;
  const next = 'Agraj Foods will contact you to confirm availability, delivery charges, and payment.';
  const reference = `Order reference: ${id}`;
  const storeNotice = {
    to: orderEmail,
    subject: `New Agraj Foods website order ${id}`,
    text: [reference, '', `Customer: ${customer.name}`, `Phone: ${customer.phone}`, `Email: ${customer.email}`,
      `Delivery address: ${customer.address}`, '', 'Items:', ...summary, '', subtotalLine,
      'Contact the customer to confirm availability, delivery charges, and payment.'].join('\n'),
  };
  const confirmation = {
    to: customer.email,
    subject: `Agraj Foods received your order request ${id}`,
    text: ['Thank you for ordering from Agraj Foods.', reference, '', 'Items:', ...summary, '', subtotalLine,
      next, 'Keep this reference for any follow-up.'].join('\n'),
    html: `<div style="background:#fff9f1;color:#281919;padding:24px;font-family:Arial,sans-serif">
      <div style="max-width:620px;margin:auto;background:#fffdf9;border:1px solid #eadbd0;border-radius:10px;overflow:hidden">
        <div style="background:#4e1020;color:white;padding:18px 22px;font-size:18px;font-weight:bold">Agraj Foods</div>
        <div style="padding:22px">
          <h1 style="font-size:24px;margin:0 0 12px">Order request received</h1>
          <p style="background:#f7ecdf;padding:12px;overflow-wrap:anywhere"><strong>Order reference</strong><br>${htmlEscape(id)}</p>
          <ul style="padding-left:22px">${summary.map(line => `<li style="padding:4px 0">${htmlEscape(line)}</li>`).join('')}</ul>
          <p><strong>${htmlEscape(subtotalLine)}</strong></p>
          <p>${next} Keep this reference for any follow-up.</p>
        </div>
      </div>
    </div>`,
  };
  return [storeNotice, confirmation];
}
