"use strict";

module.exports = function parseCsv(contents, file) {
  const input = contents.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i=0; i<input.length; i++) {
    const ch=input[i];
    if (ch === '"') {
      if (quoted && input[i+1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (ch === "," || ch === "\n")) {
      row.push(field); field = "";
      if (ch === "\n") { rows.push(row); row=[]; }
    } else field += ch;
  }
  if (quoted) throw Error("Unclosed quotation in "+file);
  if (row.length || field) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  return rows.map(fields => {
    if (fields.length !== headers.length) throw Error("Column mismatch in "+file);
    return Object.fromEntries(headers.map((header,i) => [header,fields[i]]));
  });
};
