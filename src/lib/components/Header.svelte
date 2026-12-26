<script lang="ts">
  import { onMount } from 'svelte';
  import { links } from '$lib/content';

  const nav = [
    { href: '#projects', label: 'Projects' },
    { href: '#experience', label: 'Experience' },
    { href: '#about', label: 'About' },
    { href: '#contact', label: 'Contact' }
  ];
  let solid = $state(false);
  onMount(() => check());
  const check = () => (solid = scrollY > innerHeight * 0.6);
</script>

<svelte:window onscroll={check} onresize={check} />

<a class="skip" href="#projects">Skip to projects</a>
<header class:solid>
  <a class="name" href="#top">Duffy Adams</a>
  <nav aria-label="Main">
    {#each nav as item}<a href={item.href}>{item.label}</a>{/each}
  </nav>
  <div class="actions">
    <a class="contact" href="#contact">Contact</a>
    <a class="button" href={links.resume} download={links.resumeFileName}>Resume</a>
  </div>
</header>

<style>
  header {
    position: fixed; inset: 0 0 auto; z-index: 20; display: flex; align-items: center; gap: 2rem;
    padding: 0.85rem var(--gutter); color: var(--ink); transition: background-color 260ms ease, color 260ms ease;
  }
  header.solid { background: rgb(35 29 56 / 0.97); color: var(--paper); }
  .name { font-family: var(--font-display); font-weight: 800; font-size: 1.625rem; letter-spacing: -0.005em; white-space: nowrap; }
  nav { display: none; gap: 1.75rem; margin-left: auto; font-weight: 700; }
  nav a:hover, .contact:hover { text-decoration: underline; text-underline-offset: 0.3em; text-decoration-thickness: 2px; }
  .actions { display: flex; align-items: center; gap: 1.1rem; margin-left: auto; }
  .contact { font-weight: 700; }
  .button { --tall: 2.6rem; min-height: var(--tall); padding-inline: 1rem; }
  .solid .button { background: var(--sun); color: var(--ink); }
  @supports (text-box: trim-both cap alphabetic) {
    .name, nav a, .contact { padding-block: 0.7rem; text-box: trim-both cap alphabetic; }
  }
  .skip { position: fixed; left: 1rem; top: -5rem; z-index: 30; background: var(--sun); color: var(--ink); padding: 0.6rem 1rem; font-weight: 700; border-radius: 0.5rem; }
  .skip:focus { top: 1rem; }
  @media (max-width: 22rem) {
    header, .actions { gap: 0.65rem; }
    .name { font-size: 1.375rem; }
    .button { padding-inline: 0.8rem; }
  }
  @media (min-width: 52rem) {
    nav { display: flex; }
    .actions { margin-left: 0; }
    .contact { display: none; }
  }
</style>
