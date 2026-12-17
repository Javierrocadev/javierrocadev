import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const carousel = read('../src/components/Sections/Carrousel.astro');

test('KeenSlider enables free-mode touch and pointer dragging with looping', () => {
  const sliderMatch = carousel.match(
    /new\s+KeenSlider\s*\(\s*sliderElement\s*,\s*\{([\s\S]*?)\n\s*\}\s*\);/
  );
  assert.ok(sliderMatch, 'Expected KeenSlider initialization block');
  const optionsBody = sliderMatch[1];

  assert.match(optionsBody, /loop:\s*true\b/);
  assert.match(optionsBody, /drag:\s*true\b/);
  assert.match(optionsBody, /mode:\s*["']free["']/);
  assert.match(optionsBody, /perView:\s*2\.5\b/);
});

test('.keen-slider preserves touch-action: pan-y and adds grab/grabbing cursors', () => {
  const styleMatch = carousel.match(/<style>([\s\S]*?)<\/style>/);
  assert.ok(styleMatch, 'Expected <style> block in Carrousel.astro');
  const styleBody = styleMatch[1];

  const baseRuleMatch = styleBody.match(/\.keen-slider\s*\{([\s\S]*?)\}/);
  assert.ok(baseRuleMatch, 'Expected .keen-slider CSS rule');
  const baseRule = baseRuleMatch[1];
  assert.match(baseRule, /touch-action:\s*pan-y\s*;/);
  assert.match(baseRule, /user-select:\s*none\s*;/);
  assert.match(baseRule, /cursor:\s*grab\s*;/);

  const draggingRuleMatch = styleBody.match(/\.keen-slider\.is-dragging\s*\{([\s\S]*?)\}/);
  assert.ok(draggingRuleMatch, 'Expected .keen-slider.is-dragging CSS rule');
  assert.match(draggingRuleMatch[1], /cursor:\s*grabbing\s*;/);
});

test('drag lifecycle hooks and cleanup coordinate marquee pause, resume, and timer teardown', () => {
  const startMarqueeMatch = carousel.match(/function\s+startMarquee\s*\(\s*s\s*\)\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(startMarqueeMatch, 'Expected startMarquee function');
  assert.match(startMarqueeMatch[1], /if\s*\(\s*!isCarouselVisible\s*\|\|\s*document\.hidden\s*\|\|\s*isDragging\s*\)\s*return\s*;/);

  const dragStartedMatch = carousel.match(/dragStarted\s*\(\s*s\s*\)\s*\{([\s\S]*?)\n\s*\},/);
  assert.ok(dragStartedMatch, 'Expected dragStarted hook');
  const dragStartedBody = dragStartedMatch[1];
  assert.match(dragStartedBody, /isDragging\s*=\s*true\s*;/);
  assert.match(dragStartedBody, /resumeAfterInteraction\s*=\s*true\s*;/);
  assert.match(dragStartedBody, /stopMarquee\s*\(\s*s\s*\)\s*;/);
  assert.match(dragStartedBody, /sliderElement\.classList\.add\(["']is-dragging["']\)/);

  const dragEndedMatch = carousel.match(/dragEnded\s*\(\s*s\s*\)\s*\{([\s\S]*?)\n\s*\},/);
  assert.ok(dragEndedMatch, 'Expected dragEnded hook');
  const dragEndedBody = dragEndedMatch[1];
  assert.match(dragEndedBody, /isDragging\s*=\s*false\s*;/);
  assert.match(dragEndedBody, /sliderElement\.classList\.remove\(["']is-dragging["']\)/);
  assert.match(dragEndedBody, /if\s*\(\s*!s\.animator\.active\s*\)\s*\{[\s\S]*?scheduleMarqueeResume\s*\(\s*s\s*\)\s*;[\s\S]*?\}/);

  const animationEndedMatch = carousel.match(/animationEnded\s*\(\s*s\s*\)\s*\{([\s\S]*?)\n\s*\},/);
  assert.ok(animationEndedMatch, 'Expected animationEnded hook');
  const animationEndedBody = animationEndedMatch[1];
  assert.match(animationEndedBody, /if\s*\(\s*isDragging\s*\)\s*return\s*;/);
  assert.match(animationEndedBody, /if\s*\(\s*resumeAfterInteraction\s*\)\s*\{[\s\S]*?resumeAfterInteraction\s*=\s*false\s*;[\s\S]*?scheduleMarqueeResume\s*\(\s*s\s*\)\s*;[\s\S]*?return\s*;[\s\S]*?\}/);
  assert.match(animationEndedBody, /startMarquee\s*\(\s*s\s*\)\s*;/);

  const clearTimeoutFnMatch = carousel.match(/function\s+clearResumeTimeout\s*\(\s*\)\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(clearTimeoutFnMatch, 'Expected clearResumeTimeout helper');
  assert.match(clearTimeoutFnMatch[1], /clearTimeout\s*\(\s*resumeTimeout\s*\)/);

  const cleanupMatch = carousel.match(/cleanupCarousel\s*=\s*\(\s*\)\s*=>\s*\{([\s\S]*?)\n\s*\};/);
  assert.ok(cleanupMatch, 'Expected cleanupCarousel definition');
  const cleanupBody = cleanupMatch[1];
  assert.match(cleanupBody, /clearResumeTimeout\s*\(\s*\)\s*;/);
  assert.match(cleanupBody, /sliderElement\.classList\.remove\(["']is-dragging["']\)/);
  assert.match(cleanupBody, /controller\.abort\s*\(\s*\)\s*;/);
  assert.match(cleanupBody, /visibilityObserver\.disconnect\s*\(\s*\)\s*;/);
  assert.match(cleanupBody, /slider\.destroy\s*\(\s*\)\s*;/);
});

test('carousel slides set draggable="false" on anchor and image elements', () => {
  const createSlidesMatch = carousel.match(/function\s+createSlides\s*\(\s*techArray\s*\)\s*\{([\s\S]*?)\n\}\s*\r?\n/);
  assert.ok(createSlidesMatch, 'Expected createSlides function');
  const slidesBody = createSlidesMatch[1];

  const anchorMatch = slidesBody.match(/<a\b[^>]*>/);
  assert.ok(anchorMatch, 'Expected <a> element inside createSlides template');
  assert.match(anchorMatch[0], /\bdraggable="false"/);

  const imgMatch = slidesBody.match(/<img\b[^>]*>/);
  assert.ok(imgMatch, 'Expected <img> element inside createSlides template');
  assert.match(imgMatch[0], /\bdraggable="false"/);
});

test('carousel navigation arrow group aligns right on mobile and resets on sm+', () => {
  const arrowGroupMatch = carousel.match(
    /<div\s+class="([^"]+)">\s*<button[^>]*id="arrow-left"[\s\S]*?id="arrow-right"/,
  );
  assert.ok(arrowGroupMatch, 'Expected carousel arrow buttons wrapper');
  assert.match(arrowGroupMatch[1], /\bself-end\b/);
  assert.match(arrowGroupMatch[1], /\bsm:self-auto\b/);
});
