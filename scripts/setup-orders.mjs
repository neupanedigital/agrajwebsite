import { openOrderMailer } from '../lib/order-mail.mjs';
import { openOrderSheet } from '../lib/order-sheet.mjs';

const env = process.env;
const checks = [
  ['Google Sheets', async () => openOrderSheet({ spreadsheetId: env.GOOGLE_SHEETS_ID,
    clientEmail: env.GOOGLE_SHEETS_CLIENT_EMAIL, privateKey: env.GOOGLE_SHEETS_PRIVATE_KEY }).initialize()],
  ['Gmail', async () => openOrderMailer(env.GMAIL_APP_PASSWORD).verify()],
];

for (const [name, verify] of checks) {
  try {
    await verify();
    console.log(name === 'Google Sheets' ? 'Google Sheets is ready. Open the Website Orders tab in the configured spreadsheet.' : 'Gmail SMTP authentication succeeded.');
  } catch (error) {
    const status = error.response?.status ?? error.responseCode;
    const result = Number.isInteger(status) ? ` (status ${status})` : '';
    console.error(`${name} could not be verified${result}. Check the server environment variables and account access.`);
    process.exitCode = 1;
  }
}
