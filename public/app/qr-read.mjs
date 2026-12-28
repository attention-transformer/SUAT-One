import jsQR from 'jsqr'
export async function imageCode(file){
 if(file.size>7*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('请使用 7 MB 以下的 PNG、JPG 或 WebP 图片。')
 try{
  const bitmap=await createImageBitmap(file)
  const ratio=Math.min(1,1630/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas')
  canvas.width=Math.floor(bitmap.width*ratio);canvas.height=Math.floor(bitmap.height*ratio)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close()
  const {data,width,height}=ctx.getImageData(0,0,canvas.width,canvas.height)
  const result=jsQR(data,width,height,{inversionAttempts:'dontInvert'})
  if(result?.data)return result.data
 }catch{}
 throw new Error('未能识别二维码。请选清晰的原图，或粘贴文字分享码。')
}

