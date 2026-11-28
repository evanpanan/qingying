// Conservative stabilization: use previous predictions only when both the selected
// area and its surrounding context are nearly stationary. Motion stays unblended.
export function stabilizeRepair(source,result,previousSource,previousResult,width,height,regions){
 if(!previousSource||!previousResult||source.length!==previousSource.length)return result
 for(const r of regions){const x0=Math.max(0,Math.floor(r.x*width)),y0=Math.max(0,Math.floor(r.y*height)),x1=Math.min(width,Math.ceil((r.x+r.width)*width)),y1=Math.min(height,Math.ceil((r.y+r.height)*height));let inner=0,outer=0,ni=0,no=0
 for(let y=Math.max(0,y0-5);y<Math.min(height,y1+5);y+=2)for(let x=Math.max(0,x0-5);x<Math.min(width,x1+5);x+=2){const i=(y*width+x)*3,d=(Math.abs(source[i]-previousSource[i])+Math.abs(source[i+1]-previousSource[i+1])+Math.abs(source[i+2]-previousSource[i+2]))/3;if(x>=x0&&x<x1&&y>=y0&&y<y1){inner+=d;ni++}else{outer+=d;no++}}
 if(!ni||!no||inner/ni>2||outer/no>1.5)continue
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){const i=(y*width+x)*3;if((result[i]===source[i]&&result[i+1]===source[i+1]&&result[i+2]===source[i+2])||(previousResult[i]===previousSource[i]&&previousResult[i+1]===previousSource[i+1]&&previousResult[i+2]===previousSource[i+2]))continue;for(let c=0;c<3;c++)result[i+c]=Math.round(result[i+c]*.85+previousResult[i+c]*.15)}
 }return result
}
