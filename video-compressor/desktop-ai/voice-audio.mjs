// Short, local reference clips only. At 24 kHz each window covers 43 ms.
const rate=24000, size=1024, hop=size/4, bins=size/2+1
const window=Float64Array.from({length:size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/size))
const cos=window.map((_,i)=>Math.cos(2*Math.PI*i/size))
const sin=window.map((_,i)=>Math.sin(2*Math.PI*i/size))

// In-place radix-2 FFT. The final overlap-add accounts for inverse scaling.
function fft(re,im,inverse=false){
 for(let i=1,j=0;i<size;i++){
  let bit=size>>1
  for(;j&bit;bit>>=1)j^=bit
  j^=bit
  if(i<j){
   const a=re[i],b=im[i]
   re[i]=re[j];im[i]=im[j];re[j]=a;im[j]=b
  }
 }
 for(let half=1;half<size;half*=2){
  for(let base=0;base<size;base+=2*half){
   for(let k=0;k<half;k++){
    const i=base+k,j=i+half,t=k*size/(2*half),s=inverse?sin[t]:-sin[t]
    const x=cos[t]*re[j]-s*im[j],y=s*re[j]+cos[t]*im[j]
    re[j]=re[i]-x;im[j]=im[i]-y;re[i]+=x;im[i]+=y
   }
  }
 }
}

// Estimate the persistent backing per frequency over overlapping two-second
// windows. Interpolate the lower quartile to avoid abrupt changes between blocks.
const step=48
function backing(frames){
 const levels=[]
 for(let t=0;t<frames.length+step;t+=step){
  const start=Math.max(0,t-2*step),end=Math.min(frames.length,t+2*step)
  const values=new Float32Array(end-start),level=new Float32Array(bins)
  for(let k=0;k<bins;k++){
   for(let i=start;i<end;i++)values[i-start]=frames[i].power[k]
   level[k]=values.sort()[Math.floor(values.length/4)]
  }
  levels.push(level)
 }
 return levels
}
export function isolateVoice(stereo){
 const length=stereo.length/2,frames=[],samples=new Float32Array(length)
 if(length<3*rate)throw Error('请使用至少 3 秒的清晰人声')
 for(let start=-size+hop;start<length;start+=hop){
  // Pack the centre and stereo difference into one complex FFT.
  const re=new Float32Array(size),im=new Float32Array(size)
  for(let i=Math.max(0,-start);i<Math.min(size,length-start);i++){
   const j=(start+i)*2,a=stereo[j],b=stereo[j+1]
   re[i]=(a+b)*.5*window[i];im[i]=(a-b)*.5*window[i]
  }
  fft(re,im)
  const power=new Float32Array(bins),side=new Float32Array(bins)
  for(let k=0;k<bins;k++){
   const j=(size-k)%size,x=(re[k]+re[j])*.5,y=(im[k]-im[j])*.5
   side[k]=(re[k]-x)**2+(im[k]-y)**2
   re[k]=x;im[k]=y;power[k]=x*x+y*y
  }
  frames.push({re,im,power,side,start})
 }
 const bed=backing(frames),noise=new Float32Array(frames.length)
 for(const [t,{re,im,power,side,start}] of frames.entries()){
  const n=Math.floor(t/step),fraction=t/step-n
  let total=0,removed=0
  for(let k=0;k<bins;k++){
   const floor=bed[n][k]*(1-fraction)+bed[n+1][k]*fraction
   // Soft mask preserves centred speech and limits musical noise on mono sources.
   const gain=(.09+.91*power[k]/(power[k]+12*floor+6*side[k]+1e-15))*Math.min(1,(k/4)**2)
   total+=power[k];removed+=power[k]*(1-gain)**2
   const j=(size-k)%size
   re[k]*=gain;im[k]*=gain;re[j]=re[k];im[j]=-im[k]
  }
  noise[t]=removed/(total+1e-12)
  fft(re,im,true)
  for(let i=Math.max(0,-start);i<Math.min(size,length-start);i++)
   samples[start+i]+=re[i]*window[i]/(size*1.5)
 }
 return {samples,noise}
}

// Whisper timestamps can land inside a syllable. Prefer a nearby quiet gap
// over cutting the waveform exactly on an approximate boundary.
function boundary(samples,time,leading=false){
 const centre=Math.round(time*rate)
 if(centre<=0||centre>=samples.length)return {time,cost:0}
 let best={time,cost:Infinity}
 for(let offset=(leading?-.015:-.08)*rate;offset<=.14*rate;offset+=120){
  const p=centre+offset
  if(p<360||p+360>samples.length)continue
  let power=0
  for(let i=p-360;i<p+360;i++)power+=samples[i]**2
  const cost=Math.sqrt(power/720)+.08*Math.abs(offset)/rate
  if(cost<best.cost)best={time:p/rate,cost}
 }
 return best
}

