'use strict'
const {createHash}=require('node:crypto')
const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,18)
module.exports=require('../public/app/feed-parser.mjs').feedParser(hash)
