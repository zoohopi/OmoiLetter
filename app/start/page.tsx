"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/components/account/AccountProvider";
import MakerHeader from "@/components/letter/MakerHeader";
import BookPage from "@/components/letter/BookPage";
import PhotoTools, { photoEditorProps } from "@/components/letter/PhotoTools";
import ScaledPage from "@/components/letter/ScaledPage";
import { createDraft, discardDraft, putPhoto, updateDraft, useDraft } from "@/lib/letter/store";
import { newId, prepareImage } from "@/lib/letter/image";
import { BOOK_LABEL, isPastDeadline, nightsUntil, todayString } from "@/lib/letter/rules";
import { DESIGN_LIST, designOf, isFixedArtCover } from "@/lib/letter/designs";
import "../letter/maker.css";

// 시작 = 표지 만들기. 책(8×8)을 바로 보여주고, 표지 위에서 사진·이름·기념일을 바로 넣는다.
// 비회원은 기기에, 로그인한 회원은 계정에도 원고와 사진을 보관한다.
export default function StartPage() {
  const { user, loading } = useAccount();
  const draft = useDraft();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lateClosedFor, setLateClosedFor] = useState("");
  const [photoMode, setPhotoMode] = useState<"image" | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=%2Fstart");
  }, [loading, user, router]);

  // 로그인한 뒤 처음 들어오면 빈 편지 한 권을 만든다.
  useEffect(() => {
    if (!loading && user && draft === null) createDraft();
  }, [draft, loading, user]);

  if (loading || !user || !draft) return null;

  if (draft.status === "submitted") {
    return (
      <>
        <MakerHeader />
        <main className="maker maker--compose start-page">
          <div className="maker__inner">
            <h1 className="maker__title">확정된 편지가 있어요</h1>
            <div className="actions">
              <Link className="btn btn--small" href="/letter/done">
                확인하기
              </Link>
              <NewLetterButton />
            </div>
          </div>
        </main>
      </>
    );
  }

  const onPhoto = async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const { blob } = await prepareImage(file);
      const id = newId();
      await putPhoto(id, blob);
      updateDraft(() => ({ coverPhotoId: id, coverPhotoTransform: { scale: 1, x: 0, y: 0 } }));
    } catch {
      setError("이 사진은 열 수 없어요. JPG나 PNG 사진으로 다시 골라 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const hasDate = Boolean(draft.anniversaryDate);
  const nights = hasDate ? nightsUntil(draft.anniversaryDate) : 0;
  const past = hasDate && nights >= 0 && isPastDeadline(draft.anniversaryDate);
  const filmCover = isFixedArtCover(draft.design);
  const textCover = draft.coverType === "text";
  const titleEdited = Boolean(draft.coverTitle?.trim()) && draft.coverTitle !== "말하지 못한 마음을,\n한 권의 편지로.";
  const todo = [
    { done: filmCover || textCover || Boolean(draft.coverPhotoId), text: filmCover ? "필름 포스터 표지로 만들어요." : textCover ? "텍스트 표지로 만들어요." : "사진을 눌러 표지 사진을 정해 주세요." },
    ...(filmCover ? [] : [{ done: titleEdited, text: "원하시는 제목이 있다면 수정해주세요.", optional: true }]),
    { done: hasDate && nights >= 0, text: "기념일은 언제인가요? 날짜를 눌러 골라 주세요." },
  ];
  const latePopup = past && !draft.lateAccepted && lateClosedFor !== draft.anniversaryDate;
  const ready = todo.every((t) => t.done || "optional" in t) && (!past || draft.lateAccepted);

  return (
    <>
      <MakerHeader />
      <main className="maker maker--compose start-page">
        <div className="maker__inner">
          <p className="eyebrow">STEP 1 · 디자인과 표지</p>
          <h1 className="maker__title">어떤 책으로 마음을 전할까요</h1>
          <div className="start-layout">
          <div className="start-main">
          <section className="start-design-choice" aria-label="책 디자인 선택">
            <div className="layout-pick" role="group" aria-label="책 디자인">
              {DESIGN_LIST.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={designOf(draft.design).id === d.id}
                  onClick={() => updateDraft(() => ({ design: d.id }))}
                >
                  {d.name}
                </button>
              ))}
            </div>
            <p className="field__hint">{draft.design === "flight" ? "푸른 하늘과 비행기를 담은 필름 디자인" : filmCover ? "노을 사진이 앞표지에서 뒷표지까지 이어지는 필름 디자인" : draft.design === "magazine" ? "사진과 글이 어우러지는 매거진 디자인" : "여백과 사진에 집중하는 미니멀 디자인"}</p>
          </section>
          <div className="start-book">
            {filmCover ? <FilmCoverPreview flight={draft.design === "flight"} /> : <ScaledPage>
              <BookPage
                page={{ kind: "cover", photoId: draft.coverPhotoId }}
                design={draft.design}
                size="8x8"
                recipientName={draft.recipientName}
                coverType={draft.coverType} coverTitle={draft.coverTitle} anniversaryDate={draft.anniversaryDate}
                {...photoEditorProps(draft, "cover", photoMode, setPhotoMode)}
                coverEdit={{
                  readOnlyText: true,
                  onPhoto: (f) => void onPhoto(f),
                  onTitle: (v) => updateDraft(() => ({ coverTitle: v })),
                  onName: (v) => updateDraft(() => ({ recipientName: v })),
                  onDate: (v) => updateDraft(() => ({ anniversaryDate: v, lateAccepted: false })),
                  minDate: todayString(),
                  busy,
                }}
              />
            </ScaledPage>}
            <p className="field__hint center">{BOOK_LABEL} · 무선 제본</p>
            {filmCover && <p className="field__hint center">표지에 마우스를 올리거나 눌러 뒷면을 확인하세요.</p>}
            {!filmCover && <div className="cover-type" role="group" aria-label="표지 종류">
              <button type="button" aria-pressed={!textCover} onClick={() => updateDraft(() => ({ coverType: "photo" }))}>사진 표지</button>
              <button type="button" aria-pressed={textCover} onClick={() => updateDraft(() => ({ coverType: "text" }))}>텍스트 표지</button>
            </div>}
            {!filmCover && !textCover && draft.coverPhotoId && <PhotoTools draft={draft} scope="cover" mode={photoMode} setMode={setPhotoMode} />}

          </div>
          </div>
          <div className="start-side">
          <ul className="start-todo">
            {todo.map((t) => (
              <li key={t.text} className={t.done ? "is-done" : ""}>
                {t.text}
              </li>
            ))}
          </ul>
          <section className="start-cover-fields" aria-labelledby="cover-details-heading">
            <h2 id="cover-details-heading">표지에 담을 내용을 적어 주세요</h2>
            {!filmCover && <>
            <label htmlFor="cover-title">제목</label>
            <textarea id="cover-title" rows={2} maxLength={100} value={draft.coverTitle ?? "말하지 못한 마음을,\n한 권의 편지로."} onChange={e => updateDraft(() => ({ coverTitle:e.target.value }))} placeholder="책 제목을 입력해 주세요" />
            </>}
            <label htmlFor="cover-recipient">받으시는 분</label>
            <input id="cover-recipient" type="text" maxLength={12} autoComplete="off" value={draft.recipientName} onChange={e => updateDraft(() => ({ recipientName:e.target.value }))} placeholder="이름 또는 애칭을 입력해 주세요" />
            <label htmlFor="cover-anniversary">기념일</label>
            <input id="cover-anniversary" type="date" min={todayString()} value={draft.anniversaryDate} onChange={e => updateDraft(() => ({ anniversaryDate:e.target.value, lateAccepted:false }))} />
          </section>
          </div>
          </div>

          {error && <p className="ph-error">{error}</p>}


          {hasDate && nights < 0 && <p className="notice">지난 날짜예요. 다가오는 기념일을 골라 주세요.</p>}
          {latePopup && (
            <div className="late-popup" role="dialog" aria-modal="true" aria-labelledby="late-popup-title">
              <div className="late-popup__card">
                <b id="late-popup-title">이번 기념일 전에 닿기는 어려울 것 같아요.</b>
                <p>편지를 완성한 뒤 제작과 배송이 4일 걸려요.<br />그래도 마음은 늦지 않았어요.</p>
                <div className="late-popup__actions">
                  <button className="btn" type="button" autoFocus onClick={() => updateDraft(() => ({ lateAccepted: true }))}>기념일 이후 도착해도 괜찮아요</button>
                  <button className="btn btn--ghost" type="button" onClick={() => setLateClosedFor(draft.anniversaryDate)}>날짜 다시 고를게요</button>
                </div>
              </div>
            </div>
          )}
          {past && (
            <div className="notice">
              <b>이번 기념일 전에 닿기는 어려울 것 같아요.</b>
              <p style={{ marginTop: 6 }}>편지를 완성한 뒤 제작과 배송이 4일 걸려요.<br />그래도 마음은 늦지 않았어요.</p>
              <label className="start-late-confirm">
                <input
                  type="checkbox"
                  checked={draft.lateAccepted}
                  onChange={(e) => updateDraft(() => ({ lateAccepted: e.target.checked }))}
                />
                기념일 이후 도착해도 괜찮아요.
              </label>
            </div>
          )}

          <div className="actions">
            <NewLetterButton />
            <button
              className="btn"
              type="button"
              disabled={!ready || busy}
              onClick={() => {
                updateDraft((d) => ({ bookSize: "8x8", step: d.step === "order" ? "photos" : d.step, editorStage: "photos" }));
                router.push("/letter/photos");
              }}
            >
              표지 완성 · 내지 사진 고르기 →
            </button>
          </div>
        </div>
      </main>
    </>
  );
}

