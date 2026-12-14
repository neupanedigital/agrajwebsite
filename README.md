# Agraj Foods storefront

Use `npm ci` to install dependencies and `npm run dev` to preview the storefront at `http://127.0.0.1:8766/`.

## Website orders

Enable the Google Sheets API in the service account's Google Cloud project. Share the destination spreadsheet with the service account as an editor. Keep the spreadsheet restricted to the people who handle orders since it contains customer contact and delivery details.

Set these server variables in Vercel. For local use, put them in the ignored `.env.local` file.

| Variable | Value |
| --- | --- |
| `GOOGLE_SHEETS_ID` | ID of the destination spreadsheet |
| `GOOGLE_SHEETS_CLIENT_EMAIL` | Google service account email |
| `GOOGLE_SHEETS_PRIVATE_KEY` | Complete PEM private key. Both literal line breaks and escaped `\n` line breaks work in Vercel. |
| `GMAIL_APP_PASSWORD` | App password from `agrajfoods2070@gmail.com` |

Use `npm run setup:orders` with the server variables loaded to create the formatted **Website Orders** tab and verify Gmail authentication. This check sends no email. Checkout can also create the tab on the first order. It preserves the other tabs in the spreadsheet.

Direct checkout saves the order in Google Sheets before sending separate emails to Agraj Foods and the customer. Use the **Order status** column to manage fulfilment and the two email columns to check notification results. The final price, delivery fees, and payment arrangements are confirmed with the customer after the request is received.
