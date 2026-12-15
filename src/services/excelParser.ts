import * as X from 'xlsx'
import * as cp from 'xlsx/dist/cpexcel.full.mjs'
X.set_cptable(cp)
import {match,str} from './metadataProcessor'
import type {Sheet} from '../types'
export function workbook(buffer:ArrayBuffer){
const book=X.read(buffer,{type:'array',cellDates:true,raw:true,codepage:new Uint8Array(buffer)[0]===208?undefined:65001})
return book.SheetNames.map(name=>{
const sheet=book.Sheets[name]
const matrix=X.utils.sheet_to_json<unknown[]>(sheet,{header:1,defval:null,blankrows:true,raw:true})
const offset=X.utils.decode_range(sheet['!ref']||'A1').s.r
const seen=new Set<string>()
const headers=(matrix.shift()||[]).map((v,i)=>{const base=str(v)||'Unnamed '+(i+1);let h=base,n=1;while(seen.has(h))h=base+' ('+(++n)+')';seen.add(h);return h})
const info:Sheet={name,headers,count:matrix.length,preview:matrix.slice(0,10),mapping:match(headers)}
return {info,rows:()=>matrix.map((row,i)=>({sheetName:name,rowIndex:offset+i+2,cells:Object.fromEntries(headers.map((h,j)=>[h,row[j]]))}))}
})
}
