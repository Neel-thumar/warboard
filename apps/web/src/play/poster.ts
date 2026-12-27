/** Frames the world's picture of a finished game with its title, players and date. */
export type PosterText = { title: string; names: string; fact: string; moves: number };

export async function drawPoster(picture: HTMLCanvasElement, text: PosterText): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const value = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const sheet = value('--sheet', '#f2ede2');
  const ink = value('--ink', '#1c1a17');
  const soft = value('--soft', '#6a645a');
  const title = value('--font-title', 'serif');
  const body = value('--font-text', 'serif');

  const W = 1200;
  const H = 1700;
  const margin = 60;
  const box = { x: margin, y: margin, w: W - margin * 2, h: 1290 };
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = sheet;
  g.fillRect(0, 0, W, H);
  // Cover, like a picture in a mount.
  const scale = Math.max(box.w / picture.width, box.h / picture.height);
  const sw = box.w / scale;
  const sh = box.h / scale;
  g.imageSmoothingQuality = 'high';
  g.drawImage(picture, (picture.width - sw) / 2, (picture.height - sh) / 2, sw, sh, box.x, box.y, box.w, box.h);

  g.textAlign = 'center';
  g.fillStyle = ink;
  let size = 76;
  do g.font = `${size}px ${title}`;
  while (g.measureText(text.title).width > box.w && --size > 30);
  g.fillText(text.title, W / 2, 1462);
  g.font = `34px ${body}`;
  g.fillText(text.names, W / 2, 1530, box.w);
  g.fillStyle = soft;
  g.font = `27px ${body}`;
  const date = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  g.fillText(`${text.fact} · ${text.moves} ${text.moves === 1 ? 'move' : 'moves'} · ${date}`, W / 2, 1582, box.w);
  g.font = `22px ${body}`;
  g.fillText('Small Wars', W / 2, 1645);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}

export async function keepPoster(blob: Blob) {
  const file = new File([blob], 'small-wars.png', { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
