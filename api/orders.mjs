import { randomUUID } from 'node:crypto';
import { catalog } from '../dist/catalog.mjs';
import { openOrderMailer, orderMessages } from '../lib/order-mail.mjs';
import { openOrderSheet } from '../lib/order-sheet.mjs';

const availableProducts = new Map(catalog.filter(item => item.available).map(item => [item.id, item]));
const maxBodyBytes = 8192;
const referencePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const emailPattern = /^[a-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;

function customerField(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength ? value.trim() : '';
}

export function createOrderHandler(getServices) {
  return async function handleOrder(request) {
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) {
      return new Response(null, { status: 403 });
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return new Response(null, { status: 415 });
    }
    if (Number(request.headers.get('content-length')) > maxBodyBytes) {
      return new Response(null, { status: 413 });
    }

    let order;
    try {
      const body = await request.text();
      if (Buffer.byteLength(body) > maxBodyBytes) return new Response(null, { status: 413 });
      order = JSON.parse(body);
    } catch {
      return Response.json({ error: 'Please check your order details and try again.' }, { status: 400 });
    }

    const name = customerField(order?.name, 100);
    const phone = customerField(order?.phone, 32);
    const address = customerField(order?.address, 500);
    const email = customerField(order?.email, 254);
    const phoneDigits = phone.replace(/\D/g, '').length;
    if (!name || !address || phoneDigits < 7 || phoneDigits > 15 || !/^\+?[0-9() .-]+$/.test(phone) ||
        !emailPattern.test(email) || order?.website) {
      return Response.json({ error: 'Enter your name, a valid phone number and email address, and a delivery address.' }, { status: 400 });
    }

    const quantities = new Map();
    if (Array.isArray(order.items) && order.items.length <= availableProducts.size) {
      for (const line of order.items) {
        const item = availableProducts.get(line?.id);
        if (!item || quantities.has(item) || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
          return Response.json({ error: 'Please check your selected products and quantities.' }, { status: 400 });
        }
        quantities.set(item, line.quantity);
      }
    }
    if (!quantities.size) return Response.json({ error: 'Please select a product first.' }, { status: 400 });
    let services;
    try {
      services = getServices();
    } catch {
      return Response.json({ error: 'Direct ordering is currently unavailable. You can still order on Daraz or call 9851099988.' }, { status: 503 });
    }

    const id = order.reference ?? randomUUID();
    if (typeof id !== 'string' || !referencePattern.test(id)) {
      return Response.json({ error: 'This order reference is invalid. Reopen checkout and try again.' }, { status: 400 });
    }
    const products = [...quantities].map(([item, quantity]) => ({
      id: item.id,
      name: item.name,
      weight: item.weight,
      quantity,
      lineTotal: item.price * quantity,
    }));
    const subtotal = products.reduce((sum, item) => sum + item.lineTotal, 0);
    const customer = { name, phone, address, email };
    const receipt = { id, products, subtotal };
    const { sheet, mail } = services;

    let saved;
    try {
      saved = await sheet.save(receipt, customer);
    } catch {
      console.error('Order could not be recorded in Sheets. Check the spreadsheet setup and service account access.');
      return Response.json({ error: 'We could not confirm your order. Try again or call 9851099988 and quote reference ' + id + '.' }, { status: 502 });
    }
    if (!saved.created) return Response.json(saved.receipt);

    const [store, buyer] = await Promise.allSettled(orderMessages(receipt, customer).map(async message => mail.send(message)));
    const customerEmailSent = buyer.status === 'fulfilled';
    try {
      await sheet.recordEmails(id, store.status === 'fulfilled', customerEmailSent);
    } catch {
      console.error('Order was recorded, but email status could not be updated in Sheets.');
    }
    return Response.json({ ...receipt, customerEmailSent }, { status: 201 });
  };
}

let services;
export function getOrderServices(env = process.env) {
  return {
    sheet: openOrderSheet({ spreadsheetId: env.GOOGLE_SHEETS_ID, clientEmail: env.GOOGLE_SHEETS_CLIENT_EMAIL,
      privateKey: env.GOOGLE_SHEETS_PRIVATE_KEY }),
    mail: openOrderMailer(env.GMAIL_APP_PASSWORD),
  };
}

export default { fetch: createOrderHandler(() => services ??= getOrderServices()) };
