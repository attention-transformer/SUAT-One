// Render the existing vector mark at the exact densities specified by Xcode.
// The built icons are committed so ordinary builds do not need sharp.
const fs=require('node:fs'),path=require('node:path'),sharp=require('sharp')
const set=path.resolve(__dirname,'../mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset')
const master=fs.readFileSync(path.resolve(__dirname,'../public/assets/mark.svg'),'utf8')
const specs=JSON.parse(fs.readFileSync(path.join(set,'Contents.json'),'utf8')).images
async function build(){
 for(const icon of new Map(specs.map(s=>[s.filename,s])).values()){
  const size=Number.parseFloat(icon.size)*Number.parseFloat(icon.scale)
  if(!Number.isInteger(size)||!/^Icon-App-[\w.@-]+\.png$/.test(icon.filename))throw Error('Invalid icon')
  const svg=master.replace('width="80" height="80"',`width="${size}" height="${size}" viewBox="0 0 80 80"`)
  await sharp(Buffer.from(svg)).flatten({background:'#115748'}).png().toFile(path.join(set,icon.filename))
 }
}
build().catch(e=>{console.error(e);process.exitCode=1})
