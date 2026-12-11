const {bundle}=require('@remotion/bundler')
const {renderMedia,selectComposition}=require('@remotion/renderer')
const path=require('node:path'), fs=require('node:fs')
async function main(){
 const [input,output]=process.argv.slice(2)
 const props=JSON.parse(fs.readFileSync(input,'utf8'))
 const browserExecutable=['ProgramFiles','ProgramFiles(x86)','LOCALAPPDATA'].flatMap(k=>['Google/Chrome/Application/chrome.exe','Microsoft/Edge/Application/msedge.exe'].map(p=>path.join(process.env[k]||'',p))).find(p=>path.isAbsolute(p)&&fs.existsSync(p))
 if(!browserExecutable)throw Error('Chrome ou Edge requis')
 const serveUrl=await bundle({entryPoint:path.join(__dirname,'scene.jsx'),rootDir:__dirname,enableCaching:false})
 try{
 const options={serveUrl,inputProps:props,browserExecutable,chromiumOptions:{gl:'angle'},timeoutInMilliseconds:90000}
 const composition=await selectComposition({...options,id:'Night'})
 await renderMedia({...options,composition,codec:'h264',pixelFormat:'yuv420p',muted:true,concurrency:1,outputLocation:output,overwrite:true})
 }finally{if(path.basename(serveUrl).startsWith('remotion-webpack-bundle-'))fs.rmSync(serveUrl,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exitCode=1})
