"use client";

import Image from "next/image";
import "./book-making.css";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import BookPage, { type PageSpec } from "@/components/letter/BookPage";
import { designOf as sampleDesignOf } from "@/lib/letter/homeSampleDesigns";
import { HOME_LETTER_SAMPLES } from "@/lib/letter/homeLetterSamples";
import type { LetterPaperId } from "@/lib/letter/papers";
import ScaledPage from "@/components/letter/ScaledPage";
import { SAMPLE_DATE, SAMPLE_DESIGN, SAMPLE_NAME, SAMPLE_PAGES } from "@/lib/letter/sample";


// 넘기는 장 [앞면, 뒷면] — SAMPLE_PAGES 번호. 앞면은 오른쪽 면, 넘기면 뒷면이 다음 펼침의 왼쪽 면이 된다.
const SHEETS: [number, number | null][] = [
  [0, 1], // 표지 → 펼침 1 왼쪽
  [2, 3], // 펼침 1 오른쪽 → 펼침 2 왼쪽
  [4, 5], // 펼침 2 오른쪽 → 펼침 3 왼쪽
  [6, null], // 펼침 3 오른쪽 (마지막)
];

const PREVIEW_PAGES = SAMPLE_PAGES.map((page): PageSpec => {
  if (page.kind !== "leaf") return page;
  const layout = sampleDesignOf(SAMPLE_DESIGN).layouts.find(layout => layout.id === page.layout);
  if (!layout || page.side === layout.photoSide) return page;
  const paper = page.no as LetterPaperId;
  return { ...page, ...HOME_LETTER_SAMPLES[paper], letterPaper: paper };
});

