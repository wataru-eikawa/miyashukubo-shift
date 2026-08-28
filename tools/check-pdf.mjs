/** 印刷設定を変えてPDFにし、ページ数を正確に数える（白紙が挟まらないかの確認） */
import fs from "node:fs";
import puppeteer from "puppeteer-core";
import { PDFDocument } from "pdf-lib";
const CHROME=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(p=>fs.existsSync(p));
const BASE=process.argv[2], OUT=process.argv[3];
const cases=[
  {label:"A4 余白0",        format:"A4",     margin:"0mm",  hf:false},
  {label:"A4 余白10+ヘッダ", format:"A4",     margin:"10mm", hf:true},
  {label:"レター 余白10+ヘッダ", format:"Letter", margin:"10mm", hf:true},
];
const b=await puppeteer.launch({executablePath:CHROME,headless:"new"});
const p=await b.newPage();
let ng=0;
for(const doc of [["staff",8],["admin",9]]){
  await p.goto(`${BASE}/manual/${doc[0]}.html`,{waitUntil:"networkidle0"});
  await new Promise(r=>setTimeout(r,900));
  for(const c of cases){
    const f=`${OUT}/${doc[0]}.pdf`;
    await p.pdf({path:f,format:c.format,printBackground:true,displayHeaderFooter:c.hf,
      margin:{top:c.margin,right:c.margin,bottom:c.margin,left:c.margin}});
    const n=(await PDFDocument.load(fs.readFileSync(f))).getPageCount();
    const ok=n===doc[1];
    if(!ok) ng++;
    console.log(`${ok?'OK ':'NG '} ${doc[0]}  ${c.label}  => ${n}ページ（想定${doc[1]}）`);
  }
}
await b.close();
console.log(ng===0?'\nすべての設定で白紙なし':'\n'+ng+'件が想定と違います');