// Rank complete, contiguous Whisper segments. Never cut text to fit a time limit.
export function chooseReference(rows,{samples,noise},truncated=false){
 const duration=samples.length/rate
 let best
 for(let i=0;i<rows.length;i++){
  const start=rows[i].start,words=[]
  let previous=start
  for(let j=i;j<rows.length;j++){
   const row=rows[j],end=Math.min(duration,row.end),length=end-start
   if(!row.text.trim()||row.start-previous>1.2||end<=previous||length>15)break
   previous=end
   words.push(row.text.trim())
   if(length<3)continue
   let quiet=0,clipped=0,interference=0,frames=0,energy=0
   for(let p=Math.round(start*rate);p<Math.round(end*rate);p+=hop){
    let power=0
    for(let k=p;k<Math.min(p+hop,samples.length);k++){
     power+=samples[k]**2
     if(Math.abs(samples[k])>=.99)clipped++
    }
    energy+=power
    if(power/hop<.000025)quiet++
    interference+=noise[Math.floor(p/hop)+1]
    frames++
   }
   if(quiet/frames>.75||energy/(frames*hop)<.000025)continue
   const tailPenalty=truncated&&end>=duration-.05 ? .5 : 0
   const left=boundary(samples,start,true),right=boundary(samples,end)
   const aligned=right.time-left.time>=3&&right.time-left.time<=15
   const score=-tailPenalty-(quiet+3*interference+clipped*.4)/frames-.025*Math.abs(8-length)
    -.12*(left.cost+right.cost)/Math.sqrt(energy/(frames*hop))
   if(!best||score>best.score)best={
    start:aligned?left.time:start,
    end:aligned?right.time:end,
    score,transcript:words.join(' ')
   }
  }
 }
 if(!best)throw Error('请使用至少 3 秒的清晰人声')
 return best
}

// Reduce excessive fricatives only when the high band dominates. Keep timing,
// leave ordinary vowels alone and fade the few milliseconds at clip boundaries.
export function finishVoice(samples,reference=false){
 let low=0,highEnergy=0,energy=0,peak=0,gain=1,dc=0
 for(let i=0;i<samples.length;i++){
  dc+=.012*(samples[i]-dc)
  const x=samples[i]-dc
  low+=.68*(x-low)
  const high=x-low
  energy+=.006*(x*x-energy)
  highEnergy+=.006*(high*high-highEnergy)
  const target=reference?1:1-Math.min(.54,Math.max(0,highEnergy/(energy+.000001)-.095)*4)
  gain+=(target<gain ? .015 : .001)*(target-gain)
  samples[i]=(x-(1-gain)*high)*Math.min(1,i/120,(samples.length-1-i)/120)
  peak=Math.max(peak,Math.abs(samples[i]))
 }
 if(!Number.isFinite(peak)||peak<.0001)throw Error('请使用含清晰人声的素材')
 const scale=reference?Math.min(6,.85/peak):Math.min(1,.91/peak)
 for(let i=0;i<samples.length;i++)samples[i]*=scale
 return samples
}

// The Swift encoder emits Float32 WAV with variable-size JUNK/FLLR chunks.
export function polishWav(bytes){
 if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE')throw Error('语音格式异常')
 let valid=false
 for(let p=12;p+8<=bytes.length;){
  const tag=bytes.toString('ascii',p,p+4),length=bytes.readUInt32LE(p+4)
  p+=8
  if(p+length>bytes.length)break
  if(tag==='fmt '&&length>=16){
   valid=bytes.readUInt16LE(p)===3&&bytes.readUInt16LE(p+2)===1&&
    bytes.readUInt32LE(p+4)===rate&&bytes.readUInt16LE(p+14)===32
  }
  if(tag==='data'&&valid&&length%4===0){
   const samples=new Float32Array(length/4)
   for(let i=0;i<samples.length;i++)samples[i]=bytes.readFloatLE(p+4*i)
   finishVoice(samples)
   for(let i=0;i<samples.length;i++)bytes.writeFloatLE(samples[i],p+4*i)
   return bytes
  }
  p+=length+length%2
 }
 throw Error('语音格式异常')
}
