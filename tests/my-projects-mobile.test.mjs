import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const source = readFileSync(
  new URL('../src/components/Sections/MyProyects.astro', import.meta.url),
  'utf8',
);

test('desktop split layout is shown only on lg+ viewports', () => {
  assert.match(
    source,
    /<div\s+class="hidden lg:flex[^"]*"[^>]*>[\s\S]*?id="project-titles"[\s\S]*?id="project-visual"/,
  );
});

test('mobile stacked layout renders text before media and places the CTA after all projects', () => {
  assert.match(source, /<div[^>]*class="[^"]*\blg:hidden\b[^"]*"[^>]*data-projects-mobile/);

  const mobileStart = source.indexOf('data-projects-mobile');
  const sectionEnd = source.indexOf('</section>', mobileStart);
  assert.ok(mobileStart !== -1 && sectionEnd > mobileStart);
  const mobileBlock = source.slice(mobileStart, sectionEnd);

  assert.doesNotMatch(mobileBlock, /\bid=/);

  const mapIndex = mobileBlock.indexOf('projects.map(');
  const ctaIndex = mobileBlock.indexOf('data-mobile-projects-cta');
  assert.ok(mapIndex !== -1, 'Expected projects.map in mobile container');
  assert.ok(ctaIndex > mapIndex, 'Expected data-mobile-projects-cta after projects.map');

  const cardSection = mobileBlock.slice(mapIndex, ctaIndex);
  const ctaSection = mobileBlock.slice(ctaIndex);

  assert.match(cardSection, /data-mobile-project/);
  assert.match(cardSection, /<LogoCard[^>]*animate=\{false\}[^>]*compact/);
  assert.match(cardSection, /data-mobile-project-video/);

  const titleIndex = cardSection.indexOf('project.title');
  const descriptionIndex = cardSection.indexOf('project.description');
  const mediaIndices = [
    cardSection.indexOf('<LogoCard'),
    cardSection.indexOf('<video'),
    cardSection.indexOf('<img'),
  ].filter((index) => index !== -1);

  assert.equal(mediaIndices.length, 3, 'Expected LogoCard, video, and image branches');
  const firstMediaIndex = Math.min(...mediaIndices);
  assert.ok(titleIndex !== -1 && titleIndex < firstMediaIndex, 'Title must precede media');
  assert.ok(descriptionIndex !== -1 && descriptionIndex < firstMediaIndex, 'Description must precede media');

  assert.match(ctaSection, /Ver todos los proyectos/);
  assert.match(ctaSection, /View all projects/);
});

test('every video tag defers loading, uses object-contain, and avoids autoplay/object-cover', () => {
  const videoTags = source.match(/<video\b[\s\S]*?\/>/g) ?? [];
  assert.equal(videoTags.length, 2);

  for (const video of videoTags) {
    assert.match(video, /\bdata-src=/);
    assert.match(video, /preload="none"/);
    assert.match(video, /\bmuted\b/);
    assert.match(video, /\bloop\b/);
    assert.match(video, /\bplaysinline\b/);
    assert.match(video, /width="1280"/);
    assert.match(video, /height="720"/);
    assert.match(video, /\bobject-contain\b/);
    assert.doesNotMatch(video, /\ssrc=/);
    assert.doesNotMatch(video, /\bautoplay\b/);
    assert.doesNotMatch(video, /\bobject-cover\b/);
    assert.doesNotMatch(video, /bg-primary\/10/);
  }
});

test('initializeProjects observes mobile videos with maxConcurrent: 1 and refreshes across lg breakpoint', () => {
  const initBlock = source.match(/function initializeProjects\(\)[\s\S]*?<\/script>/)?.[0] ?? '';
  assert.ok(initBlock);
  assert.match(initBlock, /createProjectVideos\(\{\s*maxConcurrent:\s*1\s*\}\)/);
  assert.match(
    initBlock,
    /querySelectorAll(?:<[^>]+>)?\(["']\[data-mobile-project-video\]["']\)[\s\S]*?videos\.observe\(/,
  );
  assert.match(
    initBlock,
    /matchMedia\(["']\(min-width:\s*1024px\)["']\)[\s\S]*?addEventListener\(\s*["']change["'][\s\S]*?videos\.refresh\(\)[\s\S]*?signal:\s*controller\.signal/,
  );
});
