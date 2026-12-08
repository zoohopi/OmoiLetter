"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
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

const IMAGE_HEIGHT = 1405;
const FIRST_LINE_TOP = 146;
const LINE_HEIGHT = 65.5;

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
      const blocks = Array.from(sheet.querySelectorAll<HTMLElement>(":scope > p"));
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
          end: () => "+=" + viewport.clientHeight * (blocks.length + 3) * 0.38,
          pin: true,
          scrub: 0.35,
          invalidateOnRefresh: true,
        },
      });

      const fold = sheet.querySelector<HTMLElement>(`.${styles.fold}`)!;
      const image = sheet.querySelector<HTMLImageElement>("img")!;
      const mask = viewport.querySelector<HTMLElement>(`.${styles.reading}`)!;
      const openingScale = () => Math.min(1, viewport.clientHeight * 0.8 / sheet.offsetHeight);
      const openingTop = () => viewport.clientHeight / 2 - sheet.offsetHeight * openingScale() * 0.75;
      const unfoldedTop = () => (viewport.clientHeight - sheet.offsetHeight * openingScale()) / 2;

      camera.set(mask, { "--story-aperture": () => viewport.clientHeight + "px" }, 0);
      camera.fromTo(sheet, { y: openingTop, scale: openingScale }, {
        y: unfoldedTop, scale: openingScale, duration: 1.35, ease: "sine.inOut",
      }, 0.35);
      camera.fromTo(fold, { rotationX: -180 }, {
        rotationX: 0, duration: 1.35, ease: "sine.inOut",
      }, 0.35);
      camera.set(image, { clipPath: "inset(0)" }, 1.7);
      camera.set(fold, { visibility: "hidden" }, 1.7);
      camera.to({}, { duration: 0.4 });
      camera.to(sheet, { y: () => centerOn(blocks[0]), scale: zoom, duration: 0.85, ease: "sine.inOut" });
      camera.to(mask, { "--story-aperture": () => aperture(blocks[0]), duration: 0.85, ease: "sine.inOut" }, "<");
      camera.to({}, { duration: 0.45 });
      blocks.slice(1).forEach(block => {
        camera.to(sheet, { y: () => centerOn(block), scale: zoom, duration: 0.65, ease: "sine.inOut" });
        camera.to(mask, { "--story-aperture": () => aperture(block), duration: 0.65, ease: "sine.inOut" }, "<");
        camera.to({}, { duration: block === blocks.at(-1) ? 0.85 : 0.35 });
      });

      return () => viewport.classList.remove(styles.camera);
    });

    return () => media.revert();
  }, []);
  return (
    <div ref={frame} className={styles.frame}>
      <div className={styles.reading}>
        <article ref={paper} className={styles.paper} aria-labelledby="story-letter-title">
          <h2 id="story-letter-title" className={styles.srOnly}>오모이레터를 만든 이유</h2>
          <Image
            className={styles.image}
            src="/handwriting/story-letter-final.webp"
            alt=""
            width={826}
            height={IMAGE_HEIGHT}
            unoptimized
          />
          <div className={styles.fold} aria-hidden="true">
            <div className={styles.foldInside} />
            <div className={styles.foldOutside}><span className={styles.titleInk} /></div>
          </div>
          {STORY.map((paragraph, index) => {
            const firstLine = STORY.slice(0, index).flat().length;
            return (
              <p
                className={styles.paragraph}
                key={paragraph[0]}
                style={{
                  top: `${(FIRST_LINE_TOP + firstLine * LINE_HEIGHT) / IMAGE_HEIGHT * 100}%`,
                  height: `${paragraph.length * LINE_HEIGHT / IMAGE_HEIGHT * 100}%`,
                }}
              >
                <span className={styles.srOnly}>{paragraph.join(" ")}</span>
              </p>
            );
          })}
        </article>
      </div>
    </div>
  );
}
