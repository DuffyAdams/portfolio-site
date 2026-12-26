<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { links, projects } from '$lib/content';
  import { smallScreen } from '$lib/scene/files';
  import type { World } from '$lib/scene/world';
  import ProjectText from './ProjectText.svelte';

  /** The opaque part of the page that slides over the city between Chula Vista and the pier. */
  let { children }: { children: Snippet } = $props();

  const project = (title: string) => projects.find((p) => p.title === title)!;
  const traffic = project('San Diego Traffic Watch'), flex = project('FLEX'), dialdev = project('DialDev');
  const HOME = 10, PIER = 11;
  let canvas: HTMLCanvasElement;
  let root: HTMLElement;
  let sheet: HTMLElement;
  let stage: HTMLElement;
  let state = $state<'loading' | 'ready' | 'failed'>('loading');

  onMount(() => {
    let world: World | undefined;
    let gone = false;
    // Phone browsers slide their address bar in when you scroll up. Sizes are fixed when the page opens, so that never moves the text or the camera.
    const touch = matchMedia('(pointer: coarse)').matches;
    let width = 0, height = 1;
    const measure = () => {
      const across = document.documentElement.clientWidth;
      if (touch && across === width) return;
      width = across; height = innerHeight;
      if (!touch) return;
      root.style.removeProperty('--stage'); const tallest = stage.clientHeight; // the height with the bar gone, where the browser knows it
      root.style.setProperty('--vh', `${height / 100}px`);
      root.style.setProperty('--stage', `${Math.max(tallest, Math.min(screen.height, height + 110))}px`);
    };
    measure();
    const stops = [...root.querySelectorAll<HTMLElement>('[data-shot]')];

    // Each text block owns a camera shot; between blocks the camera flies from one to the next.
    const update = () => {
      const middle = height / 2, cover = sheet.getBoundingClientRect();
      // On a phone the card would cover the view, so the camera arrives while the card is still low and holds until it's gone.
      const tall = innerWidth < height * 0.9;
      const points = stops.flatMap((el) => {
        const r = el.getBoundingClientRect(), shot = Number(el.dataset.shot);
        return tall && shot && r.height ? [{ shot, y: r.top - height * 0.14 }, { shot, y: Math.max(r.top, r.bottom + height * 0.05) }] : [{ shot, y: r.top + r.height / 2 }];
      });
      let p = points[0].shot;
      if (scrollY > 2) {
        for (let i = 0; i < points.length; i++) {
          const a = points[i], b = points[i + 1];
          if (a.y > middle) break;
          p = b && b.y > middle ? a.shot + ((b.shot - a.shot) * (middle - a.y)) / (b.y - a.y) : a.shot;
        }
      }
      // The trip to the pier happens behind the sheet; only the last bit of the approach shows.
      // While the sheet covers everything, wait at whichever end is closer.
      if (p > HOME) p = cover.top + cover.bottom > height ? HOME : PIER - 0.16 * Math.max(0, Math.min(1, cover.bottom / height));
      const early = height * 0.4;
      world?.setProgress(p);
      world?.setVisible(cover.top > -early || cover.bottom < height + early);
    };

    const resized = () => { measure(); update(); };
    addEventListener('scroll', update, { passive: true });
    addEventListener('resize', resized);

    (async () => {
      try {
        const { createWorld } = await import('$lib/scene/world');
        if (gone) return;
        world = await createWorld(canvas, {
          small: matchMedia(smallScreen).matches,
          reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
          onReady: () => (state = 'ready')
        });
        if (gone) return world.dispose();
        if (import.meta.env.DEV) (window as unknown as { world: World }).world = world;
        update();
      } catch (error) {
        console.error(error);
        state = 'failed';
      }
    })();

    return () => {
      gone = true;
      removeEventListener('scroll', update);
      removeEventListener('resize', resized);
      world?.dispose();
    };
  });

  /** Play previews only while they are on screen, and never for people who prefer less motion. */
  function playInView(node: HTMLVideoElement) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(([e]) => (e.isIntersecting ? node.play().catch(() => {}) : node.pause()), { threshold: 0.3 });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  }
</script>

