import fs from "node:fs";
import puppeteer from "puppeteer-core";
const CHROME=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(p=>fs.existsSync(p));
const OUT=process.argv[2];
const targets=[["staff",2],["staff",4],["staff",6],["admin",1],["admin",5]];
const b=await puppeteer.launch({executablePath:CHROME,headless:"new",args:["--hide-scrollbars"]});
const p=await b.newPage();
await p.setViewport({width:900,height:1250,deviceScaleFactor:1.4});
for(const [doc,idx] of targets){
  await p.goto(`http://localhost:4600/manual/${doc}.html`,{waitUntil:"networkidle0"});
  await new Promise(r=>setTimeout(r,900));
  const el=(await p.$$(".page"))[idx];
  await el.screenshot({path:`${OUT}/${doc}-p${idx+1}.png`});
  console.log(`${doc}-p${idx+1}.png`);
}
await b.close();
