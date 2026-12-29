'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8').replace(/\r\n/g,'\n')
const pkg=JSON.parse(read('package.json'))

test('desktop metadata and portable startup guide use the package version',()=>{
 const code=read('desktop/PinBridge.cs')
 assert.ok(code.includes('AssemblyProduct("PinBridge")'))
 for(const field of ['AssemblyVersion','AssemblyFileVersion'])
  assert.ok(code.includes(field+'("'+pkg.version+'.0")'))
 assert.ok(read('desktop/PinBridge.manifest').includes('assemblyIdentity version="'+pkg.version+'.0"'))
 assert.ok(code.includes('PinBridge 对针  ·  '+pkg.version+'"'))
 assert.ok(read('tools/quickstart.txt').split('\n')[0].includes(' '+pkg.version+' '))
})

test('offline build carries both license notices and a signing policy link',()=>{
 const page=require('../tools/build-web').build()
 assert.equal(pkg.license,'MIT')
 for(const file of ['LICENSE','examples/NOTICE.txt'])assert.ok(page.includes(read(file).trim()))
 assert.match(page,/docs\/signing\.md">Code signing policy/)
 assert.match(read('LICENSE'),/Copyright \(c\) 2026 fngjuny/)
})

test('Windows packaging keeps licenses and signing policy with the app',()=>{
 for(const file of ['tools/build-desktop.ps1','tools/build-windows.ps1']){
  const sources=read(file).split('\n').find(line=>line.includes('ls-files --'))
  assert.ok(sources.includes(' LICENSE docs/signing.md'))
  assert.doesNotMatch(sources,/\b(?:runs|private|dist)\b/)
 }
})
