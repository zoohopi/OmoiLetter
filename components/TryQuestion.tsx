"use client";

import { useEffect, useRef, useState } from "react";
import { SamplePage } from "@/components/BookPreview";
import type { PageSpec } from "@/components/letter/BookPage";

// 인터뷰 예시 (가이드 TryGuide 아래 섹션) — 제작하기의 실제 AI 인터뷰 화면을 그대로 재현한다.
// 1) 화면에 들어오면 → 버튼을 누르는 클릭 효과와 함께 질문 카드를 01 → 02 → 03으로 넘긴 뒤 03을 누른다.
// 2) 그 아래 '편지에 담고 싶은 말' 입력칸에 답이 한 글자씩 타이핑된다.
// 3) 다 쓰면 뒤에 펼친 편지책(매거진 디자인)이 페이드인되고, 질문·답 글씨가 줄마다 책의 제자리로 옮겨가 안착한다.
const QUESTION_LINES = ["두 분은 어디서 처음 만나셨나요?", "또 첫인상은 어떠셨나요?"];
const CARDS = ["둘만의 기억나는 장소가 있나요?\n그곳에서 무엇을 했나요?", "함께 가장 많이 웃었던 날은\n언제였나요?", QUESTION_LINES.join("\n")];
// 클릭 시나리오 (재생 시작부터 ms): → 두 번 → 03 카드 누름
const TAP_MS = 160; // 누르고 화면이 반응하기까지
const SCRIPT: { at: number; tap: "next" | "pick" }[] = [
  { at: 1200, tap: "next" },
  { at: 2700, tap: "next" },
  { at: 4300, tap: "pick" },
];
const ANSWER_DELAY_MS = 900; // 카드를 고르고 입력칸이 화면에 보이면, 잠시 뒤 답을 쓰기 시작
// 예시 답 — 실제 고객의 글이 아니라는 것을 화면에 '예시'로 표시한다.
const ANSWER_LINES = ["동석이 생일 파티에서 너를 처음 봤었어.", "밝은 모습으로 케이크를 들고 오던 모습이,", "너무 귀여워서 아직도 기억에 남아."];
const SAMPLE = ANSWER_LINES.join("\n");
// 줄마다 첫 글자의 번호 (한 글자씩 나타나는 순서가 줄을 넘어 이어진다)
const LINE_START = ANSWER_LINES.map((_, i) => ANSWER_LINES.slice(0, i).reduce((sum, l) => sum + l.length + 1, 0));
const STEP_MS = 70; // 한 글자 간격 (직접 타이핑하는 속도)
const SETTLE_MS = 900; // 다 쓴 뒤 잠깐 머무는 시간
const BOOK_FADE_MS = 700; // 뒤에 책이 나타나는 시간
const FLY_MS = 1200; // 글씨가 책 제자리로 가는 시간

// 책 펼침: 왼쪽 글 면 + 오른쪽 사진 면 (매거진 가로 레이아웃)
const LEAF = { kind: "leaf", layout: "landscape", no: 1, photoId: "/sample/mag-1.jpg", question: QUESTION_LINES.join("\n"), answer: SAMPLE } as const;
const LEFT: PageSpec = { ...LEAF, side: "left" };
const RIGHT: PageSpec = { ...LEAF, side: "right" };

type Phase = "write" | "book" | "fly" | "landed";

