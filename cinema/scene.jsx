import React,{useLayoutEffect,useRef} from 'react'
import {Composition,registerRoot,useCurrentFrame,AbsoluteFill} from 'remotion'
import * as T from 'three'

function city(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true})
 renderer.setSize(1080,1920,false)
 const world=new T.Scene(),camera=new T.PerspectiveCamera(49,9/16,.1,180)
 world.fog=new T.FogExp2(0x483770,.037)
 world.background=new T.Color(0x151435)
 const hemi=new T.HemisphereLight(0xffc7fa,0x414385,1.9)
 world.add(hemi)
 const sun=new T.DirectionalLight(0xffae77,3);sun.position.set(-5,9,-3);world.add(sun)
 const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,32,20)
 const materials=new Map()
 function piece(geo,x,y,z,w,h,d,color,lit=false,parent=world){
  const key=color+'-'+lit
  if(!materials.has(key))materials.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.7}))
  const mesh=new T.Mesh(geo,materials.get(key)); mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh
 }
 let seed=79
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 const moon=piece(ball,0,10,-32,4,4,4,0xffd998,true);moon.material.fog=false
 const points=[]
 for(let i=0;i<500;i++)points.push(rand()*100-50,rand()*40+3,-rand()*50-10)
 world.add(new T.Points(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3)),new T.PointsMaterial({color:0xfff8de,size:.065,fog:false})))
 piece(cube,0,-.3,-25,100,.5,90,0x252646)
 const windows=[]
 for(let i=0;i<19;i++)for(const side of [-1,1]){
  const h=2+rand()*7,x=side*(4.6+rand()*1.7),z=5-i*3.6
  piece(cube,x,h/2,z,3.8,h,3.5,[0x303051,0x344c73,0x4c376a,0x263552][i%4])
  piece(cube,x,h,z,4,.17,3.65,0x20243c)
  for(let y=.6;y<h-.25;y+=.85)for(let k=-1;k<=1;k++)if(rand()>.36)windows.push([x-side*1.91,y,z+k])
 }
 const glow=new T.InstancedMesh(cube,new T.MeshBasicMaterial(),windows.length)
 windows.forEach(([x,y,z],i)=>{glow.setMatrixAt(i,new T.Matrix4().makeScale(.03,.41,.51).setPosition(x,y,z));glow.setColorAt(i,new T.Color(i%4?0xffbe71:0x79e8ee))});world.add(glow)
 for(let i=0;i<16;i++)for(const side of [-1,1]){
  const z=4-i*4
  piece(cube,side*2.35,1.1,z,.065,2.2,.065,0x192039)
  piece(ball,side*2.35,2.24,z,.135,.2,.135,0xffde86,true)
  piece(cube,side*2.35,.01,z,.035,.02,3.9,0x85e0fb,true)
 }
 const bot=new T.Group();world.add(bot)
 const part=(g,x,y,z,a,b,c,col,l=false)=>piece(g,x,y,z,a,b,c,col,l,bot)
 part(ball,0,0,0,.52,.45,.45,0xff6238)
 part(ball,0,.44,0,.68,.54,.52,0xffe6af)
 part(ball,0,.44,.28,.59,.395,.32,0x151733)
 for(const s of [-1,1]){
  part(ball,.22*s,.49,.59,.055,.099,.034,0x61ffed,true)
  part(ball,.6*s,-.02,0,.14,.27,.15,0xffab44)
 }
 part(cube,0,1,0,.03,.35,.03,0xffbf55)
 part(ball,0,1.19,0,.084,.084,.084,0xff6a37,true)
 const jet=part(ball,0,-.5,0,.15,.25,.15,0x5ffaf9,true)
 return (t,i)=>{
  const z=1-(t*1.25)%42
  bot.position.set(.35*Math.sin(t*1.8),1.68+.12*Math.sin(t*3),z)
  bot.rotation.set(.05*Math.cos(t*2),.24*Math.sin(t*1.6),.1*Math.cos(t*1.8))
  jet.scale.y=.25+.06*Math.sin(30*t)
  const angle=[.18,-.34,.04][i%3]+.1*Math.sin(.8*t)
  const distance=[5.7,4.7,6.1][i%3]
  camera.position.set(distance*Math.sin(angle),1.5+.22*Math.sin(t*.8),z+distance*Math.cos(angle))
  camera.lookAt(0,1.62,z)
  moon.position.set(-4-32*Math.sin(angle),11,z-32)
  renderer.render(world,camera)
 }
}
function Night({timeline}){
 const frame=useCurrentFrame(),t=frame/30,canvas=useRef(),draw=useRef()
 const seg=timeline.segments.find(s=>t>=s.start&&t<s.end)
 const index=timeline.segments.filter(s=>s.start<=t).length-1
 useLayoutEffect(()=>{if(!draw.current)draw.current=city(canvas.current);draw.current(t,Math.max(0,index))},[frame])
 const words=seg?seg.text.split(/\s+/):[]
 const pages=Math.max(1,Math.ceil(words.length/5))
 const progress=seg?(t-seg.start)/(seg.end-seg.start):0
 const start=Math.floor(progress*pages)*5
 const text=words.slice(start,start+5).join(' ')
 return <AbsoluteFill style={{background:'#151435'}}><canvas ref={canvas}/>
 <AbsoluteFill style={{background:'linear-gradient(transparent 56%,rgba(9,8,33,.88))'}}/>
 <div style={{position:'absolute',bottom:400,left:90,right:90,textAlign:'center',color:'#fff6dc',fontFamily:'Arial',fontWeight:900,fontSize:text.length>38?60:80,lineHeight:1.04,overflowWrap:'anywhere',textShadow:'0 6px 12px #080520',WebkitTextStroke:'2px #161230'}}>{text}</div>
 <div style={{position:'absolute',left:100,bottom:350,width:880*frame/(timeline.duration*30),height:6,background:'#75eee5'}}/></AbsoluteFill>
}
registerRoot(()=> <Composition id="Night" component={Night} width={1080} height={1920} fps={30} durationInFrames={90} calculateMetadata={({props})=>({durationInFrames:Math.max(1,Math.round(props.timeline.duration*30))})}/>)
