// Manufacturing flat: front (left), spine, back (right).
// 책등 두께 규칙(제작소 사양이 바뀌면 이 숫자만 고치면 돼요): 내지 14쪽까지 1mm, 2쪽마다 0.1mm 추가.
export const SPINE_RULE = { minPages: 14, minMm: 1, stepPages: 2, stepMm: 0.1 };
export function spineWidthMm(interiorPages: number) {
  const steps = Math.max(0, Math.ceil((interiorPages - SPINE_RULE.minPages) / SPINE_RULE.stepPages));
  return Math.round((SPINE_RULE.minMm + steps * SPINE_RULE.stepMm) * 100) / 100;
}
export function mountCoverSpread(spec: { width: number; height: number; bleed: number; spine: number }) {
  const book = document.querySelector<HTMLElement>('.admin-print-book');
  const leaves = book?.querySelectorAll<HTMLElement>(':scope > .bp');
  if (!book || !leaves || leaves.length < 2) throw new Error('Cover pages missing');
  const front = leaves[0].cloneNode(true) as HTMLElement;
  const back = leaves[leaves.length - 1].cloneNode(true) as HTMLElement;
  const isFlight = front.classList.contains('tp--flight');
  const isFilm = front.classList.contains('tp--film');
  const spineWidth = spec.spine;
  const width = spec.width * 2 + spineWidth + spec.bleed * 2;
  const height = spec.height + spec.bleed * 2;
  const paper = getComputedStyle(leaves[0]).backgroundColor;
  const style = document.createElement('style');
  style.textContent = `@page{size:${width}mm ${height}mm;margin:0}.admin-print-book{width:${width}mm!important;margin:0!important}.admin-cover-spread{display:flex;width:${width}mm;height:${height}mm;overflow:hidden;background:${paper};break-inside:avoid}.admin-cover-panel{position:relative;width:${spec.width + spec.bleed}mm;height:${height}mm;overflow:hidden;flex:none}.admin-cover-panel .bp{position:absolute!important;top:0!important;margin:0!important;break-after:auto!important}.admin-cover-spine{width:${spec.spine}mm;height:${height}mm;flex:none;position:relative;background:${paper}}`;
  document.body.append(style);
  const spread = document.createElement('div');
  spread.className = 'admin-cover-spread';
  if (isFilm || isFlight) {
    const artwork = document.createElement('img');
    artwork.src = isFlight ? '/designs/flight-cover-spread.jpg' : '/designs/film-cover-poster-436.jpg';
    const artworkWidth = isFlight ? 438.3 : 436;
    spread.style.position = 'relative';
    spread.dataset.spineMm = String(spineWidth);
    artwork.style.cssText = `display:block;position:absolute;right:0;top:0;width:${artworkWidth}mm;max-width:none;height:100%`;
    if (width > artworkWidth) {
      // Mirror the artwork beyond its left edge to fill any additional back-cover bleed.
      const extension = document.createElement('div');
      extension.style.cssText = `position:absolute;right:${artworkWidth}mm;top:0;width:${width - artworkWidth}mm;height:100%;transform:scaleX(-1);background:url("${artwork.src}") left top / ${artworkWidth}mm 100% no-repeat`;
      spread.append(extension);
    }
    spread.append(artwork);
  } else for (const [index, leaf] of [front, back].entries()) {
    const panel = document.createElement('div');
    panel.className = 'admin-cover-panel';
    panel.dataset.coverSide = index === 0 ? 'front' : 'back';
    leaf.style.left = index === 0 ? '0' : `-${spec.bleed}mm`;
    panel.append(leaf);
    if (index === 1) {
      const spine = document.createElement('div');
      spine.className = 'admin-cover-spine';
      spine.dataset.spineMm = String(spec.spine);
      spread.append(spine);
    }
    spread.append(panel);
  }
  book.replaceChildren(spread);
  book.dataset.pageCount = '1';
  document.querySelector('.admin-print-actions')?.remove();
  return { width, height };
}
