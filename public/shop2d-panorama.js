// Measured against the original 1536 × 1024 artwork. Each outpaint keeps the
// same furniture but adds glass roof, orchard and floor around the old scene.
export const panoramaArtwork={
 spring:{x:187,y:139,scale:.7575},
 summer:{x:147,y:138,scale:.8076},
 autumn:{x:188,y:154,scale:.7572},
 winter:{x:153,y:138,scale:.8022},
};
export function panoramaDimensions(width,height,season='autumn',zoom=1,fit='cover'){
 const art=panoramaArtwork[season]||panoramaArtwork.autumn;
 const fitScale=fit==='contain'?Math.min(width/1536,height/1024):Math.max(width/1536,height/1024);
 const factor=fitScale*Math.max(1,Math.min(1.8,zoom));
 return {width:1536*factor,height:1024*factor,scale:art.scale*factor,left:art.x*factor,top:art.y*factor,art};
}
