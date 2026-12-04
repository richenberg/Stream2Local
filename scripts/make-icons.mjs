import sharp from 'sharp'
import pngToIco from 'png-to-ico'
import { writeFileSync, readFileSync } from 'fs'
const root = process.argv[2]
const svg = readFileSync(`${root}/resources/icon.svg`)
await sharp(svg, { density: 384 }).resize(512, 512).png().toFile(`${root}/resources/icon.png`)
await sharp(svg, { density: 384 }).resize(1024, 1024).png().toFile(`${root}/build/icon.png`)
const sizes = await Promise.all([16, 24, 32, 48, 64, 128, 256].map((s) => sharp(svg, { density: 384 }).resize(s, s).png().toBuffer()))
writeFileSync(`${root}/build/icon.ico`, await pngToIco(sizes))
console.log('icons written')
