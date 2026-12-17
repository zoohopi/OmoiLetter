"use client";

import { youtubeVideoId } from "./youtube";

export async function makeVideoCard(link: string): Promise<{ blob: Blob; title: string }> {
  const id = youtubeVideoId(link);
  if (!id) throw new Error("유튜브 영상 링크를 확인해 주세요.");
  const response = await fetch("/api/youtube-thumbnail", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ link }),
  });
  if (!response.ok) {
    const { error } = await response.json().catch(() => ({}));
    throw new Error(typeof error === "string" ? error : "유튜브 썸네일을 가져오지 못했어요.");
  }

  const { toCanvas } = await import("qrcode");
  const qr = document.createElement("canvas");
  // Use the canonical link without timestamp or playlist parameters.
  await toCanvas(qr, `https://youtu.be/${id}`, { scale: 5, margin: 4, errorCorrectionLevel: "M" });
  const image = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = 1800;
  canvas.height = 765;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    image.close();
    throw new Error("영상 카드를 만들지 못했어요.");
  }
  const thumbWidth = 1360;
  const thumbLeft = (canvas.width - thumbWidth) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(thumbLeft, 0, thumbWidth, canvas.height, 30);
  ctx.clip();
  ctx.fillStyle = "#181818";
  ctx.fillRect(thumbLeft, 0, thumbWidth, canvas.height);
  const scale = Math.min(thumbWidth / image.width, canvas.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
  image.close();
  ctx.restore();
  ctx.drawImage(qr, thumbLeft + thumbWidth + 12, canvas.height - qr.height);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("영상 카드를 저장하지 못했어요.")), "image/png");
  });
  return { blob, title: decodeURIComponent(response.headers.get("X-Video-Title") ?? "") };
}
