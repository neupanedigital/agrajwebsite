import { createHash } from 'node:crypto';
import { JWT } from 'google-auth-library';

const tab = 'Website Orders';
const orderKey = 'agraj_order_reference';
const firstOrderRow = 3;
const columns = [
  ['Order reference', 282], ['Received (Nepal time)', 169], ['Customer', 167], ['Phone', 138],
  ['Email', 234], ['Delivery address', 270], ['Items', 430], ['Estimated subtotal', 147],
  ['Order status', 136], ['Store email', 138], ['Customer email', 138], ['Order record', 150],
];
const orderStates = ['New', 'Confirmed', 'Packed', 'Delivered', 'Cancelled'];
const colors = {
  burgundy: { red: .31, green: .063, blue: .125 },
  cream: { red: .98, green: .945, blue: .90 },
  white: { red: 1, green: 1, blue: 1 },
  ink: { red: .16, green: .10, blue: .10 },
  muted: { red: .39, green: .30, blue: .28 },
  amber: { red: 1, green: .93, blue: .77 },
  green: { red: .87, green: .95, blue: .89 },
  red: { red: .99, green: .89, blue: .87 },
};

function valueCell(value) {
  return { userEnteredValue: typeof value === 'number' ? { numberValue: value } : { stringValue: value } };
}

function setupRequests(sheetId) {
  const range = (startRowIndex, endRowIndex, startColumnIndex = 0, endColumnIndex = 11) =>
    ({ sheetId, startRowIndex, endRowIndex, startColumnIndex, endColumnIndex });
  const format = (range, properties) => ({ repeatCell: {
    range, cell: { userEnteredFormat: properties },
    fields: Object.keys(properties).map(key => `userEnteredFormat.${key}`).join(','),
  } });
  const resize = (dimension, startIndex, endIndex, properties) => ({ updateDimensionProperties: {
    range: { sheetId, dimension, startIndex, endIndex }, properties, fields: Object.keys(properties).join(','),
  } });
  const statusRule = (value, startColumnIndex, endColumnIndex, backgroundColor) => ({ addConditionalFormatRule: {
    index: 0, rule: {
      ranges: [range(firstOrderRow, undefined, startColumnIndex, endColumnIndex)],
      booleanRule: { condition: { type: 'TEXT_EQ', values: [{ userEnteredValue: value }] },
        format: { backgroundColor, textFormat: { bold: true } } },
    },
  } });

  return [
    { addSheet: { properties: { sheetId, title: tab, index: 0, tabColorStyle: { rgbColor: colors.burgundy },
      gridProperties: { rowCount: 100, columnCount: columns.length, frozenRowCount: firstOrderRow, hideGridlines: true } } } },
    { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, fields: 'userEnteredValue', rows: [
      { values: [valueCell('Agraj Foods | Website orders')] },
      { values: [valueCell('Newest orders first · Nepal time · Amounts in NPR')] },
      { values: columns.map(([label]) => valueCell(label)) },
    ] } },
    { mergeCells: { range: range(0, 1, 0, 7), mergeType: 'MERGE_ALL' } },
    { mergeCells: { range: range(1, 2, 0, 7), mergeType: 'MERGE_ALL' } },
    { addBanding: { bandedRange: { range: range(2), rowProperties: {
      headerColorStyle: { rgbColor: colors.burgundy },
      firstBandColorStyle: { rgbColor: colors.white }, secondBandColorStyle: { rgbColor: colors.cream },
    } } } },
    format(range(0, 1), { backgroundColor: colors.burgundy, verticalAlignment: 'MIDDLE',
      textFormat: { fontFamily: 'Arial', fontSize: 18, bold: true, foregroundColor: colors.white } }),
    format(range(1, 2), { backgroundColor: colors.cream, verticalAlignment: 'MIDDLE',
      textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: colors.muted } }),
    format(range(2, 3), { backgroundColor: colors.burgundy, verticalAlignment: 'MIDDLE',
      textFormat: { fontFamily: 'Arial', fontSize: 10, bold: true, foregroundColor: colors.white } }),
    format(range(firstOrderRow), { verticalAlignment: 'TOP', wrapStrategy: 'WRAP',
      textFormat: { fontFamily: 'Arial', fontSize: 10, foregroundColor: colors.ink } }),
    format(range(firstOrderRow, undefined, 1, 2), { numberFormat: { type: 'DATE_TIME', pattern: 'dd mmm yyyy, hh:mm' } }),
    format(range(firstOrderRow, undefined, 7, 8), { numberFormat: { type: 'NUMBER', pattern: '"Rs. "#,##0.00' } }),
    resize('ROWS', 0, 1, { pixelSize: 42 }), resize('ROWS', 1, 2, { pixelSize: 30 }), resize('ROWS', 2, 3, { pixelSize: 33 }),
    ...columns.map(([, pixelSize], index) => resize('COLUMNS', index, index + 1, { pixelSize })),
    resize('COLUMNS', 11, 12, { hiddenByUser: true }),
    { setBasicFilter: { filter: { range: range(2) } } },
    { setDataValidation: { range: range(firstOrderRow, undefined, 8, 9), rule: {
      condition: { type: 'ONE_OF_LIST', values: orderStates.map(userEnteredValue => ({ userEnteredValue })) },
      strict: true, showCustomUi: true,
    } } },
    statusRule('New', 8, 9, colors.amber), statusRule('Delivered', 8, 9, colors.green),
    statusRule('Cancelled', 8, 9, colors.red), statusRule('Sent', 9, 11, colors.green),
    statusRule('Pending', 9, 11, colors.amber), statusRule('Check delivery', 9, 11, colors.red),
  ];
}

