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
import { BOOK_LABEL, hasValidCover } from "@/lib/letter/rules";
import { DESIGN_LIST, designOf, isFixedArtCover, isPersonalCover } from "@/lib/letter/designs";
import "../letter/maker.css";

const COVER_DESCRIPTIONS = {
  film: "두 분의 이야기를 담는 커플 편지책에 추천해요.",
  flight: "함께 떠난 여행의 사진을 모은 편지책에 추천해요.",
  lp: "분위기 있는 가로 사진을 표지에 담고 싶을 때 추천해요.",
  "square-cover": "소소한 일상을 담은 세로 사진에 추천해요.",
  minimal: "여백을 넉넉히 둔 차분한 표지예요.",
  magazine: "사진과 글을 매거진처럼 배치한 표지예요.",
} as const;

// 시작 = 표지 만들기. 책(8×8)을 바로 보여주고, 표지 위에서 사진·이름·기념일을 바로 넣는다.
// 비회원은 기기에, 로그인한 회원은 계정에도 원고와 사진을 보관한다.
export default function StartPage() {
  const { user, loading } = useAccount();
  const draft = useDraft();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPersonalBack, setShowPersonalBack] = useState(false);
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

  const filmCover = isFixedArtCover(draft.design);
  const personalCover = isPersonalCover(draft.design);
  const textCover = draft.coverType === "text";
  const ready = hasValidCover(draft);
  const backArtwork = designOf(draft.design).back.els.find(el => el.t === "img");
  const frontPreview = (
    <ScaledPage>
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
                  busy,
                }}
              />
            </ScaledPage>
  );

  return (
    <>
      <MakerHeader />
      <main className="maker maker--compose start-page">
        <div className="maker__inner">
          <p className="eyebrow">STEP 1 · 디자인과 표지</p>
          <h1 className="maker__title">어떤 책으로 마음을 전할까요</h1>
          <div className="start-layout">
          <section className="start-design-choice" aria-label="책 디자인 선택">
            {[false, true].map(personal => (
              <div className="start-cover-category" key={String(personal)}>
                <p className="field__hint">{personal ? "내 사진 한 장으로 표지를 만들어요." : "오모이레터가 준비한 이미지로 완성해요."}</p>
                <div className="layout-pick" role="group" aria-label={personal ? "퍼스널 표지" : "감성 표지"}>
                  {DESIGN_LIST.filter(design => isPersonalCover(design.id) === personal).map((design, index) => (
                    <button key={design.id} type="button" aria-pressed={designOf(draft.design).id === design.id}
                      onClick={() => {
                        setPhotoMode(null);
                        setShowPersonalBack(false);
                        updateDraft(() => ({ design: design.id }));
                      }}>
                      {personal ? "퍼스널 표지" : "감성 표지"} {index + 1}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>
          <div className="start-main">
            <p className="field__hint center start-selected-cover-description" aria-live="polite">{COVER_DESCRIPTIONS[designOf(draft.design).id]}</p>
          <div className="start-book">
            {filmCover && !personalCover ? <FilmCoverPreview design={draft.design} /> : personalCover ? (
              <div className="personal-cover-flip" data-back={showPersonalBack}>
                <div className="personal-cover-flip__faces">
                  <div className="personal-cover-flip__face" inert={showPersonalBack}>
                    {frontPreview}
                  </div>
                  <div className="personal-cover-flip__face personal-cover-flip__back" inert={!showPersonalBack}>
                    {backArtwork && <Image src={backArtwork.src} alt="뒷표지" width={1000} height={1000} unoptimized />}
                  </div>
                </div>
              </div>
            ) : frontPreview}
            <p className="field__hint center">{BOOK_LABEL} · 무선 제본</p>
            {filmCover && !personalCover && <p className="field__hint center">표지에 마우스를 올리거나 눌러 뒷면을 확인하세요.</p>}
            {personalCover && <button className="link-btn" type="button" onClick={() => { setPhotoMode(null); setShowPersonalBack(value => !value); }}>
              {showPersonalBack ? "앞표지 보기" : "뒷표지 보기"}
            </button>}
            {!filmCover && <div className="cover-type" role="group" aria-label="표지 종류">
              <button type="button" aria-pressed={!textCover} onClick={() => updateDraft(() => ({ coverType: "photo" }))}>사진 표지</button>
              <button type="button" aria-pressed={textCover} onClick={() => updateDraft(() => ({ coverType: "text" }))}>텍스트 표지</button>
            </div>}
            {((personalCover && !showPersonalBack) || (!filmCover && !textCover)) && draft.coverPhotoId && <PhotoTools draft={draft} scope="cover" mode={photoMode} setMode={setPhotoMode} />}

          </div>
          </div>
          </div>

          {error && <p className="ph-error">{error}</p>}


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


function FilmCoverPreview({ design }: { design: Parameters<typeof designOf>[0] }) {
  const artwork = designOf(design);
  const front = artwork.cover.els.find(el => el.t === "img");
  const back = artwork.back.els.find(el => el.t === "img");
  const [showBack, setShowBack] = useState(false);
  if (!front || !back) return null;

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
        <Image className="film-cover-preview__front" src={front.src} alt="" width={887} height={887} unoptimized />
        <Image className="film-cover-preview__back" src={back.src} alt="" width={887} height={887} unoptimized />
      </span>
    </button>
  );
}