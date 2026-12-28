'use strict'
const {spawn}=require('node:child_process'),path=require('node:path')
// The command is constant. Image bytes only cross stdin, never a shell argument or a temporary file.
const winRT=String.raw`
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null=[Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null=[Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime]
$null=[Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
$null=[Windows.Globalization.Language,Windows.Foundation,ContentType=WindowsRuntime]
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' })[0]
function Wait-Result($operation, [Type]$type){
  $task=$asTask.MakeGenericMethod($type).Invoke($null,@($operation))
  return $task.GetAwaiter().GetResult()
}
$lang=[Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | Where-Object { $_.LanguageTag -like 'zh*' } | Select-Object -First 1
if(!$lang){exit 12}
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
if(!$engine){exit 12}
$stream=[Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
try {
  $data=[IO.MemoryStream]::new()
  [Console]::OpenStandardInput().CopyTo($data)
  $writer=[Windows.Storage.Streams.DataWriter]::new($stream)
  $writer.WriteBytes($data.ToArray())
  $null=Wait-Result ($writer.StoreAsync()) ([uint32])
  $null=$writer.DetachStream()
  $stream.Seek(0)
  $decoder=Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap=Wait-Result ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $result=Wait-Result ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
  foreach($line in $result.Lines){[Console]::WriteLine($line.Text)}
} finally {
  if($bitmap){$bitmap.Dispose()}
  if($writer){$writer.Dispose()}
  if($data){$data.Dispose()}
  $stream.Dispose()
}
`
function png(data){
 if(typeof data!=='string'||data.length>5600000||data.length<56||!/^[a-zA-Z0-9+/]*={0,2}$/.test(data))throw Error('请选择清晰的预约截图，限 4 MB。')
 const bytes=Buffer.from(data,'base64')
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20)
 if(bytes.length>4194304||bytes.length<40||bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR'||Math.min(width,height)<20||Math.max(width,height)>2800||width*height>4900000)throw Error('请裁切到一个预约场次后再试。')
 return bytes
}
let busy=false
async function recognize(data){
 if(process.platform!=='win32')throw Error('截图识别需要 Windows 中文文字识别组件。也可粘贴文字。')
 if(busy)throw Error('本机正在识别另一张图片，请稍后再试。')
 const bytes=png(data)
 busy=true
 try{
  return await new Promise((resolve,reject)=>{
   const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
   const proc=spawn(ps,['-NoLogo','-NonInteractive','-NoProfile','-EncodedCommand',Buffer.from(winRT,'utf16le').toString('base64')],{windowsHide:true,stdio:['pipe','pipe','ignore'],timeout:22000})
   const out=[]
   let n=0
   proc.stdout.on('data',chunk=>{n+=chunk.length;if(n>128*1024)proc.kill();else out.push(chunk)})
   proc.stdin.on('error',()=>{})
   proc.once('error',()=>reject(Error('系统的本机文字识别不可用，可直接粘贴文字。')))
   proc.once('close',code=>{
    if(code===12)return reject(Error('Windows 没有可用的中文文字识别语言包，可直接粘贴文字。'))
    if(code!==0||!n||n>128*1024)return reject(Error('未能读取截图，请改用清晰的单场次截图，或粘贴文字。'))
    resolve(Buffer.concat(out).toString('utf8').trim())
   })
   proc.stdin.end(bytes)
  })
 }finally{busy=false}
}
module.exports={recognize,png}
