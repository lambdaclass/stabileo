import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BlogPage from '../../../components/blog/BlogPage.svelte';
import { setPublicLocale } from '../../i18n/store.svelte';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { MCP_COMMANDS, MCP_CURSOR_FILE, MCP_CURSOR_LINK, MCP_DOCTOR, MCP_EXTENSION_URL, MCP_RUN, MCP_VERSION } from '../../mcp-install';
import { mcpPage } from '../pages/mcp';
import type { Block } from '../types';

const asks = (locale: keyof typeof mcpPage.i18n) => mcpPage.i18n[locale]!.blocks.filter((b): b is Extract<Block, { k: 'ask' }> => b.k === 'ask');
const html = (locale: (typeof PUBLIC_LOCALES)[number]) => {
  setPublicLocale(locale);
  const { body } = render(BlogPage, { props: { path: '/mcp' } });
  setPublicLocale('en');
  return body;
};
const text = (markup: string) => markup.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const numbers = (value: string) => (value.replace(/(\d),(\d)/g, '$1.$2').match(/\d+(?:\.\d+)?/g) ?? []).sort();

describe('the Stabileo MCP page', () => {
  it('quotes the same numbers in every language, in the prompts and in the answers', () => {
    for (const locale of PUBLIC_LOCALES) {
      asks(locale).forEach((ask, i) => {
        const english = asks('en')[i];
        expect(ask.figures.map(([value]) => numbers(value)), `${locale}: figures of ${i}`).toEqual(english.figures.map(([value]) => numbers(value)));
        expect(ask.figures.map(([, label]) => numbers(label)), `${locale}: labels of ${i}`).toEqual(english.figures.map(([, label]) => numbers(label)));
        expect(numbers(ask.t), `${locale}: prompt ${i}`).toEqual(numbers(english.t));
      });
    }
  });

  it('gives each check of the second opinion the verdict its numbers have', () => {
    const [agrees, sign, differs] = asks('en')[1].figures;
    const off = ([claim, label]: [string, string]) => Math.abs(1 - parseFloat(claim) / parseFloat(label.match(/gives ([\d.]+)/)![1]));
    expect(off(agrees)).toBeLessThan(0.002);
    expect(sign[1]).toMatch(/opposite sign/);
    expect(off(differs)).toBeGreaterThan(0.05);
  });

  it('answers the truss question with the shallowest depth under the limit it states', () => {
    const truss = asks('en')[2];
    const limit = (24 / 500) * 1000;
    const rows = truss.figures.map(([depth, label]) => [parseFloat(depth), parseFloat(label)]);
    expect(truss.answer).toContain(`${limit} mm`);
    expect(truss.answer).toContain(`${rows.find(([, deflection]) => deflection < limit)![0]} m`);
  });

  it('has its pictures at the size it declares', () => {
    for (const { shot } of asks('en')) {
      if (!shot) continue;
      for (const width of [800, 1600]) for (const type of ['avif', 'webp']) expect(existsSync(new URL(`../../../../public/screenshots/${shot.base}-${width}.${type}`, import.meta.url)), `${shot.base}-${width}.${type}`).toBe(true);
      const file = readFileSync(new URL(`../../../../public/screenshots/${shot.base}-1600.webp`, import.meta.url));
      expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]).toEqual([shot.w, shot.h]);
    }
  });

  it('leads from its first button to the installation, and shows every command as it is run', () => {
    for (const locale of ['en', 'es', 'pt'] as const) {
      const page = html(locale);
      expect(page).toContain('href="#install"');
      expect(page.match(/id="install"/g)).toHaveLength(1);
      expect(page).toContain(`href="${MCP_EXTENSION_URL}"`);
      const shown = [...page.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map(([, code]) => text(code));
      expect(shown).toEqual([MCP_CURSOR_FILE, ...MCP_COMMANDS.map(({ command }) => command), MCP_RUN, MCP_DOCTOR]);
    }
  });

  it('is plain to a reader without scripts: the steps for Claude Desktop are open', () => {
    expect(html('en')).toMatch(/<details name="mcp-client" open(?:="")?[^>]*><summary[^>]*>Claude Desktop/);
  });
});

describe('the installation of Stabileo MCP', () => {
  it('starts the same server everywhere', () => {
    const { mcpServers } = JSON.parse(MCP_CURSOR_FILE);
    expect(mcpServers).toEqual({ stabileo: { command: 'npx', args: ['-y', '@stabileo/mcp'] } });
    expect(JSON.parse(atob(new URL(MCP_CURSOR_LINK).searchParams.get('config')!))).toEqual(mcpServers.stabileo);
    const vscode = MCP_COMMANDS.find(({ name }) => name === 'VS Code')!.command;
    expect(JSON.parse(vscode.match(/'(.*)'/)![1])).toEqual({ name: 'stabileo', ...mcpServers.stabileo });
    for (const { name, command } of MCP_COMMANDS) if (name !== 'VS Code') expect(command.endsWith('npx -y @stabileo/mcp'), name).toBe(true);
  });

  it('downloads the extension of one release, never whatever is newest', () => {
    expect(MCP_EXTENSION_URL).toBe(`https://github.com/lambdaclass/stabileo/releases/download/mcp-v${MCP_VERSION}/stabileo-mcp-${MCP_VERSION}.mcpb`);
  });
});
