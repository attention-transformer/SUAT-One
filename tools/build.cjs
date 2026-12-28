const esbuild=require('esbuild')
esbuild.buildSync({entryPoints:['public/app/main.mjs'],outfile:'public/one.js',format:'iife',bundle:true,charset:'utf8',target:['chrome108','safari16'],minify:true,legalComments:'eof',logLevel:'info'})
