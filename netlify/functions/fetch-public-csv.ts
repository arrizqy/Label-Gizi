function validateAllowedSheetCsvUrl(rawUrl: string): URL {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('URL spreadsheet publik harus menggunakan protokol HTTPS.');
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHosts = ['docs.google.com', 'sheets.googleapis.com'];
  const isGoogleUserContent = host.endsWith('.googleusercontent.com');
  if (!allowedHosts.includes(host) && !isGoogleUserContent) {
    throw new Error('Hanya URL resmi Google Sheets (docs.google.com) yang diizinkan.');
  }
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host === '169.254.169.254'
  ) {
    throw new Error('Alamat URL tidak valid.');
  }
  return parsed;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const rawUrl = typeof body?.url === 'string' ? body.url.trim().slice(0, 600) : '';
    if (!rawUrl) {
      return jsonResponse({ error: 'URL spreadsheet publik wajib diisi.' }, 400);
    }

    const validatedUrl = validateAllowedSheetCsvUrl(rawUrl);
    let fetchTarget = validatedUrl.toString();
    const match = validatedUrl.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    if (
      match?.[1] &&
      !validatedUrl.searchParams.has('output') &&
      !validatedUrl.pathname.endsWith('/export')
    ) {
      fetchTarget = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
    }

    const response = await fetch(fetchTarget, {
      headers: { Accept: 'text/csv,text/plain' },
    });
    if (!response.ok) {
      return jsonResponse(
        {
          error: `Gagal mengambil CSV (${response.status}). Pastikan akses spreadsheet publik disetel ke "Anyone with the link can view".`,
        },
        400
      );
    }

    const text = await response.text();
    if (text.length > 2_000_000) {
      return jsonResponse({ error: 'Ukuran file CSV melebihi batas 2MB.' }, 413);
    }

    return jsonResponse({ csvText: text });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'URL tidak valid.';
    return jsonResponse({ error: msg }, 400);
  }
};
