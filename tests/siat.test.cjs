'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const tls=require('node:tls'),{X509Certificate}=require('node:crypto')
const {complete,readPublic,issuerPEM}=require('../server/siat-chain.cjs')
test('仅补充深圳先进院缺少的颁发证书，仍要求系统信任有效根证书',()=>{
 const sample=Date.UTC(2026,11,27)
 const publicIssuer=new X509Certificate(issuerPEM)
 assert.equal(publicIssuer.fingerprint256,'C0:6E:30:7F:7C:FC:1D:32:FA:72:A4:C0:33:C8:7B:90:01:9A:F2:16:F0:77:5D:64:97:8A:2E:CA:6C:8A:23:0E')
 const root=tls.rootCertificates.find(c=>new X509Certificate(c).fingerprint256==='CB:3C:CB:B7:60:31:E5:E0:13:8F:8D:D3:9A:23:F9:DE:47:FF:C3:5E:43:C1:14:4C:EA:27:D4:6A:5A:B1:CB:5F')
 assert(root)
 assert.equal(complete([],sample),null)
 assert.equal(complete([issuerPEM],sample),null)
 assert.equal(complete([root],Date.UTC(2028,0,1)),null)
 assert.deepEqual(complete([root],sample),{ca:[root,issuerPEM],allowPartialTrustChain:false,rejectUnauthorized:true})
})
test('不改变其他地址、过期证书、域名不符或用户中止的处理',async t=>{
 const fail=(code)=>Object.assign(new Error('verified failure'),{cause:{code}})
 const host='https://www.siat.ac.cn/yxsh/jzxx/'
 const missing='UNABLE_TO_VERIFY_LEAF_SIGNATURE'
 let issue=fail(missing)
 t.mock.method(globalThis,'fetch',async()=>{throw issue})
 for(const [address,code,signal] of [['https://suat-sz.edu.cn/',missing],[host,'CERT_HAS_EXPIRED'],[host,'ERR_TLS_CERT_ALTNAME_INVALID'],[host,missing,AbortSignal.abort()],['https://www.siat.ac.cn:1234/',missing]]){
  issue=fail(code)
  await assert.rejects(readPublic(address,{signal}),e=>e===issue)
 }
})

