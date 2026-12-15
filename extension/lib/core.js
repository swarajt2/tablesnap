/**
 * TableSnap Core Library — Pure JS table normalization, CSV/TSV/Markdown/JSON export,
 * native multi-sheet Excel (.xlsx) OpenXML writer (zero dependencies), and Pro license verification.
 */
(function (global) {
  const FREE_ROW_LIMIT = 50;
  const DODO_API_BASE = "https://live.dodopayments.com";
  // Placeholder product ID until added on Dodo dashboard (site links directly to checkout once live)
  const PRO_CHECKOUT_URL = "https://swarajt2.github.io/tablesnap/#pricing";

  // Dedicated ECDSA P-256 public key for TableSnap offline fallback licenses (generated locally)
  const LICENSE_PUB_JWK = {
    kty: "EC",
    crv: "P-256",
    x: "2_wjS62oWTCgNRIPuLOxA-OGiGqdQLa7fR7oulcgGc8",
    y: "6oobv41zGkBZiHrQQT0Yo9qU_7VPM28ZoJTQcEDX0Vw",
  };

  function cleanCellText(text, opts = {}) {
    let s = String(text ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
    if (opts.normalizeNumbers) {
      const m = s.match(/^([+-])?\s*[$€£₹¥]?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(%)?$/);
      if (m) {
        const sign = m[1] || "";
        const intPart = m[2].replace(/,/g, "");
        const frac = m[3] ? "." + m[3] : "";
        const num = Number(`${sign}${intPart}${frac}`);
        if (Number.isFinite(num)) {
          return m[4] ? String(num / 100) : String(num);
        }
      }
    }
    return s;
  }

  /**
   * Expand a grid of cell descriptors ({ text, colspan, rowspan }) into a rectangular 2D string array.
   */
  function expandSpanGrid(rawRows, opts = {}) {
    const grid = [];
    const occupied = new Map();
    const key = (r, c) => `${r},${c}`;

    for (let r = 0; r < rawRows.length; r++) {
      const rowOut = [];
      let col = 0;
      const cells = rawRows[r] || [];

      const fillOccupied = () => {
        while (occupied.has(key(r, col))) {
          rowOut[col] = occupied.get(key(r, col));
          col++;
        }
      };

      fillOccupied();
      for (const cell of cells) {
        fillOccupied();
        const text = cleanCellText(cell?.text ?? cell, opts);
        const cs = Math.max(1, Math.min(50, Number(cell?.colspan) || 1));
        const rs = Math.max(1, Math.min(200, Number(cell?.rowspan) || 1));

        for (let dc = 0; dc < cs; dc++) {
          rowOut[col + dc] = text;
        }
        if (rs > 1) {
          for (let dr = 1; dr < rs; dr++) {
            for (let dc = 0; dc < cs; dc++) {
              occupied.set(key(r + dr, col + dc), text);
            }
          }
        }
        col += cs;
      }
      fillOccupied();
      grid.push(rowOut);
    }

    const maxCols = grid.reduce((m, row) => Math.max(m, row.length), 0);
    const normalized = grid
      .map((row) => {
        const padded = row.slice();
        while (padded.length < maxCols) padded.push("");
        return padded;
      })
      .filter((row) => !opts.dropEmptyRows || row.some((v) => v !== ""));

    return normalized;
  }

  function filterColumns(rows, selectedCols) {
    if (!selectedCols || !selectedCols.length) return rows;
    const valid = selectedCols.filter((i) => Number.isInteger(i) && i >= 0);
    return rows.map((row) => valid.map((i) => row[i] ?? ""));
  }

  function applyRowLimit(rows, isPro) {
    if (isPro) return { rows, truncated: false, totalRows: rows.length };
    // Keep header row + up to FREE_ROW_LIMIT data rows
    const maxTotal = FREE_ROW_LIMIT + 1;
    if (rows.length <= maxTotal) return { rows, truncated: false, totalRows: rows.length };
    return { rows: rows.slice(0, maxTotal), truncated: true, totalRows: rows.length };
  }

  function escapeCsvCell(val) {
    const s = String(val ?? "");
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function toCSV(rows, withBom = true) {
    const body = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n");
    return (withBom ? "\uFEFF" : "") + body + "\r\n";
  }

  function toTSV(rows) {
    return rows
      .map((r) => r.map((v) => String(v ?? "").replace(/[\t\r\n]+/g, " ")).join("\t"))
      .join("\n");
  }

  function toMarkdown(rows) {
    if (!rows.length) return "";
    const esc = (v) => String(v ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    const header = rows[0];
    const lines = [
      "| " + header.map(esc).join(" | ") + " |",
      "| " + header.map(() => "---").join(" | ") + " |",
    ];
    for (let i = 1; i < rows.length; i++) {
      lines.push("| " + rows[i].map(esc).join(" | ") + " |");
    }
    return lines.join("\n") + "\n";
  }

  function toJSON(rows) {
    if (!rows.length) return "[]";
    const headers = rows[0].map((h, i) => {
      const clean = String(h || "").trim();
      return clean || `col_${i + 1}`;
    });
    // Ensure unique header names
    const seen = new Map();
    const uniq = headers.map((h) => {
      const n = (seen.get(h) || 0) + 1;
      seen.set(h, n);
      return n === 1 ? h : `${h}_${n}`;
    });
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const obj = {};
      for (let c = 0; c < uniq.length; c++) {
        obj[uniq[c]] = rows[i][c] ?? "";
      }
      out.push(obj);
    }
    return JSON.stringify(out, null, 2);
  }

  // ---- Pure Zero-Dependency OpenXML (.xlsx) Builder (Stored ZIP) ----
  function xmlEscape(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;")
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  }

  function colIndexToLetter(idx) {
    let n = idx + 1;
    let out = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function sanitizeSheetName(name, idx) {
    const cleaned = String(name || `Sheet${idx + 1}`)
      .replace(/[\\/*?:[\]]/g, " ")
      .trim()
      .slice(0, 31);
    return cleaned || `Sheet${idx + 1}`;
  }

  function buildWorksheetXml(rows) {
    const rowXml = [];
    for (let r = 0; r < rows.length; r++) {
      const cells = [];
      for (let c = 0; c < rows[r].length; c++) {
        const ref = `${colIndexToLetter(c)}${r + 1}`;
        const raw = String(rows[r][c] ?? "");
        const styleAttr = r === 0 ? ' s="1"' : "";
        if (r > 0 && raw !== "" && /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw) && raw.length <= 15) {
          cells.push(`<c r="${ref}"${styleAttr}><v>${raw}</v></c>`);
        } else {
          cells.push(`<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${xmlEscape(raw)}</t></is></c>`);
        }
      }
      rowXml.push(`<row r="${r + 1}">${cells.join("")}</row>`);
    }
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetData>${rowXml.join("")}</sheetData>` +
      `</worksheet>`
    );
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function buildStoredZip(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const dataBytes = typeof f.data === "string" ? enc.encode(f.data) : f.data;
      const crc = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0, true);
      lv.setUint16(8, 0, true); // stored
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0x5921, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0x5921, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + dataBytes.length;
    }

    const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  /**
   * Build a valid multi-sheet Excel .xlsx Uint8Array.
   * @param {Array<{name: string, rows: string[][]}>} sheets
   */
  function toXLSX(sheets) {
    const safeSheets = (sheets && sheets.length ? sheets : [{ name: "Table1", rows: [[]] }]).map((s, idx) => ({
      name: sanitizeSheetName(s.name, idx),
      rows: s.rows || [[]],
    }));

    const sheetOverrides = safeSheets
      .map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
      .join("");
    const contentTypes =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      sheetOverrides +
      `</Types>`;

    const rootRels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`;

    const sheetTags = safeSheets
      .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join("");
    const workbook =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets>${sheetTags}</sheets></workbook>`;

    const wbRelsList = safeSheets
      .map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`)
      .join("");
    const wbRels =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      wbRelsList +
      `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`;

    const styles =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
      `</styleSheet>`;

    const files = [
      { name: "[Content_Types].xml", data: contentTypes },
      { name: "_rels/.rels", data: rootRels },
      { name: "xl/workbook.xml", data: workbook },
      { name: "xl/_rels/workbook.xml.rels", data: wbRels },
      { name: "xl/styles.xml", data: styles },
      ...safeSheets.map((s, i) => ({
        name: `xl/worksheets/sheet${i + 1}.xml`,
        data: buildWorksheetXml(s.rows),
      })),
    ];

    return buildStoredZip(files);
  }

  // ---- License Verification (Dodo Payments + Offline ECDSA P-256 fallback) ----
  function b64UrlToBytes(str) {
    const pad = "=".repeat((4 - (str.length % 4)) % 4);
    const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function verifyOfflineKey(rawKey) {
    const key = String(rawKey || "").trim();
    const parts = key.split(".");
    if (parts.length !== 3 || parts[0] !== "TS1") {
      return { valid: false, plan: "free", reason: "invalid_format" };
    }
    try {
      const pubKey = await crypto.subtle.importKey(
        "jwk",
        LICENSE_PUB_JWK,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      const ok = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pubKey,
        b64UrlToBytes(parts[2]),
        new TextEncoder().encode(`TS1.${parts[1]}`)
      );
      if (!ok) return { valid: false, plan: "free", reason: "bad_signature" };
      const payload = JSON.parse(new TextDecoder().decode(b64UrlToBytes(parts[1])));
      if (payload.exp && Date.now() > Number(payload.exp)) {
        return { valid: false, plan: "free", reason: "expired" };
      }
      return { valid: true, plan: payload.plan || "pro", email: payload.email || null };
    } catch {
      return { valid: false, plan: "free", reason: "verify_error" };
    }
  }

  async function activateLicense(rawKey) {
    const key = String(rawKey || "").trim();
    if (!key) return { valid: false, reason: "empty" };
    if (key.startsWith("TS1.")) return verifyOfflineKey(key);

    const res = await fetch(`${DODO_API_BASE}/licenses/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ license_key: key, name: "TableSnap Browser" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { valid: false, reason: data.message || `HTTP ${res.status}` };
    }
    return {
      valid: true,
      plan: "pro",
      activationId: data.id || data.license_key_instance_id || "active",
      email: data.customer_email || null,
    };
  }

  const api = {
    FREE_ROW_LIMIT,
    PRO_CHECKOUT_URL,
    cleanCellText,
    expandSpanGrid,
    filterColumns,
    applyRowLimit,
    toCSV,
    toTSV,
    toMarkdown,
    toJSON,
    toXLSX,
    verifyOfflineKey,
    activateLicense,
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.TableSnapCore = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
