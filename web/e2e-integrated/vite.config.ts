import { mergeConfig, type ConfigEnv, type UserConfigExport } from 'vite';
import base from '../vite.config';

const resolve = async (config: UserConfigExport, env: ConfigEnv) => (typeof config === 'function' ? config(env) : config);

/** `/api` on the site's own origin, as Caddy serves it, and a cache no other dev server shares. */
export default async (env: ConfigEnv) =>
  mergeConfig(await resolve(base as UserConfigExport, env), {
    cacheDir: process.env.INTEGRATED_CACHE!,
    server: { proxy: { '/api': process.env.INTEGRATED_API! } },
  });
