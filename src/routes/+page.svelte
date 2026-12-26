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
                <h3>{job.role}, <span>{job.company}</span></h3>
                <p>{job.summary}</p>
                {#if job.bullets.length}<ul>{#each job.bullets as b}<li>{b}</li>{/each}</ul>{/if}
              </div>
            </li>
          {/each}
          {#each education as school}
            <li>
              <p class="dates">{school.dates}</p>
              <div><h3>{school.degree}, <span>{school.school}</span></h3></div>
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
  .body { padding-block: clamp(5rem, 9vw, 8rem); display: grid; gap: clamp(5rem, 10vw, 8.5rem); }
  section { scroll-margin-top: 6rem; }
  p { color: var(--soft); max-width: var(--measure); }
  .small { margin-top: 2.5rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 2.4rem 3rem; }
  h3 span { font-weight: 450; color: var(--soft); }
  .kind { font-size: var(--text-small); font-weight: 600; color: var(--sun); }
  .small li > p:not(.kind) { margin-top: 0.5rem; }
  .links { display: flex; gap: 1.2rem; font-weight: 700; color: var(--paper); }
  .links a { text-decoration: underline; text-decoration-color: var(--sun); text-decoration-thickness: 2px; text-underline-offset: 0.25em; }
  .links a:hover { color: var(--sun); }
  .jobs { margin-top: 2.5rem; display: grid; }
  .jobs > li { display: grid; gap: 0.4rem 2.5rem; padding-block: 1.8rem; border-top: 1px solid var(--line); }
  .jobs h3 + p { margin-top: 0.5rem; }
  .jobs ul { margin-top: 1rem; display: grid; gap: 0.55rem; max-width: var(--measure); color: var(--soft); }
  .jobs ul li { position: relative; padding-left: 1.1rem; }
  .jobs ul li::before { content: ''; position: absolute; left: 0; top: 0.7em; width: 0.6rem; height: 2px; background: var(--sun); }
  .dates { font-size: var(--text); line-height: calc(1.25 * var(--text-title)); font-weight: 600; font-variant-numeric: tabular-nums; color: var(--sun); }
  .skills { margin-top: 2.2rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr)); gap: 1.6rem 3rem; }
  dt { font-weight: 750; font-size: var(--text-title); line-height: 1.25; letter-spacing: -0.012em; }
  dd { color: var(--soft); margin: 0.2rem 0 0; }
  @media (min-width: 60rem) {
    .jobs > li { grid-template-columns: 13rem 1fr; }
  }
</style>
