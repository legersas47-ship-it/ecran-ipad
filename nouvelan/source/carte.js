// Étape 1 de la carte (npm i world-atlas topojson-client d3-geo tz-lookup) : les fuseaux de chaque point de terre au 31/12/2026.
// carte.js range ensuite ces points en lignes de lettres.
// carte en points : pour chaque point de terre, l'heure du passage à 2027
const topo=require('topojson-client'),geo=require('d3-geo'),tz=require('tz-lookup');
const w=require('world-atlas/countries-110m.json');const land=topo.feature(w,w.objects.land);
const off=z=>{const d=new Date('2026-12-31T12:00:00Z');const p=new Intl.DateTimeFormat('en-US',{timeZone:z,timeZoneName:'longOffset'}).formatToParts(d).find(x=>x.type=='timeZoneName').value;const m=/GMT([+-])(\d+):(\d+)/.exec(p);return m?(m[1]=='-'?-1:1)*(+m[2]*60+ +m[3]):0};
const C=96,R=38,la0=78,la1=-56;const g={};let n=0;
for(let r=0;r<R;r++)for(let c=0;c<C;c++){const lo=-180+(c+.5)*360/C,la=la0+(r+.5)*(la1-la0)/R;if(geo.geoContains(land,[lo,la])){const o=off(tz(la,lo));(g[o]=g[o]||[]).push(r*C+c);n++}}
console.log(n,Object.keys(g).length);require('fs').writeFileSync('carte.json',JSON.stringify({c:C,r:R,g}));
