"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import "@/components/letter/tips.css";

// p.03 — 편지 작성 가이드 (튜토리얼).
// 화면에 들어오면 카드만 밝게 남기고 주변을 어둡게 한 뒤, 방문자가 'To.' 뒤에 받는 분 이름을 직접 적는다.
// 이름을 적고 '다음'을 누르면 어둠이 걷히고 → Tip 문장 페이드인 → 이름 앞에 꾸밈말이 한 글자씩 써진다.
// 다 쓰면 다시 어둡게 하고 '이런 식으로 편지팁으로…' 마무리 안내를 띄운다 ('알겠어요'로 닫기).
const PREFIX = "언제나 나를 믿어주는 우리 ";
const CAPTION_AT = 500;
const PREFIX_AT = CAPTION_AT + 1300, PREFIX_MS = 110;
const OUTRO_AT = PREFIX_AT + PREFIX.length * PREFIX_MS + 1000; // 다 쓴 뒤 마무리 안내

export default function TryGuide() {
  const root = useRef<HTMLDivElement>(null);
  const focusRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [name, setName] = useState("");
  const [done, setDone] = useState(false); // 이름을 적고 '다음'을 누름
  const [caption, setCaption] = useState(false);
  const [prefix, setPrefix] = useState(0); // 타이핑된 꾸밈말 글자 수
  const [outro, setOutro] = useState<"off" | "on" | "closed">("off"); // 마무리 안내

  // 섹션이 화면에 있는 동안만 튜토리얼 어둠을 깐다 (지나쳐 스크롤하면 걷힌다)
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!done) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setTimeout(() => { setCaption(true); setPrefix(PREFIX.length); setOutro("on"); }, 0);
      return () => clearTimeout(t);
    }
    const timers = [
      setTimeout(() => setCaption(true), CAPTION_AT),
      ...[...PREFIX].map((_, i) => setTimeout(() => setPrefix(i + 1), PREFIX_AT + i * PREFIX_MS)),
      setTimeout(() => setOutro("on"), OUTRO_AT),
    ];
    return () => timers.forEach(clearTimeout);
  }, [done]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) setDone(true);
  };

  return (
    <div className="try try--sample" ref={root}>
      <div className="try__stage">
        <div className="try__letter">
          <div className="try__tips">
            <section className="tip-story guide-tutorial" ref={focusRef} aria-label="편지의 시작 연습">
              <div className="tip-story__card">
                {!done ? (
                  <p className="guide-tutorial__prompt"><b>오늘은 누구에게 편지를 쓰시겠어요?</b><br />받으실 분의 이름을 적어 보세요.</p>
                ) : (
                  <p className="tip-story__text" style={{ opacity: caption ? 1 : 0, transition: "opacity .7s ease" }}><b>Tip.</b> 이름 앞에 마음을 살짝 덧붙여 보세요.</p>
                )}
                {!done ? (
                  <form className="tip-paper guide-tutorial__form" onSubmit={submit}>
                    <label htmlFor="guide-name">To.</label>
                    <input id="guide-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={12} placeholder="엄마" autoComplete="off" enterKeyHint="next" />
                    <button type="submit" disabled={!name.trim()}>다음</button>
                  </form>
                ) : (
                  <p className="tip-paper" aria-label={`To. ${PREFIX}${name.trim()}`}>To. <span style={{ color: "#a0623c" }}>{PREFIX.slice(0, prefix)}</span>{name.trim()}</p>
                )}
                {outro === "on" && (
                  <div className="guide-tutorial__outro" role="status">
                    <p>이런 식으로 <b>편지팁</b>으로<br />쉽게 쓸 수 있게 도와드려요.</p>
                    <button type="button" onClick={() => setOutro("closed")}>알겠어요</button>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
      {inView && (!done || outro === "on") && <Spotlight key={done ? "outro" : "intro"} target={focusRef} />}
    </div>
  );
}

// 카드 둘레만 뚫고 화면 전체를 어둡게 덮는다 (클릭은 그대로 통과)
function Spotlight({ target }: { target: React.RefObject<HTMLElement | null> }) {
  const hole = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const follow = () => {
      const el = target.current, box = hole.current;
      if (el && box) {
        const r = el.getBoundingClientRect(), pad = 18;
        Object.assign(box.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return createPortal(<div ref={hole} className="guide-spotlight" aria-hidden="true" />, document.body);
}
