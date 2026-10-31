export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok)
    throw new Error('ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองอีกครั้ง');
  return response.json() as Promise<T>;
}
