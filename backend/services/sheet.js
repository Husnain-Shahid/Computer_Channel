// Excel 2003 XML spreadsheet. Untrusted text always uses an explicit String cell.
const { once } = require('node:events');
const escape = (v) =>
  String(v ?? '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
function row(values) {
  return (
    '<Row>' +
    values
      .map(
        (v) =>
          '<Cell><Data ss:Type="' +
          (typeof v === 'number' ? 'Number' : 'String') +
          '">' +
          escape(v) +
          '</Data></Cell>',
      )
      .join('') +
    '</Row>'
  );
}
async function sheet(res, cursor, headers, map) {
  res.attachment('computer-channel.xml').type('application/xml');
  res.write(
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
  );
  let i = 0;
  function start() {
    res.write(
      '<Worksheet ss:Name="Records ' + ++i + '"><Table>' + row(headers),
    );
  }
  start();
  let n = 0;
  const end = '</Table></Worksheet>';
  try {
    for await (const record of cursor) {
      if (res.destroyed) break;
      if (n === 60000) {
        res.write(end);
        start();
        n = 0;
      }
      if (!res.write(row(map(record)))) await once(res, 'drain');
      n++;
    }
    res.end(end + '</Workbook>');
  } finally {
    await cursor.close();
  }
}
module.exports = sheet;
