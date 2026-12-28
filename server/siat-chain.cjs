'use strict'
// www.siat.ac.cn served only its leaf on 2026-12-27. The optional issuer is
// public chain data, never a new root. Keep this scoped to the institute.
// https://knowledge.digicert.com/general-information/digicert-trusted-root-authority-certificates
const tls=require('node:tls'),https=require('node:https')
const {X509Certificate}=require('node:crypto')
const {Readable}=require('node:stream')
const issuerPEM="-----BEGIN CERTIFICATE-----\nMIIEjTCCA3WgAwIBAgIQDQd4KhM/xvmlcpbhMf/ReTANBgkqhkiG9w0BAQsFADBh\nMQswCQYDVQQGEwJVUzEVMBMGA1UEChMMRGlnaUNlcnQgSW5jMRkwFwYDVQQLExB3\nd3cuZGlnaWNlcnQuY29tMSAwHgYDVQQDExdEaWdpQ2VydCBHbG9iYWwgUm9vdCBH\nMjAeFw0xNzExMDIxMjIzMzdaFw0yNzExMDIxMjIzMzdaMGAxCzAJBgNVBAYTAlVT\nMRUwEwYDVQQKEwxEaWdpQ2VydCBJbmMxGTAXBgNVBAsTEHd3dy5kaWdpY2VydC5j\nb20xHzAdBgNVBAMTFkdlb1RydXN0IFRMUyBSU0EgQ0EgRzEwggEiMA0GCSqGSIb3\nDQEBAQUAA4IBDwAwggEKAoIBAQC+F+jsvikKy/65LWEx/TMkCDIuWegh1Ngwvm4Q\nyISgP7oU5d79eoySG3vOhC3w/3jEMuipoH1fBtp7m0tTpsYbAhch4XA7rfuD6whU\ngajeErLVxoiWMPkC/DnUvbgi74BJmdBiuGHQSd7LwsuXpTEGG9fYXcbTVN5SATYq\nDfbexbYxTMwVJWoVb6lrBEgM3gBBqiiAiy800xu1Nq07JdCIQkBsNpFtZbIZhsDS\nfzlGWP4wEmBQ3O67c+ZXkFr2DcrXBEtHam80Gp2SNhou2U5U7UesDL/xgLK6/0d7\n6TnEVMSUVJkZ8VeZr+IUIlvoLrtjLbqugb0T3OYXW+CQU0kBAgMBAAGjggFAMIIB\nPDAdBgNVHQ4EFgQUlE/UXYvkpOKmgP792PkA76O+AlcwHwYDVR0jBBgwFoAUTiJU\nIBiV5uNu5g/6+rkS7QYXjzkwDgYDVR0PAQH/BAQDAgGGMB0GA1UdJQQWMBQGCCsG\nAQUFBwMBBggrBgEFBQcDAjASBgNVHRMBAf8ECDAGAQH/AgEAMDQGCCsGAQUFBwEB\nBCgwJjAkBggrBgEFBQcwAYYYaHR0cDovL29jc3AuZGlnaWNlcnQuY29tMEIGA1Ud\nHwQ7MDkwN6A1oDOGMWh0dHA6Ly9jcmwzLmRpZ2ljZXJ0LmNvbS9EaWdpQ2VydEds\nb2JhbFJvb3RHMi5jcmwwPQYDVR0gBDYwNDAyBgRVHSAAMCowKAYIKwYBBQUHAgEW\nHGh0dHBzOi8vd3d3LmRpZ2ljZXJ0LmNvbS9DUFMwDQYJKoZIhvcNAQELBQADggEB\nAIIcBDqC6cWpyGUSXAjjAcYwsK4iiGF7KweG97i1RJz1kwZhRoo6orU1JtBYnjzB\nc4+/sXmnHJk3mlPyL1xuIAt9sMeC7+vreRIF5wFBC0MCN5sbHwhNN1JzKbifNeP5\nozpZdQFmkCo+neBiKR6HqIA+LMTMCMMuv2khGGuPHmtDze4GmEGZtYLyF8EQpa5Y\njPuV6k2Cr/N3XxFpT3hRpt/3usU/Zb9wfKPtWpoznZ4/44c1p9rzFcZYrWkj3A+7\nTNBJE0GmP2fhXhP1D/XVfIW/h0yCJGEiV9Glm/uGOa3DXHlmbAcxSyCRraG+ZBkA\n7h4SeM6Y8l/7MBRpPCz6l8Y=\n-----END CERTIFICATE-----\n"
const fingerprint='C0:6E:30:7F:7C:FC:1D:32:FA:72:A4:C0:33:C8:7B:90:01:9A:F2:16:F0:77:5D:64:97:8A:2E:CA:6C:8A:23:0E'
const host='www.siat.ac.cn'
const missing=new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY'])
function complete(roots,now=Date.now()){
 const cert=new X509Certificate(issuerPEM)
 if(cert.fingerprint256!==fingerprint||!cert.ca||now<Date.parse(cert.validFrom)||now>=Date.parse(cert.validTo))return null
 const trusted=roots.some(pem=>{
  const root=new X509Certificate(pem)
  return root.ca&&root.subject===root.issuer&&cert.checkIssued(root)&&cert.verify(root.publicKey)
 })
 return trusted?{ca:[...roots,issuerPEM],allowPartialTrustChain:false,rejectUnauthorized:true}:null
}
async function readPublic(url,options){
 try{return await fetch(url,options)}catch(error){
  const target=new URL(url)
  if(target.origin!=='https://'+host||target.username||target.password||options.signal?.aborted||!missing.has(error.cause?.code))throw error
  const trust=complete(tls.getCACertificates('default'))
  if(!trust)throw error
  return new Promise((resolve,reject)=>{
   const request=https.get(target,{...trust,agent:false,signal:options.signal,headers:{...options.headers,'accept-encoding':'identity'}},res=>{
    const headers=new Headers()
    if(res.headers.location)headers.set('location',res.headers.location)
    if(res.headers['content-encoding']&&res.headers['content-encoding']!=='identity'){
     res.destroy();return reject(new Error('返回编码不受支持'))
    }
    const status=res.statusCode
    resolve({ok:status>=200&&status<300,status,headers,body:Readable.toWeb(res)})
   })
   request.on('error',reject)
  })
 }
}
module.exports={issuerPEM,complete,readPublic}

