// Shared wholesale prices, discounts and basket state. No personal details are stored.
(function(root){
"use strict";
const products=[["GPS-1001","Bag of Dungeon",4499,"images/uploads/bag-of-dungeon.webp"],["GPS-1002","Bag of Dungeon 2",4499,"images/uploads/bag-of-dungeon-the-cursed-forest.webp"],["GPS-1003","Legends",1999,"images/legends-box.webp"],["GPS-1004","Legends 2",2999,"images/legends-2-box.webp"],["GPS-1005","7 Moons Classic Edition (reprinting)",null,null],["GPS-1006","7 Moons Deluxe",2999,"images/uploads/7-moons-board-game.webp"],["GPS-1007","Rabbito",2999,"images/uploads/rabbito-board-game-for-pushy-rabbits.webp"],["GPS-1008","Who Stole My Cheese?",1699,"images/uploads/who-stole-my-cheese-board-game.webp"],["GPS-1009","Kastles",1499,"images/uploads/kastles-card-game-box-and-cards.webp"],["GPS-1010","Book of Dungeon (paperback, stock due soon)",1499,"images/uploads/book-of-dungeon-now-in-paperback-and-hardback.webp"],["GPS-1011","Book of Dungeon (BIG hardback, stock due soon)",1999,"images/uploads/book-of-dungeon-now-in-paperback-and-hardback.webp"]];
const bands=[[0,0],[12000,15],[29000,30],[92500,35],[200000,40],[400000,null]];
const key="gs-wholesale-basket-v1";
const pounds=n=>"£"+(n/100).toLocaleString("en-GB",{minimumFractionDigits:2,maximumFractionDigits:2});
function normalize(rows){
  const quantities=new Map();
  if(Array.isArray(rows))for(const r of rows){
    const p=r&&products.find(p=>p[0]===r.sku&&p[2]!==null);
    if(p&&Number.isSafeInteger(r.qty)&&r.qty>0)quantities.set(r.sku,Math.min(r.qty,1000));
  }
  return products.filter(p=>quantities.has(p[0])).map(p=>({sku:p[0],qty:quantities.get(p[0])}));
}
function summary(rows){
  const items=normalize(rows).map(i=>{const [sku,name,price,image]=products.find(p=>p[0]===i.sku);return {sku,name,price,image,qty:i.qty,total:price*i.qty};});
  const rrp=items.reduce((s,i)=>s+i.total,0),units=items.reduce((s,i)=>s+i.qty,0);
  let band=0;while(band<bands.length-1&&rrp>=bands[band+1][0])band++;
  const pct=bands[band][1],next=bands[band+1],part=next?(rrp-bands[band][0])/(next[0]-bands[band][0]):.5,pos=(band+part)/bands.length*100;
  const savings=pct===null?null:Math.round(rrp*pct/100);
  return {items,rrp,units,band,pct,next,pos,savings,total:savings===null?null:rrp-savings};
}
function encode(rows){return normalize(rows).map(i=>i.sku+":"+i.qty).join(",");}
function decode(value){
  if(typeof value!=="string"||value.length>400)return [];
  return normalize(value.split(",").map(part=>{const [sku,qty]=part.split(":");return{sku,qty:/^\d+$/.test(qty||"")?Number(qty):0};}));
}
function save(rows){try{localStorage.setItem(key,JSON.stringify(normalize(rows)))}catch{}}
function load(){try{return normalize(JSON.parse(localStorage.getItem(key)))}catch{return []}}
function clear(){try{localStorage.removeItem(key)}catch{}}
root.GSWholesale={products,bands,pounds,normalize,summary,encode,decode,save,load,clear};
})(typeof window!=="undefined"?window:globalThis);
