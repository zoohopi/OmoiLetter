"use client";

import { useEffect, useState } from "react";

// 첫 화면: 모바일(좁은 화면)로 들어오면 PC에서 만들기를 권하는 안내. 한 번 닫으면 이번 방문 동안 다시 띄우지 않는다.
const KEY = "omoi:pc-notice";

export default function PcNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 899px)").matches) return;
    try { if (sessionStorage.getItem(KEY)) return; } catch {}
    const t = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(t);
  }, []);

  if (!open) return null;
  const close = () => {
    try { sessionStorage.setItem(KEY, "1"); } catch {}
    setOpen(false);
  };

  return (
    <div className="late-popup" role="dialog" aria-modal="true" aria-labelledby="pc-notice-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="late-popup__card">
        <b id="pc-notice-title">PC에서 만들면 더 편해요</b>
        <p>사진을 고르고 편지를 쓰는 과정은<br />넓은 화면에서 훨씬 편하게 하실 수 있어요.</p>
        <p>둘러보기는 모바일로, 편지 만들기는<br />PC에서 시작해 보시길 추천드려요.</p>
        <div className="late-popup__actions">
          <button className="btn" type="button" autoFocus onClick={close}>확인했어요</button>
        </div>
      </div>
    </div>
  );
}
