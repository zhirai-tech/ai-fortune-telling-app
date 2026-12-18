function wrapText(ctx, text, maxWidth) {
  const chars = [...String(text || '')];
  const lines = [];
  let current = '';
  for (const char of chars) {
    const next = current + char;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrapped(ctx, text, x, y, maxWidth, lineHeight, maxLines = 6) {
  const lines = wrapText(ctx, text, maxWidth).slice(0, maxLines);
  for (const line of lines) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

export function createDecisionPoster(record) {
  const canvas = document.createElement('canvas');
  const width = 750;
  const height = 1080;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0b1422');
  bg.addColorStop(0.55, '#101b2c');
  bg.addColorStop(1, '#080e19');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(213, 183, 126, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(30, 30, width - 60, height - 60);

  ctx.fillStyle = '#d9bb86';
  ctx.font = '600 24px "Songti SC", "Noto Serif SC", serif';
  ctx.fillText('灵语 · 决策', 62, 92);

  ctx.fillStyle = '#f1e7d2';
  ctx.font = '700 42px "Songti SC", "Noto Serif SC", serif';
  ctx.fillText(record.primaryName || '起卦结果', 62, 150);

  ctx.fillStyle = 'rgba(229, 215, 190, 0.7)';
  ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(record.optionA ? `A ${record.optionA}` : '', 62, 194);
  ctx.fillText(record.optionB ? `B ${record.optionB}` : '', 62, 226);

  ctx.fillStyle = '#d9bb86';
  ctx.font = '700 68px "Songti SC", "Noto Serif SC", serif';
  ctx.fillText(record.phrase || '—', 62, 330);

  ctx.fillStyle = '#f1e7d2';
  ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(record.suggest || '', 62, 386);

  ctx.strokeStyle = 'rgba(213, 183, 126, 0.22)';
  ctx.beginPath();
  ctx.moveTo(62, 424);
  ctx.lineTo(width - 62, 424);
  ctx.stroke();

  ctx.fillStyle = '#d9bb86';
  ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('卦象', 62, 474);

  ctx.fillStyle = '#efe5d2';
  ctx.font = '400 27px "PingFang SC", "Microsoft YaHei", sans-serif';
  let y = drawWrapped(ctx, record.reading || '', 62, 520, width - 124, 44, 6);

  ctx.fillStyle = '#d9bb86';
  ctx.font = '600 24px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('怎么用这个结果', 62, y + 36);

  ctx.fillStyle = '#efe5d2';
  ctx.font = '400 25px "PingFang SC", "Microsoft YaHei", sans-serif';
  drawWrapped(ctx, record.nextStep || '', 62, y + 82, width - 124, 42, 5);

  ctx.fillStyle = 'rgba(229, 215, 190, 0.55)';
  ctx.font = '20px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('本内容仅供娱乐与自我探索，请勿迷信或照进现实。', 62, height - 100);
  ctx.fillText('命运没有标准答案，人生始终由自己书写。', 62, height - 68);

  return canvas.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl, filename = 'decision-poster.png') {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

export async function shareDataUrl(dataUrl, title, text) {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  const file = new File([blob], 'decision-poster.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title, text });
    return true;
  }
  downloadDataUrl(dataUrl);
  return false;
}
