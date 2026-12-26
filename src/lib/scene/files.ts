import { version } from '$app/environment';

/** Scene files keep their names between builds and browsers cache them for days, so the address carries the build. */
export const asset = (name: string) => `/scene/${name}?v=${version}`;

/** Screens that get the lighter scene. */
export const smallScreen = '(max-width: 52rem) or (pointer: coarse)';

/** Baked light the opening needs, and the address of one light texture. Small screens get half-size ones. */
export const opening = ['city', 'fore', 'laptop', 'bridge'];
export const lightmap = (name: string, small: boolean) => asset(`${name}${small ? '-m' : ''}.avif`);