export function openOrderSheet({ spreadsheetId, clientEmail, privateKey }) {
  if (!/^[\w-]+$/.test(spreadsheetId ?? '') || !clientEmail || !privateKey?.trim()) {
    throw new Error('Google Sheets credentials and spreadsheet ID are required.');
  }
  const auth = new JWT({ email: clientEmail, key: privateKey.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/spreadsheets'] });
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
  let initialized;
  async function request(path, data) {
    const result = await auth.request({ url: base + path, method: data ? 'POST' : 'GET', data, timeout: 7000, retry: false });
    return result.data;
  }

  async function ensureTab() {
    const { sheets = [] } = await request('?fields=sheets(properties(sheetId,title))');
    const existing = sheets.find(sheet => sheet.properties.title === tab)?.properties;
    if (existing) {
      const header = await request(`/values/${encodeURIComponent(`'${tab}'!A3:L3`)}`);
      if (!columns.every(([label], index) => header.values?.[0]?.[index] === label)) {
        throw new Error(`Existing ${tab} tab has different columns. Its contents were preserved.`);
      }
      return existing.sheetId;
    }

    let sheetId = 20702070;
    while (sheets.some(sheet => sheet.properties.sheetId === sheetId)) sheetId++;
    try {
      await request(':batchUpdate', { requests: setupRequests(sheetId) });
      return sheetId;
    } catch (error) {
      const current = await request('?fields=sheets(properties(sheetId,title))');
      if (!current.sheets?.some(sheet => sheet.properties.title === tab)) throw error;
      const header = await request(`/values/${encodeURIComponent(`'${tab}'!A3:L3`)}`);
      if (!columns.every(([label], index) => header.values?.[0]?.[index] === label)) throw error;
      return current.sheets.find(sheet => sheet.properties.title === tab).properties.sheetId;
    }
  }

  function initialize() {
    initialized ??= ensureTab().catch(error => { initialized = undefined; throw error; });
    return initialized;
  }

  const orderFilter = id => ({ developerMetadataLookup: { metadataKey: orderKey, metadataValue: id } });

  async function findOrder(id) {
    const result = await request('/values:batchGetByDataFilter', { dataFilters: [orderFilter(id)], valueRenderOption: 'UNFORMATTED_VALUE' });
    const row = result.valueRanges?.[0]?.valueRange?.values?.[0];
    if (row?.[0] !== id) return null;
    return { ...JSON.parse(row[11]), customerEmailSent: row[10] === 'Sent' };
  }

  async function save(order, customer) {
    const sheetId = await initialize();
    const { id, products, subtotal } = order;
    const nepalDate = (Date.now() + 345 * 60_000) / 86_400_000 + 25_569;
    const itemLines = products.map(item => `${item.quantity} × ${item.name} (${item.weight})`).join('\n');
    const values = [id, nepalDate, customer.name, customer.phone, customer.email, customer.address, itemLines,
      subtotal, 'New', 'Pending', 'Pending', JSON.stringify(order)].map(valueCell);
    const row = { sheetId, dimension: 'ROWS', startIndex: firstOrderRow, endIndex: firstOrderRow + 1 };
    // Sheets applies the batch atomically. A repeated metadata ID prevents a second order row.
    const hash = createHash('sha256').update(id).digest().readUInt32BE();
    for (let attempt = 0; attempt < 3; attempt++) {
      const metadataId = (hash + attempt) % 2_147_483_646 + 1;
      try {
        await request(':batchUpdate', { requests: [
          { insertDimension: { range: row, inheritFromBefore: false } },
          { updateCells: { start: { sheetId, rowIndex: firstOrderRow, columnIndex: 0 }, rows: [{ values }], fields: 'userEnteredValue' } },
          { createDeveloperMetadata: { developerMetadata: { metadataId, metadataKey: orderKey, metadataValue: id,
            visibility: 'DOCUMENT', location: { dimensionRange: row } } } },
        ] });
        return { created: true, receipt: order };
      } catch (error) {
        const receipt = await findOrder(id);
        if (receipt) return { created: false, receipt };
        if (attempt === 2 || ![400, 409].includes(error.response?.status) || !/metadata.*(already|exist)|already.*metadata/i.test(error.message)) throw error;
      }
    }
  }

  async function recordEmails(id, storeSent, customerSent) {
    const values = Array(9).fill(null).concat(storeSent ? 'Sent' : 'Check delivery', customerSent ? 'Sent' : 'Check delivery');
    const result = await request('/values:batchUpdateByDataFilter', {
      valueInputOption: 'RAW', data: [{ dataFilter: orderFilter(id), majorDimension: 'ROWS', values: [values] }],
    });
    if (result.totalUpdatedCells !== 2) throw new Error('Could not update both email statuses for the order.');
  }

  return { initialize, save, recordEmails };
}
