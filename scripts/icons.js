// Renders the PNG icons from the SVG files. Needs Playwright with Chrome: node scripts/icons.js
const fs=require('fs'),path=require('path'),{chromium}=require(process.env.PLAYWRIGHT||'playwright');
const dir=path.join(__dirname,'../app/icons');
(async()=>{
  const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{}),p=await b.newPage();
  for(const[src,out,n]of[['icon','icon-192',192],['icon','icon-512',512],['maskable','maskable-512',512],['mono','mono-512',512],['full','apple-180',180]]){
    await p.setViewportSize({width:n,height:n});await p.setContent(`<style>*{margin:0}svg{display:block;width:${n}px;height:${n}px}</style>`+fs.readFileSync(`${dir}/${src}.svg`,'utf8'));
    await p.screenshot({path:`${dir}/${out}.png`,omitBackground:true});
  }
  await b.close();
})();
