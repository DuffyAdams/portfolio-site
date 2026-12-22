import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

const config = {
  preprocess: vitePreprocess(),
  // Writes plain files to build/, which nginx serves.
  kit: { adapter: adapter() }
};

export default config;