<div class="journey" class:flat={state === 'failed'} id="top" bind:this={root}>
  <div class="stage" class:ready={state === 'ready'} aria-hidden="true" bind:this={stage}>
    {#if state === 'failed'}<img src="/scene/still.webp" alt="" />{/if}
    <canvas bind:this={canvas}></canvas>
  </div>

  <section class="first" data-shot="0">
    <div class="copy">
      <h1>Duffy <br />Adams</h1>
      <p class="lead"><strong>Full-stack engineer in San Diego.</strong> I build things when little problems bug me enough.</p>
      <div class="row">
        <a class="button" href="#projects">See my projects</a>
        <a class="button pale" href={links.resume} download={links.resumeFileName}>Download resume</a>
      </div>
    </div>
  </section>

  <section class="leg">
    <div class="copy card" data-shot="1">
      <h2>I ship the whole app.</h2>
      <p>Interface, database, server, and the boring checks that keep it all working.</p>
      <p>I direct AI coding agents to move fast, then test what they hand me the way I test software at my day job. Which models? Whatever is winning this month. I’m always digging through the benchmarks, and I built my own lab to compare them.</p>
    </div>
  </section>

  <section class="leg right" id="projects">
    <div class="copy" data-shot="2">
      <h2 class="sign">San Diego <br />Traffic Watch</h2>
      <div class="card">
        <p class="lead">{traffic.hook}</p>
        <video use:playInView src={traffic.preview} poster={traffic.previewPoster} width="1200" height="750" muted loop playsinline preload="none" aria-label="The live incident map"></video>
      </div>
    </div>
    <div class="copy card" data-shot="3"><ProjectText project={traffic} demo="Open the live map" /></div>
  </section>

  <div class="sunset" data-shot="4"></div>

  <section class="leg">
    <div class="copy" data-shot="5">
      <h2 class="sign">FLEX</h2>
      <p class="lead card">{flex.hook}</p>
    </div>
    <div class="copy card" data-shot="6"><ProjectText project={flex} demo="Visit flexapp.dev" /></div>
  </section>

  <section class="leg right">
    <div class="copy" data-shot="7">
      <h2 class="sign">DialDev</h2>
      <div class="card">
        <p class="lead">{dialdev.hook}</p>
        <img src={dialdev.preview} alt="DialDev showing two phone accounts and a timeline of the call" width="1600" height="1103" loading="lazy" />
      </div>
    </div>
    <div class="copy card" data-shot="7"><ProjectText project={dialdev} demo={dialdev.demoLabel} /></div>
  </section>

  <section class="leg about">
    <div class="copy card" id="about" data-shot="8">
      <img class="me" src="/assets/sdsu-profile-pic.webp" alt="Duffy in an SDSU graduation gown on campus" loading="lazy" />
      <h2>About me</h2>
      <p>I finished my computer science degree at SDSU in May 2026. I did tech support at ICSolutions while I worked through school, first at Southwestern and then here, fixing phones, tablets, and kiosks.</p>
      <p>The more I fixed other people’s systems, the more I wanted to build my own tools.</p>
    </div>
  </section>

  <section class="leg right">
    <div class="copy card" data-shot="10">
      <h2>Before that, Chula Vista</h2>
      <p>My family got me into tech when I was young, and it stuck. Part of why I do this is to keep that going. I also spent six years at the Chick-fil-A down here, which is where I learned to run a shift and train people.</p>
      <p>These days I’m on the QA team at ICS, and I build stuff the rest of the time. I care more about useful than impressive. Outside of code, I’ve been training for over ten years, which is pretty much how FLEX happened.</p>
    </div>
  </section>

  <div class="sheet" bind:this={sheet}>{@render children()}</div>

  <footer data-shot="11">
    <div class="talk" id="contact">
      <h2>Hiring? <br />Let’s talk.</h2>
      <p><a class="mail" href={links.email}>{links.emailAddress}</a></p>
      <div class="row">
        <a class="button sun" href={links.resume} download={links.resumeFileName}>Download resume</a>
        <a class="button dark" href={links.github} target="_blank" rel="noreferrer">GitHub</a>
        <a class="button dark" href={links.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>
        <a class="button dark" href={links.terminal}>Terminal version</a>
      </div>
    </div>
    <p class="credit">City modeled and lit in Blender, running live in your browser. The figures on the beach are the real ones from FLEX. Built with SvelteKit and three.js.</p>
  </footer>
</div>

<style>
  .journey { position: relative; color: var(--ink); background: linear-gradient(#9fa3c6, #c6a4b8 12%, #e3ab98 24%, #54365a 50%, var(--night) 70%); }
  .stage { position: sticky; top: 0; height: 100vh; height: var(--stage, 100lvh); margin-bottom: -100vh; margin-bottom: calc(-1 * var(--stage, 100lvh)); overflow: hidden; }
  canvas, .stage img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  canvas { opacity: 0; transition: opacity 700ms ease; }
  .ready canvas { opacity: 1; }
  section, footer { position: relative; padding-inline: var(--gutter); }
  .first { min-height: calc(var(--vh, 1svh) * 100); padding-top: clamp(6rem, var(--vh, 1svh) * 15, 10rem); }
  .first .copy { width: min(100%, 28rem); }
  .first .lead { margin-top: 1.5rem; }
  .first strong { display: block; font-weight: 700; }
  .copy { width: min(100%, 28rem); }
  .leg { display: flex; flex-direction: column; align-items: flex-start; gap: calc(var(--vh, 1svh) * 90); padding-block: calc(var(--vh, 1svh) * 48); }
  .right { align-items: flex-end; }
  h1 { font-size: clamp(4.5rem, 1.2rem + 9.2vw, 11rem); line-height: 0.8; letter-spacing: -0.022em; margin-left: -0.035em; }
  .copy p { margin-top: 1.1rem; font-weight: 500; }
  .lead { font-size: var(--text-lead); line-height: 1.32; letter-spacing: -0.005em; text-wrap: balance; }
  .card .lead, .lead.card { text-wrap: pretty; }
  .row { display: flex; flex-wrap: wrap; gap: 0.7rem; margin-top: 1.7rem; }
  .button.pale { background: rgb(255 244 230 / 0.72); color: var(--ink); }
  .button.pale:hover { background: var(--paper); }
  .card { padding: 1.7rem 1.8rem 1.8rem; border-radius: 1rem; background: rgb(255 240 226 / 0.96); }
  .copy > .sign + .card { margin-top: 0.8rem; padding-block: 1.3rem 1.4rem; }
  .sign { font-size: clamp(2rem, 1.3rem + 2.1vw, 3.1rem); }
  .copy .card > :global(:first-child), .card > :global(:first-child) { margin-top: 0; }
  .card video, .card img { display: block; width: 100%; height: auto; margin-top: 1.1rem; border-radius: 0.6rem; }
  .card .me { width: 9.5rem; aspect-ratio: 1; object-fit: cover; object-position: 50% 30%; border-radius: 0.8rem; margin: 0 0 1.2rem; }
  .sunset { position: relative; height: calc(var(--vh, 1svh) * 110); }
  #about { scroll-margin-top: calc(var(--vh, 1svh) * 12); }
  .sheet { position: relative; z-index: 1; color: var(--paper); background: var(--dusk); border-radius: 1.75rem 1.75rem 0 0; }

  footer { min-height: calc(var(--vh, 1svh) * 148); display: flex; flex-direction: column; justify-content: space-between; gap: 2rem; padding-top: calc(var(--vh, 1svh) * 88); padding-bottom: 1.6rem; color: var(--paper); }
  .flat footer { background: linear-gradient(transparent, rgb(23 21 42 / 0.9) 45%); }
  .talk { width: min(100%, 34rem); scroll-margin-top: calc(var(--vh, 1svh) * 38); }
  footer h2 { font-size: var(--text-display); line-height: 0.84; letter-spacing: -0.018em; margin-left: -0.03em; }
  .mail { display: inline-block; margin-top: 1.3rem; font-size: clamp(1.1875rem, 0.95rem + 1vw, 1.6875rem); font-weight: 700; letter-spacing: -0.01em; text-decoration: underline; text-decoration-color: var(--sun); text-decoration-thickness: 2px; text-underline-offset: 0.25em; }
  .mail:hover { color: var(--sun); }
  .button.dark { background: rgb(23 21 42 / 0.82); color: var(--paper); }
  .button.dark:hover { background: #3a3059; }
  .credit { font-size: var(--text-small); line-height: 1.5; color: var(--soft); max-width: var(--measure); text-wrap: pretty; }

  @media (max-width: 52rem) {
    .first { padding-top: 5.5rem; }
    .leg .copy { width: 100%; }
    .leg { padding-block: calc(var(--vh, 1svh) * 75) calc(var(--vh, 1svh) * 55); gap: calc(var(--vh, 1svh) * 120); }
    .card { padding: 1.35rem; }
    h1 { font-size: clamp(4.5rem, 27vw, 8rem); }
    .first .lead { margin-top: 1.25rem; }
    .first .button { padding-inline: 0.95rem; }
    .card .me { width: 7rem; }
    #about { scroll-margin-top: calc(var(--vh, 1svh) * 58); }
    .sheet { border-radius: 1.25rem 1.25rem 0 0; }
    footer { padding-top: calc(var(--vh, 1svh) * 100); min-height: 0; gap: 2.5rem; }
  }
</style>
