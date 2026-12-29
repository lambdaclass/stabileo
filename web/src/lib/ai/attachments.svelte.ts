import type { ImageMediaType, LlmImage } from './providers/types';
import { plainContext } from '../theme/ink';

export const ACCEPTED_IMAGE_TYPES: readonly ImageMediaType[] = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_IMAGES_PER_MESSAGE = 4;
export const MAX_IMAGE_SIDE = 1600;
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;

export interface AiImage extends LlmImage {
  name: string;
  width: number;
  height: number;
  /** What the model is told with it, after the user's words: a DXF's frame and lines in metres. */
  context?: string;
}

/** A drawing the chat takes beside images where drawings are taken: a DXF or a DWG. */
export const isDxfFile = (f: Pick<File, 'name'>): boolean => /\.(dxf|dwg)$/i.test(f.name);

export type AttachRefusal = 'type' | 'tooMany' | 'tooLarge' | 'unreadable' | 'unavailable';

export class AttachError extends Error {
  constructor(readonly reason: AttachRefusal) {
    super(reason);
    this.name = 'AttachError';
  }
}

export interface DecodedImage { width: number; height: number; source: CanvasImageSource; close?: () => void }

export interface ImageCodec {
  decode(file: Blob): Promise<DecodedImage>;
  encode(img: DecodedImage, width: number, height: number, type: ImageMediaType, quality: number): Promise<Blob>;
}

export function isAcceptedImage(type: string): type is ImageMediaType {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type);
}

export function fittedSize(width: number, height: number, max = MAX_IMAGE_SIDE): { width: number; height: number; scaled: boolean } {
  const long = Math.max(width, height);
  if (long <= max) return { width, height, scaled: false };
  const k = max / long;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)), scaled: true };
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export const browserCodec: ImageCodec = {
  async decode(file) {
    const bmp = await createImageBitmap(file);
    return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close() };
  },
  async encode(img, width, height, type, quality) {
    // What the AI reads, the same in either theme: a plain context, never the theme's.
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const ctx = plainContext(canvas);
    if (!ctx) throw new AttachError('unreadable');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img.source, 0, 0, width, height);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new AttachError('unreadable'))), type, quality));
  },
};

/**
 * An image file as it goes to the AI: PNG, JPEG or WebP, its longer side at most
 * `MAX_IMAGE_SIDE`, at most `MAX_IMAGE_BYTES`. A large one is scaled down in its own format and,
 * still too heavy, written again as JPEG.
 */
export async function prepareImage(file: File, codec: ImageCodec = browserCodec): Promise<AiImage> {
  if (!isAcceptedImage(file.type)) throw new AttachError('type');
  if (file.size > MAX_SOURCE_BYTES) throw new AttachError('tooLarge');
  let img: DecodedImage;
  try {
    img = await codec.decode(file);
  } catch {
    throw new AttachError('unreadable');
  }
  try {
    const fit = fittedSize(img.width, img.height);
    const base = { name: file.name, width: fit.width, height: fit.height };
    if (!fit.scaled && file.size <= MAX_IMAGE_BYTES) return { ...base, mediaType: file.type, data: await blobToBase64(file) };
    let out = await codec.encode(img, fit.width, fit.height, file.type, 0.9);
    let mediaType: ImageMediaType = file.type;
    if (out.size > MAX_IMAGE_BYTES) {
      out = await codec.encode(img, fit.width, fit.height, 'image/jpeg', 0.85);
      mediaType = 'image/jpeg';
    }
    if (out.size > MAX_IMAGE_BYTES) throw new AttachError('tooLarge');
    return { ...base, mediaType, data: await blobToBase64(out) };
  } finally {
    img.close?.();
  }
}

export class AttachmentTray {
  items = $state<AiImage[]>([]);
  refusal = $state<AttachRefusal | null>(null);
  pending = $state(0);

  /** Reads a DXF or DWG into a picture and its context (PRO); null where drawings are not taken. */
  dxfReader = $state<((file: File) => Promise<AiImage>) | null>(null);
  planRouter = $state<((files: File[]) => File[]) | null>(null);

  constructor(private readonly codec: ImageCodec = browserCodec) {}

  get full(): boolean { return this.items.length + this.pending >= MAX_IMAGES_PER_MESSAGE; }

  /** Every file that is an image, or a DXF where drawings are taken, in order, while there is room; the first refusal is kept to show. */
  async add(files: Iterable<File>): Promise<void> {
    this.refusal = null;
    const jobs: Array<Promise<AiImage | null>> = [];
    const offered = this.planRouter ? this.planRouter([...files]) : files;
    for (const file of offered) {
      const dxf = isDxfFile(file) && this.dxfReader;
      if (!dxf && !isAcceptedImage(file.type)) { this.refusal ??= 'type'; continue; }
      if (this.full) { this.refusal ??= 'tooMany'; continue; }
      this.pending++;
      jobs.push((dxf ? dxf(file) : prepareImage(file, this.codec)).catch((err: unknown) => {
        this.refusal ??= err instanceof AttachError ? err.reason : 'unreadable';
        return null;
      }).finally(() => { this.pending--; }));
    }
    const ready = (await Promise.all(jobs)).filter((x): x is AiImage => x !== null);
    this.items = [...this.items, ...ready].slice(0, MAX_IMAGES_PER_MESSAGE);
  }

  refuse(reason: AttachRefusal): void {
    this.refusal = reason;
  }

  remove(index: number): void {
    this.items = this.items.filter((_, i) => i !== index);
    this.refusal = null;
  }

  take(): AiImage[] {
    const out = this.items;
    this.items = [];
    this.refusal = null;
    return out;
  }

  clear(): void {
    this.items = [];
    this.refusal = null;
  }
}

export const dataUrl = (img: LlmImage): string => `data:${img.mediaType};base64,${img.data}`;
