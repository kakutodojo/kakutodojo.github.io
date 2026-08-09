import { copyFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDirectory = path.join(rootDirectory, 'dist')

await copyFile(path.join(distDirectory, 'index.html'), path.join(distDirectory, '404.html'))
