const {cpSync,existsSync}=require('node:fs')
const {join}=require('node:path')
module.exports=async ({appOutDir})=>{
 const target=join(appOutDir,'resources','cinema','node_modules')
 cpSync(join(__dirname,'..','cinema','node_modules'),target,{recursive:true,filter:f=>!/[\\/]\.(cache|bin)([\\/]|$)/.test(f)})
 for(const name of ['three','remotion','@remotion/bundler','@remotion/renderer','@remotion/compositor-win32-x64-msvc']){
  if(!existsSync(join(target,name,'package.json')))throw Error('Missing '+name)
 }
}
