// Image data URLs → bytes, files and canvas drawings, without loading a data: URL (a page's CSP may block those).

/** The bytes and MIME type inside a base64 data URL. */
export function dataUrlBytes(url: string): { bytes: Uint8Array<ArrayBuffer>; type: string } {
  const [head = '', b64 = ''] = url.split(',', 2);
  const type = /^data:([^;]+)/.exec(head)?.[1] ?? 'image/png';
  return { bytes: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), type };
}

/** A File for pasting, named after the emoji (":party_parrot:" → party_parrot.gif). */
export function dataUrlFile(url: string, name: string): File {
  const { bytes, type } = dataUrlBytes(url);
  return new File([bytes], `${name}.${type.split('/')[1] ?? 'png'}`, { type });
}

/** Draws an image data URL into `canvas`, scaled to fit and centred. */
export async function drawInto(canvas: HTMLCanvasElement, url: string): Promise<void> {
  const { bytes, type } = dataUrlBytes(url);
  const bmp = await createImageBitmap(new Blob([bytes], { type }));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const k = Math.min(canvas.width / bmp.width, canvas.height / bmp.height);
  const w = bmp.width * k;
  const h = bmp.height * k;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  bmp.close();
}
