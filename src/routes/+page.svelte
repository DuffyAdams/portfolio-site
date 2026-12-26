<script lang="ts">
  import Header from '$lib/components/Header.svelte';
  import Journey from '$lib/components/Journey.svelte';
  import { asset, lightmap, opening, smallScreen } from '$lib/scene/files';
  import { education, jobs, sideProjects, skillGroups } from '$lib/content';
</script>

<svelte:head>
  <!-- The opening scene's files start downloading with the page instead of waiting for the 3D code. -->
  <link rel="preload" href={asset('city.bin')} as="fetch" crossorigin="anonymous" fetchpriority="low" />
  {#each opening as name}
    <link rel="preload" href={lightmap(name, true)} as="image" type="image/avif" media={smallScreen} crossorigin="anonymous" fetchpriority="low" />
    <link rel="preload" href={lightmap(name, false)} as="image" type="image/avif" media={`not (${smallScreen})`} crossorigin="anonymous" fetchpriority="low" />
  {/each}
  <meta property="og:title" content="Duffy Adams | Full-Stack Engineer" />
  <meta property="og:description" content="A miniature San Diego at sunset, and the apps I’ve built: FLEX, San Diego Traffic Watch, DialDev and more." />
  <meta property="og:image" content="https://duffyadams.com/scene/still.webp" />
</svelte:head>

<Header />
<main>
  <Journey>
    <div class="body">
      <section class="wrap">
        <h2>Smaller things</h2>
        <ul class="small">
          {#each sideProjects as item}
            <li>
              <h3>{item.title}</h3>
              <p class="kind">{item.kind}</p>
              <p>{item.blurb}</p>
              {#if item.href || item.githubHref}
                <p class="links">
                  {#if item.href}<a href={item.href} target="_blank" rel="noreferrer">{item.hrefLabel}</a>{/if}
                  {#if item.githubHref}<a href={item.githubHref} target="_blank" rel="noreferrer">Code</a>{/if}
                </p>
              {/if}
            </li>
          {/each}
        </ul>
      </section>

      <section class="wrap" id="experience">
        <h2>Experience</h2>
        <ol class="jobs">
          {#each jobs as job}
            <li>
              <p class="dates">{job.dates}</p>
              <div>
                <h3>{job.role}</h3>
                <p class="place">{job.company}, {job.location}</p>
                <p class="summary">{job.summary}</p>
                {#if job.bullets.length}<ul>{#each job.bullets as b}<li><strong>{b[0]}</strong> {b[1]}</li>{/each}</ul>{/if}
              </div>
            </li>
          {/each}
          {#each education as school}
            <li>
              <p class="dates">{school.dates}</p>
              <div><h3>{school.degree}</h3><p class="place">{school.school}</p></div>
            </li>
          {/each}
        </ol>
      </section>

      <section class="wrap">
        <h2>What I work with</h2>
        <dl class="skills">
          {#each skillGroups as group}
            <div><dt>{group.title}</dt><dd>{group.skills.join(', ')}</dd></div>
          {/each}
        </dl>
      </section>
    </div>
  </Journey>
</main>

<style>
  .body { padding-block: clamp(5rem, 9vw, 8rem); display: grid; gap: clamp(6rem, 11vw, 9.5rem); }
  section { scroll-margin-top: 6rem; }
  h2 { font-size: var(--text-section); line-height: 0.86; letter-spacing: -0.018em; margin-left: -0.03em; }
  p { color: var(--soft); max-width: var(--measure); }
  .small { margin-top: clamp(2.5rem, 4vw, 3.5rem); display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 2.6rem 3rem; }
  .small li { padding-top: 1rem; border-top: 1px solid var(--line); }
  .kind { margin-top: 0.3rem; font-weight: 700; color: var(--sun); }
  .small li > p:not(.kind) { margin-top: 0.7rem; }
  .links { display: flex; gap: 1.2rem; font-weight: 700; color: var(--paper); }
  .links a { text-decoration: underline; text-decoration-color: var(--sun); text-decoration-thickness: 2px; text-underline-offset: 0.25em; }
  .links a:hover { color: var(--sun); }
  .jobs { margin-top: clamp(2.5rem, 4vw, 3.5rem); display: grid; }
  .jobs > li { display: grid; gap: 0.5rem 2.5rem; padding-block: 1.6rem 2.6rem; border-top: 1px solid var(--line); }
  .jobs h3 { font-size: clamp(2rem, 1.6rem + 1.2vw, 2.625rem); line-height: 1; }
  .place { margin-top: 0.4rem; font-weight: 700; color: var(--paper); }
  .summary { margin-top: 1.1rem; font-size: 1.3125rem; line-height: 1.42; color: var(--paper); max-width: 34em; }
  .jobs ul { margin-top: 1.2rem; display: grid; gap: 0.8rem; max-width: var(--measure); color: var(--soft); }
  .jobs ul strong { font-weight: 700; color: var(--paper); }
  .dates { font-family: var(--font-display); font-size: var(--text-title); font-weight: 800; line-height: 1; color: var(--sun); }
  .skills { margin-top: clamp(2.5rem, 4vw, 3.5rem); }
  .skills > div { display: grid; gap: 0.35rem 2.5rem; padding-block: 1.1rem; border-top: 1px solid var(--line); }
  dd { margin: 0; font-size: 1.3125rem; line-height: 1.4; color: var(--soft); }
  @media (min-width: 60rem) {
    .jobs > li, .skills > div { grid-template-columns: 16rem 1fr; }
    .dates { padding-top: 0.35rem; }
    .skills > div { align-items: baseline; }
  }
</style>
