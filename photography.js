// Public works from the author's Unsplash profile (@zwoc228).
// Keep Unsplash's CDN, original aspect ratio and individual credit links.
const collection=[
  ["D4EmQ9R5Hec","1741755851085-d2d7861156e7",6000,3375,"Hong Kong seen from the water"],
  ["lcJbLRUnVi8","1754064345606-28adf68f6dde",3375,6000,"The Fernsehturm above Berlin"],
  ["hLHlCScrWCk","1754064348136-ba91988513a2",3252,5781,"Modern and classical façades"],
  ["8ujk_6CEvi0","1754064335077-b2d2a2387084",3375,6000,"Church tower above the rooftops"],
  ["bWPSJNbUFrg","1754064316707-26103058e067",3205,5698,"Train at a station beside a cathedral"],
  ["xeqjQnPMY4k","1741755673043-5d19314dbdbe",3375,6000,"A buoy against the city skyline"],
  ["krTzanSbJ2g","1741755925271-89641380c913",6000,3375,"Bridge and ships in the harbour"],
  ["UBE3bCwgFv8","1744014964503-21ffef66c935",1899,3376,"Tsim Sha Tsui, Hong Kong, at night"],
  ["2jaskC8SJDE","1741755957120-86827481d2b1",6000,3375,"Hong Kong at night"],
  ["epaE0jEOc0Y","1741755826464-afe216a49df6",6000,3375,"The Hong Kong waterfront"],
  ["vqUGyVCCivU","1741755810390-ff86e5c02103",6000,3375,"City lights at night"],
  ["T4UABZh_5RY","1741755799952-06c112561040",6000,3375,"Illuminated towers at night"],
  ["HQqpkD6fvtw","1741755748300-181d5992bf6b",1899,3376,"Palms and empty stadium seats"],
  ["CUryxTCwQfk","1741755776411-85df4cab8f09",6000,3375,"Hong Kong city lights"],
  ["A1ktgk6K5g4","1754064328810-922632940bcd",3375,6000,"Žižkov Television Tower at night"],
  ["W5mbPR9mYeU","1754064323257-36acbbe08206",1899,3376,"Photograph by Yuanlong Zhu"],
  ["kWC3MUrWAAM","1729766563835-81b130f65c16",3500,1969,"Photograph by Yuanlong Zhu"],
  ["4xqNGx9l8Z0","1729766563845-f63f9d5d1075",3500,1969,"Photograph by Yuanlong Zhu"],
  ["Jet5tjmVqHc","1729767012280-4b9efe570e88",5347,3887,"Living room and kitchen"]
];
export const photos=collection.map(([id,key,width,height,alt])=>{
  const url='https://images.unsplash.com/photo-'+key+'?auto=format&fit=max&q=84&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D&w=';
  return {src:url+1080,large:url+2400,alt,width,height,link:'https://unsplash.com/photos/'+id};
});
export function pages(name,count){
  return Array.from({length:count},(_,i)=>({
    src:'assets/documents/'+name+'-'+(i+1)+'.png',alt:(name==='CV'?'CV':'Résumé')+' · '+(i+1),
    width:1345,height:1740
  }));
}
export const cv=pages('CV',4),resume=pages('Resume',2);
