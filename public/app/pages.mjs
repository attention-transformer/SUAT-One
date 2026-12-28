import {tabs} from './agenda.mjs'
import {studyExtra} from './study.mjs'
import {news,newsTabs} from './news.mjs'
import {mapPage} from './map.mjs'
import {explore,exploreTabs} from './explore.mjs'
import {me,meTabs} from './me.mjs'
import {campusPage,campusTabs} from './campus.mjs'
export const pages={campus:campusPage,me,explore,map:mapPage,study:studyExtra,inbox:news}
export const tabMap={campus:campusTabs.map(t=>t[0]),me:meTabs.map(t=>t[0]),explore:exploreTabs.map(t=>t[0]),inbox:newsTabs.map(t=>t[0]),study:tabs.map(t=>t[0])}
