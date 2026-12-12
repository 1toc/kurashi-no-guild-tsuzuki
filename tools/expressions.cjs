// Align the generated facial features to the original transparent busts.
// Run from project root with Node and sharp installed.
const sharp = require('sharp');
const fs = require('node:fs');
const out = 'assets/characters/faces';
fs.mkdirSync(out, {recursive:true});
// Eye line, mouth center, eye/mouth blend radii, source scale, atlas landmarks.
const marks = {
 baldo: [[499,309,504,435],[119,78,83,49],.935,[[678,273,679,405],[1096,273,1098,412],[260,901,266,1046],[678,900,686,1050],[1096,900]]],
 receptionist:[[390,368,390,497],[119,78,68,48],1.11,[[579,295,584,398],[982,295,980,407],[176,906,175,1023],[574,901,574,1021],[984,906]]],
 engineer:[[387,418,397,527],[116,69,73,44],1.33,[[593,224,604,306],[1005,224,1012,309],[181,646,189,731],[594,643,599,733],[1005,645],[594,1062,588,1148],[182,1062,193,1146],[1008,1063,1014,1154]]],
 mira:[[377,402,378,548],[133,82,82,51],1.18,[[591,276,598,391],[1006,276,1012,404],[173,906,178,1036],[591,904,592,1030],[1006,907]]],
 noah:[[408,380,404,496],[147,94,78,52],1.22,[[601,346,608,437],[1006,346,1003,442],[204,929,201,1028],[604,927,603,1030],[1006,926]]]
};
const names=['smile','serious','sad','surprised','blink','confused','anxious','angry'];
const raw={width:896,height:1200,channels:4};
async function make(id) {
 const [target,r,scale,sources]=marks[id];
 if (id==='engineer') {
   await sharp('tools/portrait-sources/engineer-base.png')
     .resize(raw.width,raw.height,{fit:'fill',kernel:'nearest'})
     .png().toFile('assets/characters/engineer.png');
 }
 const base=await sharp('assets/characters/'+id+'.png').ensureAlpha().raw().toBuffer();
 const sheet=await sharp('tools/portrait-sources/'+id+'.png').ensureAlpha().raw().toBuffer();
 for(const [i,expression] of names.entries()){
   const buf=i===4 ? Buffer.alloc(base.length) : Buffer.from(base);
   const [eyes,mouth]=id==="engineer" && i>4 ? [i,i] : [[0,0],[1,1],[2,2],[3,3],[4,-1],[2,3],[2,-1],[1,3]][i];
   for(const [j,source] of [eyes,mouth].entries()){
     if(source<0)continue;
     const [cx,cy]=target.slice(j*2), [sx,sy]=sources[source].slice(j*2);
     const [rx,ry]=r.slice(j*2);
     const height=i===4 ? (id==='noah'?42:34) : ry;
     for(let y=-height;y<=height;y++) for(let x=-rx;x<=rx;x++){
       const d=((Math.abs(x/rx)**4+Math.abs(y/height)**4)**.25);
       if(d>=1)continue;
       const t=4*((cy+y)*896+cx+x);
       const s=4*((sy+Math.round(y/scale))*1254+sx+Math.round(x/scale));
       const a=Math.min(1,(1-d)*6)*sheet[s+3]/255;
       for(let c=0;c<3;c++)buf[t+c]=Math.round((i===4?1:a)*sheet[s+c]+(i===4?0:1-a)*base[t+c]);
       if(i===4)buf[t+3]=Math.round(a*base[t+3]);
     }
   }
   await sharp(buf,{raw}).webp({quality:94,alphaQuality:100}).toFile(out+'/'+id+'_'+expression+'.webp');
 }
}
Promise.all((process.argv.length>2 ? process.argv.slice(2) : Object.keys(marks)).map(make)).catch(err=>{console.error(err);process.exitCode=1});

