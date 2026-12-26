<script lang="ts">
  import type { Project } from '$lib/content';
  let { project, demo }: { project: Project; demo?: string } = $props();
</script>

<p>{project.description}</p>
<ul>
  {#each project.highlights as item}<li>{item}</li>{/each}
</ul>
<p class="tech">{project.tech.join(', ')}</p>
<div class="row">
  <a class="button" href={project.demoHref} target="_blank" rel="noreferrer">{demo}</a>
  {#if project.githubHref}<a class="button pale" href={project.githubHref} target="_blank" rel="noreferrer">View code</a>{/if}
</div>

<style>
  p { font-weight: 500; }
  ul { margin-top: 0.9rem; display: grid; gap: 0.55rem; font-weight: 500; }
  li { padding-left: 1.1rem; position: relative; line-height: 1.45; }
  li::before { content: ''; position: absolute; left: 0; top: 0.64em; width: 0.6rem; height: 2px; background: currentColor; }
  .tech { margin-top: 1.1rem; font-size: var(--text-small); line-height: 1.45; opacity: 0.85; }
  .row { display: flex; flex-wrap: wrap; gap: 0.7rem; margin-top: 1.5rem; }
  .pale { background: rgb(35 29 56 / 0.1); color: var(--ink); }
  .pale:hover { background: rgb(35 29 56 / 0.18); }
</style>
