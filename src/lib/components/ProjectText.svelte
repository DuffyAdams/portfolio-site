<script lang="ts">
  import type { Project } from '$lib/content';
  let { project, demo }: { project: Project; demo?: string } = $props();
</script>

<p class="about">{project.description}</p>
<ul>
  {#each project.highlights as item}<li><strong>{item[0]}</strong> {item[1]}</li>{/each}
</ul>
<p class="tech"><strong>Built with</strong> {project.tech.join(', ')}</p>
<div class="row">
  <a class="button" href={project.demoHref} target="_blank" rel="noreferrer">{demo}</a>
  {#if project.githubHref}<a class="button pale" href={project.githubHref} target="_blank" rel="noreferrer">View code</a>{/if}
</div>

<style>
  .about { font-size: 1.1875rem; line-height: 1.38; }
  ul { margin-top: 1rem; font-size: 1.0625rem; }
  li { padding-block: 0.5rem; border-top: 1px solid rgb(35 29 56 / 0.18); line-height: 1.36; color: var(--ink-soft); }
  strong { font-weight: 700; color: var(--ink); }
  .tech { padding-top: 0.6rem; border-top: 1px solid rgb(35 29 56 / 0.18); font-size: var(--text-small); line-height: 1.45; color: var(--ink-soft); }
  .row { display: flex; flex-wrap: wrap; gap: 0.7rem; margin-top: 1.2rem; }
  .pale { background: rgb(35 29 56 / 0.1); color: var(--ink); }
  .pale:hover { background: rgb(35 29 56 / 0.18); }
</style>