// p.06 — 실제 편지책과 같은 템플릿·매거진 디자인으로 그린 샘플 한 권 (lib/letter/sample.ts)
export default function BookPreview() {
  const [page, setPage] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    const section = el?.closest("section");
    if (!el || !section) return;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const sheets = gsap.utils.toArray<HTMLElement>(".book__page", el);
      const model = el.querySelector(".book__model");
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          id: "book-pages",
          trigger: section,
          // Pin after the full book clears the viewport bottom, keeping the heading when space allows.
          start: () => {
            const headline = section.querySelector<HTMLElement>(".headline");
            if (!headline) return "top top";
            // 나타나기 애니메이션(translate)에 흔들리지 않게 offsetTop으로 잰다
            const y = (node: HTMLElement) => {
              let sum = 0;
              for (let n: HTMLElement | null = node; n; n = n.offsetParent as HTMLElement | null) sum += n.offsetTop;
              return sum;
            };
            const inner = section.querySelector<HTMLElement>(".inner");
            const zoom = inner ? Number.parseFloat(getComputedStyle(inner).zoom) || 1 : 1;
            const headlineOffset = (y(headline) - y(section as HTMLElement)) * zoom;
            const bar = document.querySelector<HTMLElement>(".topbar")?.getBoundingClientRect().height ?? 0;
            const stage = el.querySelector<HTMLElement>(".book__stage");
            const bookBottom = stage ? (y(stage) - y(section as HTMLElement) + stage.offsetHeight) * zoom : 0;
            const headingStart = headlineOffset - bar - 16;
            const bookStart = bookBottom - window.innerHeight + 32;
            return `top+=${Math.max(headingStart, bookStart)} top`;
          },
          end: () => `+=${window.innerHeight * 3.2}`,
          pin: true,
          scrub: .65,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
      gsap.set(sheets, { rotationY: 0 });
      const making = el.querySelector(".book-making");
      const selection = el.querySelector(".book-making__selection");
      const photos = gsap.utils.toArray<HTMLElement>(".book-making__photo", el);
      const make = el.querySelector(".book-making__make");
      const progress = el.querySelector(".book-making__progress");
      gsap.set(making, { autoAlpha: 1 });
      gsap.set(model, { autoAlpha: 0 });
      gsap.set(photos, { zIndex: (index) => index + 1 });
      for (const photo of photos) {
        const badge = photo.querySelector(".book-making__badge");
        tl.to(photo, { scale: .92, duration: .12 });
        tl.to(photo, { scale: 1, outlineColor: "#1683ff", duration: .24 });
        tl.to(badge, { scale: 1, duration: .35, ease: "back.out(3)" }, "<");
        tl.to({}, { duration: .1 });
      }
      tl.to(make, { autoAlpha: 1, duration: .2 });
      tl.to({}, { duration: .35 });
      tl.to(make, { scale: .89, duration: .13 });
      tl.to(make, { scale: 1, duration: .15 });
      tl.to(photos, {
        x: (index) => photos[1].offsetLeft - photos[index].offsetLeft,
        rotation: (index) => (index - 1) * 7,
        duration: .65,
        ease: "power2.inOut",
      });
      tl.to(selection, { autoAlpha: 0, scale: .86, duration: .3 });
      tl.addLabel("loading");
      tl.to({}, { duration: .45 });

      // 로딩 중에는 스크롤을 잠가서, 로딩이 끝나기 전에 뒤의 책이 펼쳐지지 않게 한다
      let lockY: number | null = null;
      const block = (e: Event) => e.preventDefault();
      const blockKeys = (e: KeyboardEvent) => {
        if ([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "End", "Home"].includes(e.key)) e.preventDefault();
      };
      const hold = () => { if (lockY !== null && Math.abs(window.scrollY - lockY) > 1) window.scrollTo({ top: lockY, behavior: "instant" }); };
      const unlock = () => {
        if (lockY === null) return;
        lockY = null;
        window.removeEventListener("wheel", block);
        window.removeEventListener("touchmove", block);
        window.removeEventListener("keydown", blockKeys);
        window.removeEventListener("scroll", hold);
      };
      const lock = () => {
        const st = tl.scrollTrigger;
        if (!st || lockY !== null) return;
        // 'loading' 라벨 바로 뒤(책이 펼쳐지기 전 멈춤 구간) 스크롤 위치에 고정한다
        lockY = st.start + (st.end - st.start) * ((tl.labels.loading + .2) / tl.duration());
        window.addEventListener("wheel", block, { passive: false });
        window.addEventListener("touchmove", block, { passive: false });
        window.addEventListener("keydown", blockKeys);
        window.addEventListener("scroll", hold);
        hold();
      };

      const loading = gsap.timeline({ paused: true, onComplete: unlock })
        .to(progress, { autoAlpha: 1, duration: .2 })
        .to(making, { autoAlpha: 0, duration: .25 }, "+=1.1")
        .to(model, { autoAlpha: 1, duration: .45 }, "<");

      tl.to(model, { xPercent: 50, duration: .4 }, "open");
      sheets.slice(0, -1).forEach((sheet, i) => {
        const at = i === 0 ? "open+=.4" : undefined;
        tl.to(sheet, { rotationY: -180, duration: 1 }, at);
        tl.to({}, { duration: .45 });
      });
      tl.to({}, { duration: .4 });
      let loadingStarted = false;
      tl.eventCallback("onUpdate", () => {
        const reachedLoading = tl.time() >= tl.labels.loading;
        if (reachedLoading !== loadingStarted) {
          loadingStarted = reachedLoading;
          if (reachedLoading) { loading.restart(); lock(); }
          else { loading.pause(0); unlock(); }
        }

        // 넘긴 장은 나중에 넘긴 것이 위로(왼쪽 면), 안 넘긴 장은 앞쪽 장이 위로(오른쪽 면)
        sheets.forEach((sheet, i) => {
          const over = Number(gsap.getProperty(sheet, "rotationY")) < -90;
          sheet.style.zIndex = String(over ? 10 + i : 10 - i);
        });
        const turned = sheets.slice(0, -1).filter((sheet) => Number(gsap.getProperty(sheet, "rotationY")) < -90).length;
        setPage(turned);
      });
      return unlock;
    });
    return () => mm.revert();
  }, []);
  const cls = (i: number) => `book__page ${page === i ? "is-active" : ""}`;

  return (
    <div className="book book--physical book--scroll" ref={root}>
      <div className="book__stage">
        <div className="book-making" aria-hidden="true">
          <div className="book-making__selection">
            <div className="book-making__tray">
              {[2, 1, 3].map((photo) => (
                <div key={photo} className="book-making__photo">
                  <Image src={`/sample/mag-${photo}.jpg`} alt="" width={320} height={232} />
                  <span className="book-making__badge">✓</span>
                </div>
              ))}
            </div>
            <span className="book-making__make">만들기</span>
          </div>
          <div className="book-making__progress">
            <p>사진과 편지를 책으로 엮는 중</p>
            <svg className="book-making__spinner" viewBox="0 0 56 56" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id="book-loading-ink">
                  <stop stopColor="#ed9879" />
                  <stop offset="1" stopColor="#ffda9d" />
                </linearGradient>
              </defs>
              <circle cx="28" cy="28" r="23" stroke="#fff6e640" strokeWidth="4" />
              <circle cx="28" cy="28" r="23" pathLength="100" stroke="url(#book-loading-ink)"
                strokeWidth="4" strokeDasharray="68 32" strokeLinecap="round" />
            </svg>
          </div>
        </div>
        <div className="book__ground" aria-hidden="true" />
        <div className="book__model">
          <div className="book__backboard" aria-hidden="true" />
          <div className="book__spine" aria-hidden="true"><span>Omoi Letter</span></div>
          <div className="book__foreedge" aria-hidden="true" />
          <div className="book__bottomedge" aria-hidden="true" />
          <div className="book__leaves">
            {SHEETS.map(([face, back], i) => (
              <div key={i} className={`${cls(i)} ${i === 0 ? "book__cover" : ""}`} aria-hidden={page !== i}>
                <div className="book__face book__face--tpl">
                  <SamplePage page={PREVIEW_PAGES[face]} />
                </div>
                <div className="book__reverse book__face--tpl" aria-hidden="true">
                  {back !== null && <SamplePage page={PREVIEW_PAGES[back]} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="book__scroll-hint">스크롤해서 사진이 편지책이 되는 과정을 보세요</p>

    </div>
  );
}

export function SamplePage({ page }: { page: PageSpec }) {
  return (
    <ScaledPage>
      <BookPage page={page} designOverride={sampleDesignOf(SAMPLE_DESIGN)} design={SAMPLE_DESIGN} size="8x8" recipientName={SAMPLE_NAME} anniversaryDate={SAMPLE_DATE} />
    </ScaledPage>
  );
}


