import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const sourceDirectory = fileURLToPath(new URL('../src/', import.meta.url))

export async function bundleTestModule(sources, options = {}) {
  const entry = Array.isArray(sources)
    ? { stdin: { contents: sources.map(source => `export * from './${source}'`).join('\n'), resolveDir: sourceDirectory } }
    : { absWorkingDir: sourceDirectory, entryPoints: [sources] }
  const { outputFiles } = await build({ ...options, ...entry, bundle: true, write: false, format: 'esm' })
  return `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
}

export async function loadTestModule(sources, options) {
  return import(await bundleTestModule(sources, options))
}
