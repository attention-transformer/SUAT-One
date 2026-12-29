// Injected by tools/build.cjs. No service requests on static or offline pages.
export const appVersion=typeof __SUAT_VERSION__==='string'?__SUAT_VERSION__:'开发版'
export const appBuild=typeof __SUAT_BUILD__==='string'?__SUAT_BUILD__:''
export function differentVersion(service){
 return Boolean(service?.version&&service.version!==appVersion||service?.build&&appBuild&&service.build!==appBuild)
}
