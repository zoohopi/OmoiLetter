"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// 정면 → 왼쪽 20° → 오른쪽 20° → 정면을 반복 (원래 360° 회전 영상: book-rotation-s25-smooth)
const MEDIA = "/product-book/video/book-rotation-s25-smooth";
const subscribe = () => () => {};
// WebKit can play WebM while discarding its alpha. Use the transparent WebP
// animation there rather than letting a black rectangle cover the site.
const needsImage = () => /AppleWebKit/.test(navigator.userAgent) && !/(Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent);

export default function BookTurn() {
  const video = useRef<HTMLVideoElement>(null);
  const imageFallback = useSyncExternalStore(subscribe, needsImage, () => false);
  const [near, setNear] = useState(false); // 섹션 근처에 와야 영상을 받는다 (그 전엔 포스터만)

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    player.defaultPlaybackRate = 0.8;
    player.playbackRate = 0.8;
    const loader = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNear(true);
      loader.disconnect();
    }, { rootMargin: "800px 0px" });
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) void player.play().catch(() => {});
      else player.pause();
    });
    loader.observe(player);
    observer.observe(player);
    return () => { loader.disconnect(); observer.disconnect(); };
  }, [imageFallback]);

  // 영상을 받기 시작하면 화면에 보이는 중일 때 바로 재생
  useEffect(() => {
    const player = video.current;
    if (!near || !player) return;
    player.playbackRate = 0.8;
    const r = player.getBoundingClientRect();
    if (r.bottom > 0 && r.top < innerHeight) void player.play().catch(() => {});
  }, [near]);

  return <section className="product-book" aria-label="오모이레터 편지책">
    {imageFallback ? (
      // Animated WebP retains transparency on Safari, including iPhone/iPad.
      // eslint-disable-next-line @next/next/no-img-element
      <img className="product-book__turn" src={`${MEDIA}-08x.webp`} width={960} height={960} alt="회전하는 오모이레터 편지책" />
    ) : (
      <video
        className="product-book__turn"
        ref={video}
        src={near ? `${MEDIA}.webm` : undefined}
        poster={`${MEDIA}-poster.webp`}
        width={960}
        height={960}
        loop
        muted
        playsInline
        preload={near ? "auto" : "none"}
        aria-label="회전하는 오모이레터 편지책"
      />
    )}
    <p className="product-book__price"><strong>하드커버 49,000원</strong><span aria-hidden="true"> · </span><strong>소프트커버 29,000원</strong></p>
    <p className="product-book__caption">사진과 마음이 담긴 한 권의 편지책</p>
    <p className="product-book__note">사진 30페이지 기준 · 편지 전용 페이지 제외<br />사진 10페이지 추가당 5,000원 · 배송비 3,000원</p>
    <p className="product-book__note">8×8 · 211 × 211mm</p>
  </section>;
}
