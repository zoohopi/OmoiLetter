"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import styles from "./StoryScroll.module.css";

const STORY: string[][] = [
  ["저는, 말을 잘 못하는 사람입니다."],
  ["사랑해, 고마워.", "늘 마음속에 있는 말인데"],
  ["꼭 전해야 하는 날에도", "입 밖으로 나오지 않았습니다."],
  ["그래서 편지를 써 보기로 했습니다."],
  ["막상 편지를 쓰자니", "편지지는 어떻게 준비해야할지"],
  ["무슨 말부터 써야 할지,", "시작조차 어려웠습니다."],
  ["그러다 알게 됐습니다."],
  ["“속마음을 표현하는 법을 모르는구나.”"],
  ["그래서 오모이레터를 만들었습니다."],
  ["마음은 있는데 꺼내기", "어려운 분들을 위해"],
  ["그 마음을 받은 사람이, 웃을 수 있도록."],
  ["그 마음을 전한 당신이, 웃을 수 있도록."],
];

const title = ["오모이레터를", "만든 이유"];

function ManuscriptLine({ text }: { text: string }) {
  return (
    <span className={styles.line} style={{ "--letters": Array.from(text).length } as CSSProperties}>
      {Array.from(text, (letter, index) => <span key={index}>{letter}</span>)}
    </span>
  );
}

export default function StoryScroll() {
  const frame = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLElement>(null);

  useEffect(() => {
    const viewport = frame.current;
    const sheet = paper.current;
    if (!viewport || !sheet) return;

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const blocks = Array.from(sheet.querySelectorAll<HTMLElement>(":scope > h2, :scope > p"));
      if (blocks.length === 0) return;
      viewport.classList.add(styles.camera);

      const zoom = () => Math.min(1.24, viewport.clientWidth / sheet.offsetWidth);
      const centerOn = (block: HTMLElement) =>
        viewport.clientHeight / 2 - (block.offsetTop + block.offsetHeight / 2) * zoom();

      const aperture = (block: HTMLElement) => (block.offsetHeight * zoom()) / 2 + "px";

      const camera = gsap.timeline({
        scrollTrigger: {
          trigger: viewport,
          start: "top top",
          end: () => "+=" + viewport.clientHeight * blocks.length * 0.38,
          pin: true,
          scrub: 0.35,
          invalidateOnRefresh: true,
        },
      });

      camera.fromTo(sheet, { y: () => centerOn(blocks[0]), scale: zoom }, {
        y: () => centerOn(blocks[0]),
        scale: zoom,
        duration: 0.45,
        ease: "none",
      });
      camera.fromTo(viewport, { "--story-aperture": () => aperture(blocks[0]) }, {
        "--story-aperture": () => aperture(blocks[0]),
        duration: 0.45,
        ease: "none",
      }, 0);
      blocks.slice(1).forEach(block => {
        camera.to(sheet, { y: () => centerOn(block), scale: zoom, duration: 0.65, ease: "sine.inOut" });
        camera.to(viewport, { "--story-aperture": () => aperture(block), duration: 0.65, ease: "sine.inOut" }, "<");
        camera.to({}, { duration: block === blocks.at(-1) ? 0.85 : 0.35 });
      });

      return () => viewport.classList.remove(styles.camera);
    });

    return () => media.revert();
  }, []);
  return (
    <div ref={frame} className={styles.frame}>
    <article ref={paper} className={styles.paper} aria-labelledby="story-letter-title">
      <h2 id="story-letter-title" className={styles.title}>
        <span className={styles.srOnly}>{title.join(" ")}</span>
        <span aria-hidden="true">
          {title.map(line => <ManuscriptLine key={line} text={line} />)}
        </span>
      </h2>
      {STORY.map(paragraph => (
        <p className={styles.paragraph} key={paragraph[0]}>
          <span className={styles.srOnly}>{paragraph.join(" ")}</span>
          <span aria-hidden="true">
            {paragraph.map(line => <ManuscriptLine key={line} text={line} />)}
          </span>
        </p>
      ))}
    </article>
    </div>
  );
}
