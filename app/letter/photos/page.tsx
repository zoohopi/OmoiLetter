"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDraftGuard } from "@/lib/letter/guard";
import { deletePhoto, putPhoto, updateDraft, usePhotoUrl } from "@/lib/letter/store";
import { newId, prepareImage } from "@/lib/letter/image";
import { makeVideoCard } from "@/lib/letter/video-card";
import PhotoPages from "@/components/letter/PhotoPages";
import { QUESTIONS } from "@/lib/letter/questions";
import feeStyles from "./PhotoFee.module.css";
import { pricePhotoPages } from "@/lib/account/payment-pricing";
import { MAX_PHOTO_PAGES } from "@/lib/letter/rules";

function PhotoThumbnail({ id, number }: { id: string; number: number }) {
  const url = usePhotoUrl(id);
  return <figure style={{ margin: 0 }}>
    {/* eslint-disable-next-line @next/next/no-img-element -- local uploaded photo preview */}
    {url && <img src={url} alt={`선택한 사진 ${number}`} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 6, display: "block" }} />}
    <figcaption style={{ textAlign: "center", fontSize: 12, paddingTop: 6 }}>{number}</figcaption>
  </figure>;
}

export default function PhotosPage() {
  const draft = useDraftGuard({ requireCover: true });
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selectedPage, setSelectedPage] = useState(0);
  // 가격은 사진이 든 페이지만 센다 (편지 전용 페이지 제외)
  const { photoPages, extraPrice } = pricePhotoPages("softcover", draft?.bookPhotos?.filter((p) => p.photoId).length ?? 0);

  const tiers = [
    { min: 0, max: 30, label: "30장까지" },
    { min: 31, max: 40, label: "31~40장" },
    { min: 41, max: 50, label: "41~50장" },
  ];
  if (photoPages > 50) {
    const max = Math.ceil(photoPages / 10) * 10;
    tiers.push({ min: max - 9, max, label: `${max - 9}~${max}장` });
  }
  const videoDialog = useRef<HTMLDialogElement>(null);
  const [videoLink, setVideoLink] = useState("");
  const [videoError, setVideoError] = useState("");
  const [addingVideo, setAddingVideo] = useState(false);
  const feeDialog = useRef<HTMLDialogElement>(null);
  const previousFee = useRef(0);

  useEffect(() => {
    const dialog = feeDialog.current;
    if (extraPrice > previousFee.current && dialog && !dialog.open && !videoDialog.current?.open) dialog.showModal();
    if (!extraPrice && dialog?.open) dialog.close();
    previousFee.current = extraPrice;
  }, [extraPrice]);

  if (!draft) return null;
  const hasVideo = draft.bookPhotos?.some(page => page.video) ?? false;

  function appendPages(ids: string[], video?: { title: string }) {
    const additions = ids.map(photoId => ({ id: newId(), photoId, ...(video ? { video } : {}) }));
    updateDraft(d => {
      const old = d.bookPhotos ?? Object.entries(d.photoByQuestion).map(([id, photoId]) => ({ id, photoId }));
      const photos = [...old, ...additions];
      const letters = d.letters ?? QUESTIONS.filter(q => d.answers[q.id]?.trim()).map(q => ({
        id: `letter-${q.id}`, question: q.text, answer: d.answers[q.id],
        pageId: old.some(p => p.id === q.id) ? q.id : null,
      }));
      const photoLayout = { ...d.photoLayout };
      if (video) {
        for (const photo of additions) photoLayout[photo.id] = "youtube";
      }
      return {
        bookPhotos: photos, photoLayout,
        letters: letters.map(l => l.pageId && !photos.some(p => p.id === l.pageId) ? { ...l, pageId: null } : l),
        step: "photos", editorStage: "photos",
      };
    });
  }

  async function addVideo() {
    if (busy || addingVideo) return;
    if (photoPages >= MAX_PHOTO_PAGES) {
      setVideoError(`사진과 영상 카드는 합쳐서 ${MAX_PHOTO_PAGES}장까지 넣을 수 있어요.`);
      return;
    }
    setAddingVideo(true);
    setVideoError("");
    const id = newId();
    try {
      const card = await makeVideoCard(videoLink);
      await putPhoto(id, card.blob);
      videoDialog.current?.close();
      appendPages([id], { title: card.title });
      setSelectedPage(draft?.bookPhotos?.length ?? 0);
      setVideoLink("");
    } catch (error) {
      await deletePhoto(id).catch(() => {});
      setVideoError(error instanceof Error ? error.message : "영상을 추가하지 못했어요.");
    } finally {
      setAddingVideo(false);
    }
  }

  async function select(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_PHOTO_PAGES - photoPages;
    if (room <= 0) { setError(`사진은 ${MAX_PHOTO_PAGES}장까지 넣을 수 있어요.`); return; }
    setBusy(true); setError("");
    const prepared: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, room)) {
        const { blob } = await prepareImage(file);
        const id = newId(); await putPhoto(id, blob); prepared.push(id);
      }
      appendPages(prepared);
      setSelectedPage(0);
      if (files.length > room) setError(`사진은 ${MAX_PHOTO_PAGES}장까지 넣을 수 있어서 앞의 ${room}장만 넣었어요.`);
    } catch {
      await Promise.all(prepared.map((id) => deletePhoto(id).catch(() => {})));
      setError("사진을 열지 못했어요. JPG나 PNG 사진으로 다시 선택해 주세요.");
    } finally { setBusy(false); }
  }

  return <main className="maker maker--compose photos-step"><div className="maker__inner maker__inner--wide">
    <h1 className="maker__title">사진으로 시작하고, 마음을 더해요</h1>
    <p className="maker__lead">내지 사진 9장 이상을 먼저 넣어 책을 구성해 주세요.</p>
    <div className={feeStyles.mediaActions}>
      <button className="btn" type="button" disabled={busy || addingVideo} onClick={() => input.current?.click()}>
        {busy ? "사진을 책에 넣고 있어요…" : draft.bookPhotos?.length ? "사진 추가하기" : "사진 선택하기"}
      </button>
      <button className={`btn ${feeStyles.videoTrigger}`} type="button" disabled={busy || addingVideo} aria-haspopup="dialog"
        onClick={() => { setVideoError(""); videoDialog.current?.showModal(); }}>
        영상 추가하기
      </button>
    </div>
    <dialog ref={videoDialog} className={feeStyles.dialog} aria-labelledby="video-add-title"
      onCancel={event => { if (addingVideo) event.preventDefault(); }}>
      <h2 id="video-add-title">영상 추가하기</h2>
      <p className={feeStyles.hint}>유튜브 대표 썸네일과 QR을 한 장의 내지로 넣어요.</p>
      <form onSubmit={event => { event.preventDefault(); void addVideo(); }}>
        <label className={feeStyles.videoLink}>유튜브 영상 링크
          <input type="url" value={videoLink} onChange={event => setVideoLink(event.target.value)}
            placeholder="https://youtu.be/…" maxLength={2048} required disabled={addingVideo} />
        </label>
        {videoError && <p className="ph-error" role="alert">{videoError}</p>}
        <div className={feeStyles.mediaActions}>
          <button className="btn btn--ghost" type="button" disabled={addingVideo} onClick={() => videoDialog.current?.close()}>취소</button>
          <button className="btn" type="submit" disabled={addingVideo}>{addingVideo ? "영상 카드 만드는 중…" : "책에 넣기"}</button>
        </div>
      </form>
    </dialog>
    <input ref={input} type="file" accept="image/*" multiple hidden disabled={busy} aria-label="내지 사진 9장 이상 선택"
      onChange={(e) => { void select(e.target.files); e.target.value = ""; }} />
        {error && <p className="ph-error" role="alert">{error}</p>}
    <button type="button" className={feeStyles.trigger} aria-haspopup="dialog"
      onClick={() => feeDialog.current?.showModal()}>사진 추가 요금 보기</button>
    <dialog ref={feeDialog} className={feeStyles.dialog} aria-labelledby="photo-fee-title" aria-describedby="photo-fee-hint">
      <h2 id="photo-fee-title">사진 30장까지 기본 포함</h2>
      <p id="photo-fee-hint" className={feeStyles.hint}>30장을 넘으면 10장 단위로 <strong>5,000원씩</strong> 추가돼요.</p>
      <table className={feeStyles.tiers} aria-label="사진 수에 따른 추가 요금">
        <thead><tr><th scope="col">사진 수</th><th scope="col">추가 요금</th></tr></thead>
        <tbody>{tiers.map(({ min, max, label }) => {
          const current = photoPages >= min && photoPages <= max;
          const fee = pricePhotoPages("softcover", max).extraPrice;
          return <tr key={min} className={current ? feeStyles.current : undefined}>
            <th scope="row">{label} {current && <span className={feeStyles.badge}>현재 구간</span>}</th>
            <td>{fee.toLocaleString("ko-KR")}원</td>
          </tr>;
        })}</tbody>
      </table>
      <p className={feeStyles.total}>선택한 사진 {photoPages}장 <strong>+{extraPrice.toLocaleString("ko-KR")}원</strong></p>
      <form method="dialog"><button className={feeStyles.confirm}>확인</button></form>
    </dialog>
    {!hasVideo && Boolean(draft.bookPhotos?.length) && (draft.bookPhotos?.length ?? 0) < 9 && <section aria-label="선택한 사진 미리보기">
      <p className="maker__lead">사진 {draft.bookPhotos!.length}장이 들어갔어요. {9 - draft.bookPhotos!.length}장 이상 더 넣어 주세요.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(100px, 1fr))", gap: 14, maxWidth: 720, margin: "24px auto" }}>
        {draft.bookPhotos!.map((photo, i) => <PhotoThumbnail key={photo.id} id={photo.photoId} number={i + 1} />)}
      </div>
    </section>}
    {(hasVideo || (draft.bookPhotos?.length ?? 0) >= 9) && <>
      <PhotoPages draft={draft} index={selectedPage} onSelect={setSelectedPage} />
      <div className="actions photos-step__next">
        <button className="btn" disabled={busy || addingVideo || !draft.bookPhotos || draft.bookPhotos.length < 9 || draft.bookPhotos.some((p) => !p.photoId)}
          onClick={() => { updateDraft(() => ({ step: "interview", editorStage: "letters" })); router.push("/letter/interview"); }}>사진 편집 완료 · 인터뷰하기 →</button>
      </div>
    </>}
  </div></main>;
}

