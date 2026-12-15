// CSV parser for UTF-8/Big5 exports, including quoted commas, line breaks and escaped quotes.
export function parseCsvRows(text) {
  const rows = [];
  let row = [], field = "", quoted = false, closed = false;
  text = text.replace(/^\uFEFF/, "");
  const pushField = () => { row.push(field.trim()); field = ""; closed = false; };
  const pushRow = () => { pushField(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i+1] === '"') { field += '"'; i++; }
      else if (c === '"') { quoted = false; closed = true; }
      else field += c;
    } else if (c === ',') pushField();
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i+1] === '\n') i++; pushRow(); }
    else if (c === '"' && field === "" && !closed) quoted = true;
    else if (closed) { if (!/\s/.test(c)) throw new Error("Invalid CSV after closing quote"); }
    else if (c === '"') throw new Error("Invalid CSV quote");
    else field += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote");
  if (field || row.length || closed) pushRow();
  return rows;
}