export default function TryQuestion() {
  const rootRef = useRef<HTMLDivElement>(null);
  const letterRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [tap, setTap] = useState<{ x: number; y: number; n: number; on: "next" | "pick" | null }>({ x: 0, y: 0, n: 0, on: null }); // 클릭 효과 자리·횟수·눌린 대상
  const [card, setCard] = useState(0); // 보이는 질문 카드
  const [picked, setPicked] = useState(false); // 마지막 카드를 골랐음
  const [inputSeen, setInputSeen] = useState(false); // 입력칸이 화면에 들어옴
  const [answering, setAnswering] = useState(false);
  const [count, setCount] = useState(0);
  const [phase, setPhase] = useState<Phase>("write");

  // 화면에 들어오면 한 번 재생
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setPlaying(true);
      io.disconnect();
    }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // → 두 번 → 03 카드 누름 → 고르기
  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => { setCard(CARDS.length - 1); setPicked(true); }, 0);
      return () => clearTimeout(t);
    }
    // 누르는 대상의 가운데 (기준: 이 컴포넌트의 왼쪽 위)
    const point = (el: HTMLElement | null) => {
      const root = rootRef.current;
      if (!el || !root) return null;
      const r = el.getBoundingClientRect(), o = root.getBoundingClientRect();
      return { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2 };
    };
    const timers = SCRIPT.flatMap((step) => [
      setTimeout(() => {
        const p = point(step.tap === "next" ? nextRef.current : cardRef.current);
        if (p) setTap((t) => ({ ...p, n: t.n + 1, on: step.tap }));
      }, step.at),
      setTimeout(() => setTap((t) => ({ ...t, on: null })), step.at + 260),
      setTimeout(() => {
        if (step.tap === "next") setCard((c) => Math.min(c + 1, CARDS.length - 1));
        else setPicked(true);
      }, step.at + TAP_MS),
    ]);
    return () => timers.forEach(clearTimeout);
  }, [playing]);

  // 입력칸이 화면에 보여야 타이핑을 시작한다 (모바일에서 카드 아래로 내려왔을 때)
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setInputSeen(true);
      io.disconnect();
    }, { threshold: 0.9 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!picked || !inputSeen) return;
    const t = setTimeout(() => setAnswering(true), ANSWER_DELAY_MS);
    return () => clearTimeout(t);
  }, [picked, inputSeen]);

  // 답이 한 글자씩
  useEffect(() => {
    if (!answering) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => setCount(SAMPLE.length), 0);
      return () => clearTimeout(t);
    }
    const timer = setInterval(() => {
      setCount((c) => {
        if (c >= SAMPLE.length) {
          clearInterval(timer);
          return c;
        }
        return c + 1;
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [answering]);

  // 책 속 따옴표·질문·답은 글씨가 안착할 때까지 숨겨 둔다
  useEffect(() => {
    // 안착할 때 0.45초 동안 서서히 나타난다 (날아온 글씨와 크로스페이드)
    targets(bookRef.current).forEach(({ el }) => {
      el.style.transition = "opacity 0.45s ease";
      el.style.opacity = phase === "landed" ? "1" : "0";
    });
  }, [phase]);

  // 'fly'로 바뀐 뒤(이동 transition이 켜진 다음 프레임)에 목적지를 준다 — 먼저 주면 순간이동한다
  useEffect(() => {
    if (phase !== "fly") return;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => fly(letterRef.current, bookRef.current));
    });
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  // 다 쓰면: 잠깐 머묾 → 뒤에 책 페이드인 → 글씨가 제자리로 → 안착
  useEffect(() => {
    if (count < SAMPLE.length) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timers = reduce
      ? [setTimeout(() => setPhase("landed"), SETTLE_MS)]
      : [
          setTimeout(() => setPhase("book"), SETTLE_MS),
          setTimeout(() => setPhase("fly"), SETTLE_MS + BOOK_FADE_MS),
          setTimeout(() => setPhase("landed"), SETTLE_MS + BOOK_FADE_MS + FLY_MS + 50),
        ];
    return () => timers.forEach(clearTimeout);
  }, [count]);

  const typing = answering && count < SAMPLE.length;

  return (
    <div className="try try--sample try--live" ref={rootRef}>
      {/* 질문 카드 덱 — 제작하기 AI 인터뷰와 같은 모양 */}
      <section className={`qdeck ${picked ? "is-picked" : ""}`} aria-label="인터뷰 질문 카드" aria-roledescription="캐러셀">
        <p className="qdeck__label">마음에 닿는 질문을 골라 주세요.</p>
        <div className="qdeck__stack">
          <span className="qdeck__back qdeck__back--left" aria-hidden="true" />
          <span className="qdeck__back qdeck__back--right" aria-hidden="true" />
          <div key={card} ref={cardRef} className={`qdeck__front ${tap.on === "pick" ? "is-pressed" : ""}`} aria-live="polite">
            <small>QUESTION {String(card + 1).padStart(2, "0")}</small>
            <p>{CARDS[card]}</p>
            {picked && <span className="qdeck__chip">✓ 이 질문으로 쓸게요</span>}
          </div>
        </div>
        <div className="qdeck__navigation" aria-hidden="true">
          <span>←</span>
          <span>{card + 1} / {CARDS.length}</span>
          <span ref={nextRef} className={tap.on === "next" ? "is-pressed" : ""}>→</span>
        </div>
      </section>

      {/* 누르는 자리에 퍼지는 클릭 효과 */}
      <span className="qtap" style={{ transform: `translate(${tap.x}px, ${tap.y}px)` }} aria-hidden="true">
        {tap.n > 0 && <span key={tap.n} className="qtap__ring" />}
      </span>

      <div className={`try__stage is-${phase}`}>
        {/* 다 쓴 글이 담기는 펼친 편지책 */}
        <div className="try__book" ref={bookRef} aria-hidden={phase === "write"}>
          <SamplePage page={LEFT} />
          <SamplePage page={RIGHT} />
        </div>

        <div className={`try__letter ${picked ? "is-shown" : ""}`} ref={letterRef} aria-label={`예시 질문: ${QUESTION_LINES.join(" ")}`}>
          <p className="try__q">
            {QUESTION_LINES.map((line, i) => (
              <span key={i} className="try__line">
                <span className="try__fly" data-to="q" data-line={i}>
                  {line}
                </span>
              </span>
            ))}
          </p>
          {/* 실제 인터뷰의 '편지에 담고 싶은 말' 입력칸 */}
          <div className="try__aw">
            <p className="try__label">편지에 담고 싶은 말을 적어 주세요.</p>
            <div ref={inputRef} className={`try__input ${typing ? "is-typing" : ""}`}>
              <p className="try__a" aria-label={answering ? `예시 답: ${SAMPLE}` : undefined}>
                {count === 0 && <span className="try__placeholder">지금 떠오르는 말 그대로 적어 주세요.</span>}
                {ANSWER_LINES.map((line, li) => (
                  <span key={li} className="try__line">
                    <span className="try__fly" data-to="a" data-line={li}>
                      {[...line].map((ch, i) => (
                        <span key={i} aria-hidden="true" className={`try__ch ${LINE_START[li] + i < count ? "is-on" : ""}`}>
                          {ch}
                        </span>
                      ))}
                    </span>
                  </span>
                ))}
              </p>
            </div>
          </div>
        </div>
      </div>
      <p className="preview__note">쓴 편지는 책에 담겨요.</p>
    </div>
  );
}

/* ---------------- 글씨가 책 제자리로 (FLIP) ---------------- */

// 책 왼쪽 면에서 글씨가 안착할 곳: 따옴표, 질문(head), 답(body)
function targets(book: HTMLElement | null) {
  const left = book?.querySelector<HTMLElement>(".bp");
  if (!left) return [];
  const answer = left.querySelector<HTMLElement>(".tp-answer");
  const quote = [...left.querySelectorAll<HTMLElement>("div")].find((d) => d.childElementCount === 0 && d.textContent === "“");
  const head = answer?.firstElementChild as HTMLElement | null | undefined;
  const body = answer?.querySelector<HTMLElement>(".tp-answer__body");
  const list: { key: string; el: HTMLElement }[] = [];
  if (quote) list.push({ key: "quote", el: quote });
  if (head) list.push({ key: "q", el: head });
  if (body) list.push({ key: "a", el: body });
  return list;
}

// el 안 글에서 n번째 줄(줄바꿈 기준)이 그려진 자리
function lineRect(el: HTMLElement, n: number) {
  // Template headings can contain several text nodes, not just one plain string.
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  const text = nodes.map(node => node.data).join("");
  const lines = text.split("\n");
  const start = lines.slice(0, n).reduce((sum, line) => sum + line.length + 1, 0);
  const length = lines[n]?.length ?? 0;
  if (!length) return el.getBoundingClientRect();
  const locate = (offset: number): [Text, number] => {
    for (const node of nodes) {
      if (offset <= node.length) return [node, offset];
      offset -= node.length;
    }
    const last = nodes[nodes.length - 1];
    return [last, last.length];
  };
  const range = document.createRange();
  range.setStart(...locate(start));
  range.setEnd(...locate(start + length));
  return range.getClientRects()[0] ?? range.getBoundingClientRect();
}

function fly(letter: HTMLElement | null, book: HTMLElement | null) {
  if (!letter || !book) return;
  const map = new Map(targets(book).map((t) => [t.key, t.el]));
  letter.querySelectorAll<HTMLElement>(".try__fly").forEach((src) => {
    const dest = map.get(src.dataset.to ?? "");
    if (!dest) return;
    // 줄 높이가 아닌 글자가 그려진 영역끼리 맞춘다 (책은 축소 보기라 글자 크기도 영역 높이로 잰다)
    const box = src.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(src);
    const from = range.getBoundingClientRect();
    const to = lineRect(dest, Number(src.dataset.line ?? 0));
    if (!from.height || !to.height) return;
    let zoom = 1;
    for (let node: HTMLElement | null = src; node; node = node.parentElement) {
      zoom *= Number.parseFloat(getComputedStyle(node).zoom) || 1;
    }
    const scale = Math.min(to.height / from.height, to.width / from.width);
    src.style.transformOrigin = `${(from.left - box.left) / zoom}px ${(from.top - box.top) / zoom}px`;
    src.style.transform = `translate(${(to.left - from.left) / zoom}px, ${(to.top - from.top) / zoom}px) scale(${scale})`;
  });
}
