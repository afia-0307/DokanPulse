/**
 * Formula-Safe CSV Export & Sanitized Communication Links.
 * Prefixes spreadsheet formula triggers (=, +, -, @, tab, CR) with single quote (').
 */

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

export function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  if (FORMULA_TRIGGER_RE.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildSafeCsv(rows = [], columns = []) {
  const header = columns.map((c) => escapeCsvCell(c.label)).join(',');
  const lines = rows.map((row) =>
    columns
      .map((c) => {
        const val = typeof c.value === 'function' ? c.value(row) : row[c.key];
        return escapeCsvCell(val);
      })
      .join(','),
  );
  return [header, ...lines].join('\r\n');
}

export function downloadCsv(filename, rows, columns) {
  const csvContent = buildSafeCsv(rows, columns);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Builds sanitized mailto: draft URL.
 */
export function buildSafeMailto(email = '', subject = '', body = '') {
  const cleanEmail = String(email || '').replace(/[^a-zA-Z0-9@._+-]/g, '');
  const params = new URLSearchParams();
  if (subject) params.set('subject', String(subject));
  if (body) params.set('body', String(body));
  return `mailto:${cleanEmail}?${params.toString()}`;
}

/**
 * Builds sanitized WhatsApp Web (wa.me) draft URL.
 */
export function buildSafeWhatsAppUrl(phone = '', message = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(String(message || ''));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
