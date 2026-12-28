// A pane in December. Grow ice ferns from the rim, then photograph the pane once.
const { chromium } = require('playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME});
 const page=await browser.newPage({viewport:{width:1500,height:1500}});
 await page.setContent('<style>*{margin:0}</style><canvas width="1500" height="1500"></canvas>');
 await page.evaluate(()=>{
 let seed=4027;
 const rand=()=> (seed=seed*16807%2147483647)/2147483647;
 const ctx=document.querySelector('canvas').getContext('2d');
 ctx.translate(750,750);
 const fog=ctx.createRadialGradient(0,0,80,0,0,733);
 ['#050609','#11151b','#394047','#121619','#070809'].forEach((v,i)=>fog.addColorStop([0,.32,.53,.74,1][i],v));
 ctx.fillStyle=fog;ctx.fillRect(-750,-750,1500,1500);
 function fern(x,y,a,len,w,n,light){
   const bend=(rand()-.5)*.48;
   for(let i=0;i<18;i++){
    ctx.beginPath();ctx.moveTo(x,y);
    a+=bend/18+(rand()-.5)*.038;
    x+=Math.cos(a)*len/18;y+=Math.sin(a)*len/18;
    ctx.lineTo(x,y);ctx.lineWidth=Math.max(.34,w*(1-i/19));
    ctx.strokeStyle='rgba(211,227,235,'+light+')';ctx.stroke();
    if(n&&i>1&&rand()<.78)fern(x,y,a+(i%2?1:-1)*(.65+rand()*.33),len*(.14+rand()*.34)*(1-i/24),w*.48,n-1,light*.88);
   }
 }
 for(let i=0;i<170;i++){
 const a=rand()*6.283,r=360+rand()*260;
 fern(Math.cos(a)*r,Math.sin(a)*r,a+2.3+rand()*1.6,55+rand()*238,1+rand()*3,3,.09+rand()*.61);
 }
 const im=ctx.getImageData(0,0,1500,1500),p=im.data;
 for(let i=0;i<p.length;i+=4){
 const x=i/4%1500-750,y=Math.floor(i/6000)-750,a=Math.atan2(y,x),r=Math.hypot(x,y);
 const edge=295+20*Math.sin(a*3)+11*Math.sin(a*7)+4*Math.sin(a*21)+rand()*6;
 const k=Math.min(1,Math.max(0,(r-edge)/32)),fade=Math.min(1,Math.max(0,(720-r)/270));
 const grain=(rand()-.5)*24;
 for(let c=0;c<3;c++)p[i+c]=7+fade*k*(p[i+c]-7+grain);
 }
 ctx.putImageData(im,0,0);
 });
 await page.screenshot({path:'static/ilo/frost.jpg',quality:88});
 await browser.close();
})();