function NewLetterButton() {
  return (
    <button
      className="link-btn"
      type="button"
      onClick={async () => {
        if (!confirm("새로 시작하면 지금 저장된 편지와 사진이 지워져요. 새로 시작할까요?")) return;
        await discardDraft();
        createDraft();
      }}
    >
      처음부터 새로
    </button>
  );
}


function FilmCoverPreview({ flight }: { flight: boolean }) {
  const [showBack, setShowBack] = useState(false);

  return (
    <button
      type="button"
      className="film-cover-preview"
      aria-label="뒷표지 보기"
      aria-pressed={showBack}
      onPointerEnter={event => { if (event.pointerType === "mouse") setShowBack(true); }}
      onPointerLeave={event => { if (event.pointerType === "mouse") setShowBack(false); }}
      onClick={() => setShowBack(value => !value)}
    >
      <span className="film-cover-preview__faces">
        <Image className="film-cover-preview__front" src={flight ? "/designs/flight-cover-front.jpg" : "/designs/film-cover-front.png"} alt="" width={887} height={887} unoptimized />
        <Image className="film-cover-preview__back" src={flight ? "/designs/flight-cover-back.jpg" : "/designs/film-cover-back.png"} alt="" width={887} height={887} unoptimized />
      </span>
    </button>
  );
}